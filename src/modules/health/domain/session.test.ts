import { analyzeDay } from './analysis';
import { barPath, heightOf, linePath, scaleOf } from './chart';
import {
  type ClockState,
  lap,
  LEAD_IN,
  nextStretch,
  pauseClock,
  resumeClock,
  startClock,
} from './clock';
import { homeSummary } from './home-summary';
import { findExercises, listExercises } from './library-search';
import { routeMap, tileUrl } from './map-tiles';
import {
  addSet,
  dropSet,
  finishedSession,
  moveExercise,
  removeExercise,
  roundsToSets,
  setKg,
  setReps,
  setToFailure,
  stepKg,
  tickSet,
} from './session-edit';
import { shareContent } from './share-content';
import { activity, exercise, session, testData, wellness } from './test-data';
import { liveContent, widgetContent } from './widget-content';
import { findReady } from '../exercises/ready';

const bells = [8, 12, 16, 20, 24, 28, 32];
const open = (ids: string[]) =>
  session(
    '2026-12-22',
    ids.map((id) => ({
      ...exercise(id, [[16, 8], [16, 8], [16, 8]]), // prettier-ignore
      done: false,
      sets: [16, 16, 16].map((kg) => ({ kg, reps: 8, done: false, warmup: false })),
    })),
    { finished: false },
  );
const row = 'row-kb-swing';

describe('changing a workout', () => {
  it('goes a bell up for this set and the ones after it', () => {
    const ticked = tickSet(open(['kb-swing']), row, 0, true);
    const heavier = setKg(ticked, row, 1, 20);
    expect(heavier.exercises[0]?.sets.map((set) => set.kg)).toEqual([16, 20, 20]);
    expect(setKg(heavier, row, 9, 24)).toEqual(heavier);
  });

  it('steps through the bells there are, and through plates for the rest', () => {
    const swing = exercise('kb-swing', []);
    expect(stepKg(swing, 16, true, bells)).toBe(20);
    expect(stepKg(swing, 32, true, bells)).toBe(32);
    expect(stepKg(swing, 8, false, bells)).toBe(0);
    expect(stepKg(exercise('bb-deadlift', []), 60, true, bells)).toBe(62.5);
    expect(stepKg(exercise('bb-deadlift', []), 1, false, bells)).toBe(0);
  });

  it('adds, drops and counts sets', () => {
    const more = addSet(open(['kb-swing']), row);
    expect(more.exercises[0]?.sets).toHaveLength(4);
    expect(dropSet(more, row).exercises[0]?.sets).toHaveLength(3);
    const one = session('2026-12-22', [exercise('kb-swing', [[16, 8]])]);
    expect(dropSet(one, row)).toEqual(one);
    expect(setReps(one, row, 0, 0).exercises[0]?.sets[0]?.reps).toBe(1);
    expect(setToFailure(one, row, false).exercises[0]?.toFailure).toBe(false);
  });

  it('moves and removes exercises', () => {
    const three = open(['kb-swing', 'kb-row', 'kb-press']);
    const order = (value: typeof three) => value.exercises.map((entry) => entry.exerciseId);
    expect(order(moveExercise(three, 'row-kb-press', -1))).toEqual(['kb-swing', 'kb-press', 'kb-row']); // prettier-ignore
    expect(moveExercise(three, row, -1)).toBe(three);
    expect(order(removeExercise(three, 'row-kb-row'))).toEqual(['kb-swing', 'kb-press']);
  });

  it('keeps what was ticked, or everything when nothing was', () => {
    const two = open(['kb-swing', 'kb-row']);
    const some = finishedSession(tickSet(two, row, 0, true));
    expect(some.exercises).toHaveLength(1);
    expect(some.exercises[0]?.sets).toHaveLength(1);
    expect(finishedSession(two).exercises.flatMap((entry) => entry.sets)).toHaveLength(6);
  });
});

