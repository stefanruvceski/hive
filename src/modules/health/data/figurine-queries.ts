// Makes the figurine of a lift: a drawing of it for the screen, and the file for a 3D printer.
import {
  keepPreviousData,
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import { breathe } from '@/utils/breathe';
import { encodeGreyPng } from '@/utils/grey-png';

import { exerciseQuery } from './exercise-queries';
import { healthKeys } from './keys';
import { type InkData, InkStage } from '../figure/ink';
import { modelFile } from '../figure/model-file';
import { drawn, Sculptor, type Statue, type StatuePlan } from '../figure/statue';
import type { BodyData } from '../figure/types';

export type FigurinePlan = Pick<StatuePlan, 'kg' | 'moment' | 'tall' | 'lines'> & {
  /** The exercise whose movement is shown. */
  figure: string;
};

const PAGE = { width: 480, height: 640 } as const;

/** Half a megabyte of body: read for the first figurine, and let go a while after the last. */
const workshopQuery = () =>
  queryOptions({
    queryKey: healthKeys.workshop(),
    queryFn: () => {
      const body = require('../../../../assets/figure/body.json') as BodyData;
      const ink = require('../../../../assets/figure/ink.json') as InkData;
      return {
        sculptor: new Sculptor(body, ink),
        stage: new InkStage(body, ink, PAGE.width, PAGE.height),
      };
    },
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 60_000,
  });

async function carved(
  client: QueryClient,
  { figure, ...plan }: FigurinePlan,
  signal?: AbortSignal,
): Promise<Statue> {
  const exercise = await client.ensureQueryData(exerciseQuery(figure));
  if (!exercise) throw new Error('There is no movement for this exercise.');
  const { sculptor } = await client.ensureQueryData(workshopQuery());
  await breathe(signal);
  return sculptor.carve({ ...plan, move: exercise.move, tracks: exercise.tracks });
}

/** An empty folder of the cache. */
function emptyFolder(name: string): Directory {
  const folder = new Directory(Paths.cache, name);
  if (folder.exists) folder.delete();
  folder.create({ intermediates: true, idempotent: true });
  return folder;
}

/** A drawing of the figurine seen from `turn` degrees around it, and its size in millimetres. */
const figurineQuery = (plan: FigurinePlan, turn: number) =>
  queryOptions({
    queryKey: healthKeys.figurine(plan, turn),
    queryFn: async ({ client, signal }) => {
      const statue = await carved(client, plan, signal);
      const { stage } = await client.ensureQueryData(workshopQuery());
      await breathe(signal);
      const { width, height, grey } = stage.model(drawn(statue), turn);
      await breathe(signal);
      const file = new File(emptyFolder('figurine-preview'), `${Date.now()}.png`);
      file.create({ overwrite: true });
      await file.write(encodeGreyPng(width, height, grey, 1));
      return { uri: file.uri, size: statue.size };
    },
    // Only the last one is kept, and its file goes with the next.
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  });

export const useFigurine = (plan: FigurinePlan, turn: number) =>
  useQuery({ ...figurineQuery(plan, turn), placeholderData: keepPreviousData });

/** Makes the file and opens the share sheet, from where it goes to a computer or a slicer. */
export function useShareFigurine() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, plan }: { name: string; plan: FigurinePlan }) => {
      const { parts } = await carved(client, plan);
      await breathe();
      const bytes = modelFile(name, parts);
      const title = name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase();
      const file = new File(emptyFolder('figurine'), `${title}.3mf`);
      file.create({ overwrite: true });
      await file.write(bytes);
      await shareAsync(file.uri, { mimeType: 'model/3mf', UTI: 'org.3mf.3mf' });
    },
  });
}
