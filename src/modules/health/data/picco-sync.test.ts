import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { readPiccoBox, swapPiccoLetters } from '@/lib/picco-box';

import { swapWithPicco } from './picco-sync';
import { healthSessions } from './schema';
import { putSession, readSession } from './session-store';
import { exercise, session } from '../domain/test-data';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('@/lib/picco-box', () => ({ readPiccoBox: jest.fn(), swapPiccoLetters: jest.fn() }));

// Tuesday is for the legs in the usual plan, Wednesday is for rest, Thursday for the upper body.
const TUESDAY = '2026-12-22';
const START = Date.parse(`${TUESDAY}T18:00:00`) / 1000;
const done = (id: string) =>
  [
    `W\t${id}\t${TUESDAY} strength-legs\t20261222\tstrength-legs\t${START}\t${START + 3000}\tLegs`,
    'E\tkb-goblet-squat\t1\tb\t0\t0\tGoblet squat',
    'S\t240\t8\t',
  ].join('\n');
const box = { server: 'https://box.example', word: 'w', key: 'k' };

/** What Hive left, letter by letter. */
const left = () => jest.mocked(swapPiccoLetters).mock.calls.map(([, letter]) => letter);
const planIn = (letter = '') => /^P\t([^\t]+)/mu.exec(letter)?.[1];

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
  jest.mocked(readPiccoBox).mockResolvedValue(box);
  jest.mocked(swapPiccoLetters).mockResolvedValue(null);
});

it('asks nobody without a Picco', async () => {
  jest.mocked(readPiccoBox).mockResolvedValue(null);
  expect(await swapWithPicco(TUESDAY)).toEqual([]);
  expect(swapPiccoLetters).not.toHaveBeenCalled();
});

it('leaves the next workout', async () => {
  expect(await swapWithPicco(TUESDAY)).toEqual([]);
  expect(left()).toHaveLength(1);
  expect(planIn(left()[0])).toBe(`${TUESDAY} strength-legs`);
});

it('takes a workout once, and then leaves the one after it', async () => {
  jest.mocked(swapPiccoLetters).mockResolvedValue(`1\n${done('first1')}`);
  const came = await swapWithPicco(TUESDAY);
  expect(came.map(({ id }) => id)).toEqual(['picco-first1']);
  expect(readSession('picco-first1')).toMatchObject({ finished: true, title: 'Legs' });
  expect(planIn(left()[1])).toBe('2026-12-24 strength-upper');
  expect(left()[1]).toContain('\nT\tfirst1');
  // Deleted here: the Picco's letter does not bring it back.
  getDb().delete(healthSessions).run();
  expect(await swapWithPicco(TUESDAY)).toEqual([]);
  expect(readSession('picco-first1')).toBeNull();
  // The next one comes beside it.
  jest.mocked(swapPiccoLetters).mockResolvedValue(`1\n${done('first1')}\n${done('second')}`);
  expect((await swapWithPicco(TUESDAY)).map(({ id }) => id)).toEqual(['picco-second']);
  // And the Picco let go of the first.
  jest.mocked(swapPiccoLetters).mockResolvedValue(`1\n${done('second')}`);
  await swapWithPicco(TUESDAY);
  await swapWithPicco(TUESDAY);
  expect(left().at(-1)).not.toContain('first1');
});

it('keeps to itself a workout that is going on here', async () => {
  const going = session(TUESDAY, [exercise('kb-swing', [[16, 10]], { done: false })], {
    finished: false,
  });
  const sets = going.exercises[0]!.sets.map((set) => ({ ...set, done: false }));
  const open = { ...going, exercises: [{ ...going.exercises[0]!, sets }] };
  getDb().transaction((tx) => putSession(tx, open));
  await swapWithPicco(TUESDAY);
  expect(planIn(left()[0])).toBeUndefined();
});

it('keeps what it has when the letter is not one', async () => {
  jest.mocked(swapPiccoLetters).mockResolvedValue('<html>');
  expect(await swapWithPicco(TUESDAY)).toEqual([]);
  expect(getDb().select().from(healthSessions).all()).toEqual([]);
});
