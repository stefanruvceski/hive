import {
  allRecords,
  currentSet,
  deloadKg,
  exerciseHistory,
  hintFor,
  hintText,
  lastTime,
  recordOf,
  recordText,
  reviewSession,
  sessionVolume,
  trendOf,
  volumeChange,
  volumeOf,
  warmupSets,
  withSetDone,
  withWarmups,
} from './strength';
import { exercise, session } from './test-data';

const bells = [8, 12, 16, 20, 24, 28, 32];
const swing = (kg: number, reps: number, more = {}) =>
  exercise('kb-swing', [[kg, reps], [kg, reps]], more); // prettier-ignore

describe('the next weight', () => {
  it('takes the next bell after ten reps', () => {
    expect(hintFor(swing(16, 10), bells)).toEqual({
      kind: 'heavier',
      lastKg: 16,
      lastReps: 10,
      kg: 20,
    });
  });

  it('takes it after eight too, when the set stopped short of failure', () => {
    expect(hintFor(swing(16, 8, { toFailure: false }), bells)?.kind).toBe('heavier');
    expect(hintFor(swing(16, 8, { toFailure: true }), bells)?.kind).toBe('reps');
  });

  it('goes back under six reps and stays put at the ends of the rack', () => {
    expect(hintFor(swing(20, 4), bells)).toMatchObject({ kind: 'lighter', kg: 16 });
    expect(hintFor(swing(32, 12), bells)?.kind).toBe('reps');
    expect(hintFor(swing(8, 3), bells)?.kind).toBe('reps');
    expect(hintFor(null, bells)).toBeNull();
    expect(hintFor(swing(0, 12), bells)).toBeNull();
  });

  it('says it in a sentence', () => {
    const hint = hintFor(swing(16, 10), bells);
    expect(hint && hintText(hint)).toBe('Last time 16 kg × 10. Take 20 kg today.');
  });

  it('warms up on bells that exist', () => {
    expect(warmupSets(24, bells).map(({ kg, reps }) => [kg, reps])).toEqual([[8, 8], [16, 5]]); // prettier-ignore
    expect(warmupSets(12, bells).map((set) => set.kg)).toEqual([8]);
    expect(warmupSets(8, bells)).toEqual([]);
    const again = withWarmups(withWarmups(swing(24, 8).sets, bells), bells);
    expect(again.map((set) => set.warmup)).toEqual([true, true, false, false]);
  });

  it('goes down to about 70% in a lighter week', () => {
    expect(deloadKg(24, bells)).toBe(16);
    expect(deloadKg(8, bells)).toBe(8);
    expect(deloadKg(0, bells)).toBe(0);
  });
});

describe('volume and records', () => {
  it('counts both sides and both hands', () => {
    expect(volumeOf(swing(16, 10))).toBe(320);
    expect(volumeOf(swing(16, 10, { perSide: true }))).toBe(640);
    expect(volumeOf(swing(16, 10, { weights: 2 }))).toBe(640);
    expect(volumeOf(swing(16, 30, { timed: true }))).toBe(0);
  });

  it('knows heavier, more reps and more volume', () => {
    const before = exerciseHistory(
      [session('2026-12-01', [swing(16, 8)]), session('2026-12-08', [swing(20, 6)])],
      swing(0, 0),
    );
    expect(before).toHaveLength(2);
    expect(recordOf(swing(24, 5), before)?.kind).toBe('weight');
    expect(recordOf(swing(20, 7), before)?.kind).toBe('reps');
    expect(recordOf(swing(16, 20), before)?.kind).toBe('volume');
    expect(recordOf(swing(16, 8), before)).toBeNull();
    expect(recordOf(swing(24, 5), [])).toBeNull();
    const record = recordOf(swing(24, 5), before);
    expect(record && recordText(swing(24, 5), record)).toBe('kb-swing: 24 kg × 5');
  });

  it('finds every record in one pass', () => {
    const sessions = [16, 20, 20, 24].map((kg, index) =>
      session(`2026-12-0${index + 1}`, [swing(kg, 8)]),
    );
    expect(allRecords(sessions).map((record) => record.date)).toEqual(['2026-12-02', '2026-12-04']);
  });

  it('matches old history by name when there is no id', () => {
    const old = session('2026-11-01', [swing(16, 8, { exerciseId: null, name: 'KB-Swing ' })]);
    expect(lastTime([old], { id: 'new', date: '2026-12-01' }, swing(0, 0))).not.toBeNull();
    expect(lastTime([old], { id: 'new', date: '2026-10-01' }, swing(0, 0))).toBeNull();
  });
});

describe('a workout going on', () => {
  const two = [swing(16, 10), exercise('kb-row', [[16, 8]])].map((entry) => ({
    ...entry,
    done: false,
    sets: entry.sets.map((set) => ({ ...set, done: false })),
  }));

  it('points at the first set that is not done', () => {
    expect(currentSet(two)).toEqual({ exercise: 0, set: 0 });
    const [first, second] = two;
    if (!first || !second) throw new Error('missing');
    const half = withSetDone(first, 0, true);
    expect(half.done).toBe(false);
    expect(currentSet([half, second])).toEqual({ exercise: 0, set: 1 });
    const whole = withSetDone(half, 1, true);
    expect(whole.done).toBe(true);
    expect(currentSet([whole, second])).toEqual({ exercise: 1, set: 0 });
    expect(currentSet([whole, withSetDone(second, 0, true)])).toBeNull();
    expect(withSetDone(whole, 0, false).done).toBe(false);
  });

  it('counts only what is ticked until it is finished', () => {
    const open = session('2026-12-01', [swing(16, 10), { ...swing(20, 10), done: false }], {
      finished: false,
    });
    expect(sessionVolume(open)).toBe(320);
    expect(sessionVolume({ ...open, finished: true })).toBe(720);
  });
});

describe('the review of a workout', () => {
  it('compares with the last one of its kind and lists records', () => {
    const before = session('2026-12-01', [swing(16, 10)], { id: 'a' });
    const now = session('2026-12-08', [swing(20, 10)], {
      id: 'b',
      saunaMinutes: 20,
      workSeconds: 600,
      restSeconds: 1200,
      rests: 10,
    });
    expect(volumeChange([before, now], now)).toBe(25);
    expect(trendOf(swing(20, 10), swing(16, 10))).toBe('up');
    expect(trendOf(swing(16, 9), swing(16, 10))).toBe('down');
    expect(trendOf(swing(16, 10), swing(16, 10))).toBe('same');
    expect(trendOf(swing(16, 10), null)).toBeNull();
    expect(reviewSession([before, now], now, { seconds: 2400, averageHr: 121.4 })).toEqual([
      '1 exercise · 400 kg lifted · +25% vs last time',
      'Record: kb-swing: 20 kg × 10',
      'Watch: 40 min · avg HR 121 · 10 kg/min',
      'Work 10 min · rest 20 min · 2:00 between sets',
      'Sauna 20 min',
    ]);
  });
});
