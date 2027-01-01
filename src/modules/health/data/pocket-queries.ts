// Draws the workout's book for an e-reader, and the same drawings for the screen before it is made.
import {
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

import { writeEpubFile } from '@/lib/epub-file';
import { breathe } from '@/utils/breathe';
import { encodeGreyPng } from '@/utils/grey-png';

import { exerciseQuery, type LoadedExercise } from './exercise-queries';
import { healthKeys } from './keys';
import {
  exercisePage,
  figureKg,
  type PocketWorkout,
  pocketTitle,
  titlePage,
  turnPage,
} from '../domain/pocket-book';
import { type InkData, InkStage } from '../figure/ink';
import { bestMoment } from '../figure/thumb';
import type { BodyData } from '../figure/types';

/** Taller than half of any reader's screen, and not so tall that it is cut. */
const PAGE = { width: 480, height: 640 } as const;
/** Drawings of one repetition: enough to see it move, few enough to flip through. */
const DRAWINGS = 8;
const LONG_DRAWINGS = 12;
/** A get-up takes a quarter of a minute. */
const LONG_SECONDS = 6;
/** So that holding the button shows a set and not one repetition. The pictures are stored once. */
const REPETITIONS = 3;

/** Half a megabyte of body: read when the first drawing is made. */
function openStage(): InkStage {
  const body = require('../../../../assets/figure/body.json') as BodyData;
  const ink = require('../../../../assets/figure/ink.json') as InkData;
  return new InkStage(body, ink, PAGE.width, PAGE.height);
}

const countFor = ({ move }: LoadedExercise) =>
  move.duration > LONG_SECONDS ? LONG_DRAWINGS : DRAWINGS;

/** One repetition, drawing by drawing, each as a PNG. */
async function drawingsOf(
  stage: InkStage,
  exercise: LoadedExercise,
  kg: number,
  signal: AbortSignal,
  onDrawn?: (share: number) => void,
): Promise<Uint8Array[]> {
  const { turn } = bestMoment(exercise.move, exercise.main);
  const drawings: Uint8Array[] = [];
  await breathe(signal);
  const count = countFor(exercise);
  for (const { width, height, grey } of stage.draw(exercise, kg, turn, count)) {
    // Packing it is half the work, so the screen gets a turn in between.
    await breathe(signal);
    drawings.push(encodeGreyPng(width, height, grey, 1));
    onDrawn?.(drawings.length / count);
    await breathe(signal);
  }
  return drawings;
}

/** The moment that says most, among the drawings. */
const coverOf = (drawings: readonly Uint8Array[], { move, main }: LoadedExercise) =>
  Math.round((bestMoment(move, main).time / move.duration) * drawings.length) % drawings.length;

const previewFolder = () => new Directory(Paths.cache, 'pocket-preview');

/** The drawings of one exercise as files, to show how the book will move. */
const pocketDrawingsQuery = (id: string, kg: number) =>
  queryOptions({
    queryKey: healthKeys.pocketDrawings(id, kg),
    queryFn: async ({ client, signal }): Promise<string[]> => {
      const exercise = await client.ensureQueryData(exerciseQuery(id));
      if (!exercise) return [];
      const drawings = await drawingsOf(openStage(), exercise, kg, signal);
      const folder = previewFolder();
      folder.create({ intermediates: true, idempotent: true });
      const uris: string[] = [];
      for (const [index, drawing] of drawings.entries()) {
        const file = new File(folder, `${id}-${kg}-${index}.png`);
        file.create({ overwrite: true });
        await file.write(drawing);
        uris.push(file.uri);
      }
      return uris;
    },
    // The same drawing every time. Not kept for long: Android may empty the cache the files are in.
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 60_000,
  });

export const usePocketDrawings = (id: string | null, kg: number) =>
  useQuery({ ...pocketDrawingsQuery(id ?? '', kg), enabled: id !== null });

export type MakePocketBook = {
  workout: PocketWorkout;
  signal: AbortSignal;
  /** 0 to 1. */
  onProgress: (done: number) => void;
};

const AWAKE = 'pocket-book';

/** Makes the book and gives the address of its file, which the next one replaces. */
export function useMakePocketBook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: MakePocketBook): Promise<string> => {
      // A phone that falls asleep stops halfway through.
      await activateKeepAwakeAsync(AWAKE).catch(() => undefined);
      try {
        return await makeBook(queryClient, input);
      } finally {
        await deactivateKeepAwake(AWAKE).catch(() => undefined);
      }
    },
  });
}

async function makeBook(
  queryClient: QueryClient,
  { workout, signal, onProgress }: MakePocketBook,
): Promise<string> {
  const loaded = await Promise.all(
    workout.exercises.map(({ figure }) =>
      figure === null ? null : queryClient.ensureQueryData(exerciseQuery(figure)),
    ),
  );
  const folder = new Directory(Paths.cache, 'pocket-book');
  if (folder.exists) folder.delete();
  folder.create({ intermediates: true, idempotent: true });
  const title = pocketTitle(workout);
  const about = {
    id: `urn:hive:workout:${workout.date}`,
    title,
    author: 'Hive',
    language: 'en',
  };
  const file = await writeEpubFile(new File(folder, 'workout.epub'), about, async (writer) => {
    const stage = openStage();
    writer.addChapter({ title: workout.title, body: titlePage(workout) });
    let hasCover = false;
    for (const [index, exercise] of workout.exercises.entries()) {
      const figure = loaded[index];
      writer.addChapter({
        title: exercise.name,
        body: exercisePage(
          exercise,
          figure && exercise.exerciseId === exercise.figure ? figure.steps : [],
        ),
      });
      if (figure) {
        const drawings = await drawingsOf(stage, figure, figureKg(exercise), signal, (share) =>
          onProgress((index + share) / workout.exercises.length),
        );
        const cover = hasCover ? -1 : coverOf(drawings, figure);
        hasCover = true;
        const names = drawings.map((drawing, at) =>
          writer.addPicture(drawing, 'png', at === cover),
        );
        const times = names.length > 1 ? REPETITIONS : 1;
        writer.addFrames(Array.from({ length: times }, () => names).flat());
      }
      const body = turnPage(exercise, workout.exercises[index + 1]);
      writer.addChapter({ title: null, body });
    }
  });
  return file.uri;
}