describe('the clock', () => {
  const at = (state: ClockState) => [state.at, state.stretches[state.at]?.kind];

  it('runs an EMOM without losing time between minutes', () => {
    const workout = findReady('swing-goblet');
    if (!workout) throw new Error('missing');
    let state = startClock(workout, 0);
    expect(state.until).toBe(LEAD_IN * 1000);
    // Each stretch is noticed a little late; the next one still starts where it should.
    const ends: (number | null)[] = [];
    while (!state.finished) {
      state = nextStretch(state, (state.until ?? 0) + 180);
      ends.push(state.until);
    }
    const minutes = Array.from({ length: 16 }, (_, index) => (LEAD_IN + 60 * (index + 1)) * 1000);
    expect(ends).toEqual([...minutes, null]);
    expect(state).toMatchObject({ finished: true, done: [8, 8] });
  });

  it('waits for the user in a complex, and rests by the clock', () => {
    const workout = findReady('armor');
    if (!workout) throw new Error('missing');
    let state = nextStretch(startClock(workout, 0), 5000);
    expect(state.until).toBeNull();
    state = nextStretch(nextStretch(nextStretch(state, 9000), 12_000), 20_000);
    expect(at(state)).toEqual([3, 'rest']);
    expect(state.until).toBe(80_000);
    expect(state.done).toEqual([1, 1, 1]);
    expect(nextStretch(nextStretch(state, 80_000), 90_000, false).done).toEqual([1, 1, 1]);
  });

  it('counts laps of an AMRAP and can be paused', () => {
    const workout = findReady('push-pull-12');
    if (!workout) throw new Error('missing');
    let state = nextStretch(startClock(workout, 0), 5000);
    expect(state.until).toBe(5000 + 720_000);
    for (let index = 0; index < 4; index += 1) state = lap(state, 3);
    expect(state.done).toEqual([2, 1, 1]);
    expect(state.stretches[0]).toMatchObject({ station: 1, round: 1 });
    const paused = pauseClock(state, 65_000);
    expect(paused).toMatchObject({ until: null, left: 660_000 });
    expect(resumeClock(paused, 100_000).until).toBe(760_000);
    expect(resumeClock(state, 1)).toBe(state);
  });

  it('becomes sets', () => {
    expect(roundsToSets(18, 10, 3, bells).map((set) => set.kg)).toEqual([16, 16, 16]);
    expect(roundsToSets(0, 10, 1, bells)[0]).toMatchObject({ kg: 0, reps: 10, done: true });
  });
});

describe('finding an exercise', () => {
  const none = { query: '', equipment: null, group: null };
  const own = {
    id: 'own-1',
    name: 'Lat pulldown',
    equipment: 'other',
    weights: 1,
    perSide: false,
    timed: false,
    muscles: ['lats', 'nonsense'],
    looksLike: 'bar-pull-up',
    archivedAt: null,
  };

  it('looks at names, muscles and equipment', () => {
    const list = listExercises([own, { ...own, id: 'gone', archivedAt: 'x' }]);
    const ids = (filter: object) =>
      findExercises(list, { ...none, ...filter }).map((entry) => entry.id);
    expect(ids({ equipment: 'own' })).toEqual(['own-1']);
    expect(ids({ query: 'swing' })[0]).toContain('kb-swing');
    expect(ids({ query: 'press one-arm' })).toContain('kb-press');
    expect(ids({ query: 'hamstrings', equipment: 'barbell' })).toContain('bb-rdl');
    expect(ids({ group: 'Core', equipment: 'bodyweight' })).toContain('bw-plank');
    expect(ids({ query: 'zzz' })).toEqual([]);
    expect(list[0]).toMatchObject({ main: ['lats'], own: true });
  });
});

describe('charts', () => {
  it('scale with a little air, and bars from zero', () => {
    expect(scaleOf([10, 20])).toEqual({ low: 8.8, high: 21.2 });
    expect(scaleOf([10, 20], true)).toMatchObject({ low: 0 });
    expect(scaleOf([5, 5])).toEqual({ low: 4, high: 6 });
    expect(scaleOf([])).toEqual({ low: 0, high: 1 });
    const scale = { low: 0, high: 10 };
    expect([heightOf(10, scale, 100), heightOf(10, scale, 100, true)]).toEqual([0, 100]);
  });

  it('draw nothing for nothing, and never swing past a point', () => {
    expect(linePath([])).toBe('');
    expect(barPath(0, 10, 10, 10, 4)).toBe('');
    expect(barPath(0, 0, 10, 20, 4)).toContain('Q');
    // Flat, then up: the curve must stay flat until the last flat point.
    const path = linePath([{ x: 0, y: 5 }, { x: 10, y: 5 }, { x: 20, y: 0 }]); // prettier-ignore
    expect(path.startsWith('M0.0 5.0C3.3 5.0 6.7 5.0 10.0 5.0')).toBe(true);
  });
});

