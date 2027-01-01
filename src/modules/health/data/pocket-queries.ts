// Draws the workout's book for an e-reader, and the same drawing for the screen before it is made.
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

/** Half a megabyte of body: read when the first drawing is made. */
function openStage(): InkStage {
  const body = require('../../../../assets/figure/body.json') as BodyData;
  const ink = require('../../../../assets/figure/ink.json') as InkData;
  return new InkStage(body, ink, PAGE.width, PAGE.height);
}

/** Where a repetition starts and ends, as one PNG. */
async function drawingOf(
  stage: InkStage,
  exercise: LoadedExercise,
  kg: number,
  signal: AbortSignal,
): Promise<Uint8Array> {
  const { turn } = bestMoment(exercise.move, exercise.main);
  await breathe(signal);
  const { width, height, grey } = stage.draw(exercise, kg, turn);
  // Packing it is half the work, so the screen gets a turn in between.
  await breathe(signal);
  return encodeGreyPng(width, height, grey, 1);
}

const previewFolder = () => new Directory(Paths.cache, 'pocket-preview');

/** The drawing of one exercise as a file, to show the page before the book is made. */
const pocketDrawingQuery = (id: string, kg: number) =>
  queryOptions({
    queryKey: healthKeys.pocketDrawing(id, kg),
    queryFn: async ({ client, signal }): Promise<string | null> => {
      const exercise = await client.ensureQueryData(exerciseQuery(id));
      if (!exercise) return null;
      const drawing = await drawingOf(openStage(), exercise, kg, signal);
      const folder = previewFolder();
      folder.create({ intermediates: true, idempotent: true });
      const file = new File(folder, `${id}-${kg}.png`);
      file.create({ overwrite: true });
      await file.write(drawing);
      return file.uri;
    },
    // The same drawing every time. Not kept for long: Android may empty the cache the files are in.
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 60_000,
  });

export const usePocketDrawing = (id: string | null, kg: number) =>
  useQuery({ ...pocketDrawingQuery(id ?? '', kg), enabled: id !== null });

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
        const drawing = await drawingOf(stage, figure, figureKg(exercise), signal);
        writer.addFrames([writer.addPicture(drawing, 'png', !hasCover)]);
        hasCover = true;
      }
      onProgress((index + 1) / workout.exercises.length);
      const body = turnPage(exercise, workout.exercises[index + 1]);
      writer.addChapter({ title: null, body });
    }
  });
  return file.uri;
}
