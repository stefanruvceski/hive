import { homeSummary } from './home-summary';
import { testData, wellness } from './test-data';

// The week of 21 December 2026 on the usual plan: legs on Tuesday at 06:00, rest + walk on Wednesday.
const tuesday = '2026-12-22';
const wednesday = '2026-12-23';

describe('homeSummary', () => {
  it('puts the time of a workout still ahead above its name, and the rest under it', () => {
    expect(homeSummary(testData(), tuesday)).toMatchObject({
      caption: 'Today · 06:00',
      headline: 'Legs',
      body: '',
      label: 'Legs, At 06:00, 0 of 5 workouts this week',
    });
    const rested = testData({ wellness: [wellness(tuesday, { hrv: 60, sleepSeconds: 27_000 })] });
    expect(homeSummary(rested, tuesday)).toMatchObject({
      body: expect.stringMatching(/^Recovered/),
    });
  });

  it('says a workout is done instead of its time', () => {
    const data = testData({ doneByHand: new Set([tuesday]) });
    expect(homeSummary(data, tuesday)).toMatchObject({
      caption: 'Today · Done',
      headline: 'Legs',
      label: expect.stringMatching(/^Legs, Done, /),
    });
  });

  it('says a rest day is one under its name', () => {
    expect(homeSummary(testData(), wednesday)).toMatchObject({
      caption: 'Today',
      headline: 'Rest + walk',
      body: 'Rest day',
      label: expect.stringMatching(/^Rest \+ walk, Rest day, /),
    });
  });
});