describe('a route on the map', () => {
  it('covers the picture with tiles and puts the route inside', () => {
    const route = [{ lat: 44.81, lng: 20.44 }, { lat: 44.83, lng: 20.48 }]; // prettier-ignore
    const { tiles, tileSize, points } = routeMap(route, 900, 500, 70);
    expect(tileSize).toBeGreaterThanOrEqual(256);
    expect(tileSize).toBeLessThanOrEqual(1024);
    for (const { x, y } of points) {
      expect(x).toBeGreaterThanOrEqual(69);
      expect(x).toBeLessThanOrEqual(831);
      expect(y).toBeGreaterThanOrEqual(69);
      expect(y).toBeLessThanOrEqual(431);
    }
    expect(Math.min(...tiles.map((tile) => tile.left))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((tile) => tile.left + tileSize))).toBeGreaterThanOrEqual(900);
    // North is up.
    expect((points[1]?.y ?? 0) < (points[0]?.y ?? 0)).toBe(true);
    const [tile] = tiles;
    expect(tile && tileUrl(tile, 'streets')).toMatch(/^https:.*\/tile\/\d+\/\d+\/\d+$/);
  });
});

describe('outside the app', () => {
  const today = '2026-12-22'; // legs and sauna

  it('says the same on Home, the widgets and the lock screen', () => {
    const data = testData({
      wellness: [wellness(today, { hrv: 60, sleepSeconds: 27_000 })],
      weights: [{ date: today, kg: 81.4, source: 'watch' }],
    });
    expect(homeSummary(data, today)).toMatchObject({
      caption: 'Today · 06:00',
      headline: 'Legs',
      body: 'Recovered, 1 ring closed',
    });
    const widgets = widgetContent(data, today);
    expect(widgets.today).toMatchObject({ title: 'Legs', action: 'Start workout' });
    expect(widgets.recovery).toMatchObject({ word: 'Good', line: 'HRV 60 · 7h 30m' });
    expect(widgets.weight.value).toBe('81,4 kg');
    expect(widgets.week.days).toHaveLength(7);
    expect(widgetContent(testData(), today).recovery.word).toBe('No data');

    const going = open(['kb-swing']);
    expect(liveContent(going, '18:42')).toMatchObject({
      title: 'kb-swing',
      line: 'Set 1 of 3 · 16 kg × 8 reps',
      rest: 'Rest until 18:42',
      canTick: true,
    });
    // Warm-ups have no number, here and on the screen.
    const warm = { kg: 8, reps: 8, done: true, warmup: true };
    const [swing] = going.exercises;
    if (!swing) throw new Error('missing');
    const warmed = { ...going, exercises: [{ ...swing, sets: [warm, ...swing.sets] }] };
    expect(liveContent(warmed, null).line).toBe('Set 1 of 3 · 16 kg × 8 reps');
    const finished = [0, 1, 2].reduce((value, set) => tickSet(value, row, set, true), going);
    expect(liveContent(finished, null)).toMatchObject({ progress: 1, canTick: false });
  });

  it('makes a picture of a workout, a run, or nothing', () => {
    const lifted = testData({
      sessions: [session(today, [exercise('kb-swing', [[16, 10]])], { saunaMinutes: 20 })],
    });
    expect(shareContent(analyzeDay(lifted, today, today))).toMatchObject({
      title: 'Legs',
      lines: [{ name: 'kb-swing', amount: '16 kg × 10' }],
      activityId: null,
    });
    const run = activity('2026-12-25', 'Run', { meters: 5000, seconds: 1700, averageHr: 148 });
    expect(
      shareContent(analyzeDay(testData({ activities: [run] }), '2026-12-25', '2026-12-25')),
    ).toMatchObject({ title: 'Run 25–30 min', activityId: run.id });
    expect(shareContent(analyzeDay(testData(), today, today))).toBeNull();
  });
});
