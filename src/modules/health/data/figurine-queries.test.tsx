import { shareAsync } from 'expo-sharing';
import { strFromU8, unzipSync } from 'fflate';

import { testFiles } from '@/lib/db/testing/fake-expo-file-system';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import { useFigurine, useShareFigurine } from './figurine-queries';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(async () => undefined) }));

const plan = {
  figure: 'kb-goblet-squat',
  kg: 24,
  moment: 'end',
  tall: 90,
  lines: ['24 kg', '12 Nov 2026'],
} as const;

beforeEach(() => testFiles.clear());

it('draws the figurine and says how large it is', async () => {
  const drawing = await readQuery(() => useFigurine(plan, 25));
  expect(testFiles.get(drawing?.uri.slice(7) ?? '')).toMatch(/^.PNG/);
  expect(drawing?.size.high).toBeGreaterThan(60);
  expect(drawing?.size.high).toBeLessThan(110);
});

it('makes the file and shares it', async () => {
  await runMutation(useShareFigurine, { name: 'Goblet squat 24 kg', plan });
  const path = '/data/cache/figurine/goblet-squat-24-kg.3mf';
  expect(shareAsync).toHaveBeenCalledWith(
    `file://${path}`,
    expect.objectContaining({ mimeType: 'model/3mf' }),
  );
  const bytes = Uint8Array.from(testFiles.get(path) ?? '', (letter) => letter.charCodeAt(0));
  const model = strFromU8(unzipSync(bytes)['3D/3dmodel.model'] ?? new Uint8Array());
  expect(model).toContain('<metadata name="Title">Goblet squat 24 kg</metadata>');
});
