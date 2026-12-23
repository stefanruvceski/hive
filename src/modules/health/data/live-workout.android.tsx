// The workout going on, as a notification on the lock screen: the set that is up, the rest, and a
// button that ticks it off without opening the phone. A second, ordinary notification rings when
// the rest is over while Hive is not in front.
import { Button, Column, LinearProgressIndicator, Row, Text } from '@expo/ui/jetpack-compose';
import { fillMaxWidth, height, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createURL } from 'expo-linking';
import {
  AndroidImportance,
  cancelScheduledNotificationAsync,
  getPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import { addUserInteractionListener, createCustomNotification } from 'expo-widgets';

import { AppTints, Colors } from '@/constants/theme';
import { logAppError } from '@/lib/error-log';

import { clockOf } from '../domain/days';
import type { Session } from '../domain/types';
import { liveContent, type LiveContent } from '../domain/widget-content';

const NAME = 'HealthWorkout';
const ID = 'health-workout';
const REST_ID = 'health-rest-over';
const channels = { live: 'health-workout', rest: 'health-rest' } as const;

type Palette = { text: string; soft: string; tint: string; track: string; onTint: string };
type Props = LiveContent & { colors: { light: Palette; dark: Palette } };

const palette = (scheme: 'light' | 'dark'): Palette => ({
  text: Colors[scheme].text,
  soft: Colors[scheme].textTertiary,
  tint: AppTints.health[scheme],
  track: Colors[scheme].separator,
  onTint: Colors[scheme].background,
});
const colors = { light: palette('light'), dark: palette('dark') };

const notification = createCustomNotification(NAME, (props: Props, env) => {
  'widget';
  const color = env.colorScheme === 'dark' ? props.colors.dark : props.colors.light;
  const text = (
    <Column>
      <Text color={color.text} style={{ fontSize: 15, fontWeight: 'bold' }} maxLines={1}>
        {props.title}
      </Text>
      <Text color={color.soft} style={{ fontSize: 13 }} maxLines={1}>
        {props.rest ? props.rest + ' · ' + props.line : props.line}
      </Text>
    </Column>
  );
  return {
    collapsed: <Row verticalAlignment="center">{text}</Row>,
    expanded: (
      <Column modifiers={[fillMaxWidth(), paddingAll(4)]}>
        {text}
        <LinearProgressIndicator
          progress={props.progress}
          color={color.tint}
          trackColor={color.track}
          modifiers={[fillMaxWidth(), height(6)]}
        />
        {props.canTick ? (
          <Button
            onClick={() => undefined}
            colors={{ containerColor: color.tint, contentColor: color.onTint }}>
            <Text>Set done</Text>
          </Button>
        ) : null}
      </Column>
    ),
  };
});

let hasChannels = false;

/** Whether anything may be shown; Reminders asks for the permission, maybe during this workout. */
async function prepare(): Promise<boolean> {
  if (!(await getPermissionsAsync()).granted) return false;
  if (hasChannels) return true;
  await setNotificationChannelAsync(channels.live, {
    name: 'Workout going on',
    importance: AndroidImportance.LOW,
  });
  await setNotificationChannelAsync(channels.rest, {
    name: 'Rest is over',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 120, 250],
  });
  hasChannels = true;
  return true;
}

// One change after the other, and only the newest of those that wait.
let wanted: (() => Promise<void>) | null = null;
let working = false;

function run(job: () => Promise<void>) {
  wanted = job;
  if (working) return;
  working = true;
  void (async () => {
    while (wanted) {
      const next = wanted;
      wanted = null;
      try {
        await next();
      } catch (error) {
        logAppError('health.live-workout', error);
      }
    }
    working = false;
  })();
}

export function showLiveWorkout(session: Session, restUntil: number | null): void {
  run(async () => {
    if (!(await prepare())) return;
    const rest = restUntil === null ? null : clockOf(new Date(restUntil));
    const content = liveContent(session, rest);
    await notification.post(
      { ...content, colors },
      {
        id: ID,
        channelId: channels.live,
        ongoing: true,
        title: content.title,
        text: content.line,
        url: createURL(`/health/workout/${session.id}`),
      },
    );
    await cancelScheduledNotificationAsync(REST_ID);
    if (restUntil === null || restUntil <= Date.now()) return;
    await scheduleNotificationAsync({
      identifier: REST_ID,
      content: { title: 'Rest is over', body: `${content.title}: ${content.line}` },
      trigger: {
        type: SchedulableTriggerInputTypes.DATE,
        // The open app says it itself and takes this one away first.
        date: restUntil + 500,
        channelId: channels.rest,
      },
    });
  });
}

export function hideLiveWorkout(): void {
  run(async () => {
    await cancelScheduledNotificationAsync(REST_ID);
    await notification.cancelAll();
  });
}

/** Runs `tick` when the notification's button is pressed. */
export function onLiveTick(tick: () => void): () => void {
  const subscription = addUserInteractionListener((event) => {
    if (event.source === NAME) tick();
  });
  return () => subscription.remove();
}
