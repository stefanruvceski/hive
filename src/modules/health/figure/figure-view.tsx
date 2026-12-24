import { type ExpoWebGLRenderingContext, GLView } from 'expo-gl';
import { Image } from 'expo-image';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { logAppError } from '@/lib/error-log';

import { FigureScene } from './gl';
import type { Show } from './stage';
import { bestMoment } from './thumb';
import { useExercise } from '../data/exercise-queries';
import { thumbs } from '../exercises/thumbs';
import type { Muscle } from '../exercises/types';

export type FigureViewProps = {
  exerciseId: string;
  /** The weight in the hand; the bell's size and band follow it. */
  kg?: number;
  playing?: boolean;
  /** 1 = as people do it. */
  speed?: number;
  /** Turn to this angle (degrees around the figure); a new object turns again. */
  look?: { turn: number } | null;
  /** Lights these instead of the exercise's own muscles (all of a workout's). */
  muscles?: { main: readonly Muscle[]; helping: readonly Muscle[] } | null;
  /** Turns slowly by itself, in degrees a second, until it is touched. */
  spin?: number;
  label: string;
  style?: StyleProp<ViewStyle>;
  testID: string;
};

const DEGREES_PER_POINT = 0.5;

/** What the drawing loop reads on every frame; written from effects, never during render. */
type Live = {
  show: Show | null;
  kg: number;
  playing: boolean;
  speed: number;
  time: number;
  turn: number;
  tilt: number;
  goal: number | null;
  spin: number;
  dirty: boolean;
};

/**
 * The 3D person doing one exercise. Drag to look around. Until the first frame is ready, and on a
 * phone where 3D does not start, the exercise's still picture stays in its place.
 */
export function FigureView({
  exerciseId,
  kg = 16,
  playing = true,
  speed = 1,
  look = null,
  muscles = null,
  spin = 0,
  label,
  style,
  testID,
}: FigureViewProps) {
  const { data: exercise } = useExercise(exerciseId);
  const focused = useIsFocused();
  const still = useReducedMotion();
  const [ready, setReady] = useState(false);
  const [scene, setScene] = useState<FigureScene | null>(null);
  const mounted = useRef(true);
  const live = useRef<Live>({
    show: null,
    kg,
    playing,
    speed,
    time: 0,
    turn: 32,
    tilt: 8,
    goal: null,
    spin: 0,
    dirty: true,
  });

  useEffect(() => {
    if (!exercise) return;
    const { move, tracks } = exercise;
    const { main, helping } = muscles ?? exercise;
    const best = bestMoment(move, main);
    Object.assign(live.current, {
      show: { move, tracks, main, helping },
      time: still ? best.time : 0,
      goal: best.turn,
      dirty: true,
    });
  }, [exercise, muscles, still]);

  useEffect(() => {
    Object.assign(live.current, { kg, playing: playing && !still, speed, dirty: true });
  }, [kg, playing, speed, still]);

  useEffect(() => {
    live.current.spin = still ? 0 : spin;
  }, [spin, still]);

  useEffect(() => {
    if (look) live.current.goal = look.turn;
  }, [look]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => () => scene?.close(), [scene]);

  useEffect(() => {
    if (!scene || !focused) return;
    let frame = 0;
    let last = 0;
    let drawn = false;
    const step = (now: number) => {
      const state = live.current;
      const seconds = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (state.playing) state.time += seconds * state.speed;
      if (state.goal !== null) {
        const away = ((((state.goal - state.turn) % 360) + 540) % 360) - 180;
        state.turn += away * (still ? 1 : Math.min(1, seconds * 7));
        state.dirty = true;
        if (Math.abs(away) < 0.3) state.goal = null;
      } else if (state.spin !== 0) {
        state.turn += seconds * state.spin;
        state.dirty = true;
      }
      if (state.show && (state.playing || state.dirty || !drawn)) {
        state.dirty = false;
        try {
          scene.draw(state.show, state.time, state.kg, {
            turn: state.turn,
            tilt: state.tilt,
            zoom: 1,
          });
        } catch (error) {
          // An error in a frame would close the app: the still picture takes over instead.
          logAppError('figure', error);
          setReady(false);
          setScene(null);
          return;
        }
        if (!drawn) setReady(true);
        drawn = true;
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [scene, focused, still]);

  const open = (gl: ExpoWebGLRenderingContext) => {
    FigureScene.open(gl).then(
      (opened) => {
        // The screen may be gone by the time the textures are read.
        if (mounted.current) setScene(opened);
        else opened.close();
      },
      (error: unknown) => logAppError('figure', error),
    );
  };
  const drag = (across: number, up: number) => {
    const state = live.current;
    state.goal = null;
    state.spin = 0;
    state.turn -= across * DEGREES_PER_POINT;
    state.tilt = Math.min(50, Math.max(-6, state.tilt + up * 0.25));
    state.dirty = true;
  };
  const pan = usePanGesture({
    // Sideways turns the figure; up and down still scrolls the screen until the drag has begun.
    activeOffsetX: [-8, 8],
    failOffsetY: [-14, 14],
    onUpdate: (event) => {
      'worklet';
      scheduleOnRN(drag, event.changeX, event.changeY);
    },
  });

  return (
    <GestureDetector gesture={pan}>
      <View role="img" aria-label={label} accessible style={style} testID={testID}>
        <GLView onContextCreate={open} style={styles.fill} />
        {ready ? null : (
          <Image source={thumbs[exerciseId]} contentFit="contain" style={styles.still} />
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  still: { ...StyleSheet.absoluteFill },
});
