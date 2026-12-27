import type { HomeAppRow } from './home-groups';
import { type HomeSummaryResult, todayModules, visibleUpNext, wholeFacts } from './home-summary';

const summary = (): HomeSummaryResult => ({ status: 'pending' });
const modules = [
  { id: 'habits', useHomeSummary: summary },
  { id: 'books' },
  { id: 'health', useHomeSummary: summary },
];
const row = (moduleId: string, hidden: boolean): HomeAppRow => ({
  moduleId,
  groupId: 'body-mind',
  position: 0,
  pinnedPosition: null,
  hidden,
});

describe('todayModules', () => {
  it.each([
    ['nothing stored', [], ['habits', 'health']],
    ['a hidden provider is left out', [row('health', true)], ['habits']],
    ['a stored, visible provider stays', [row('habits', false)], ['habits', 'health']],
    ['all providers hidden', [row('habits', true), row('health', true)], []],
  ])('%s', (_name, apps, expected) => {
    const result = todayModules(modules, { groups: [], apps });
    expect(result.map((module) => module.id)).toEqual(expected);
  });

  it('is empty without providers', () => {
    expect(todayModules([{ id: 'books' }], { groups: [], apps: [] })).toEqual([]);
  });
});

// A widget lists at most three; with more, two and "+N more" (#33 review).
describe('visibleUpNext', () => {
  const items = ['a', 'b', 'c', 'd', 'e'];
  it.each([
    [0, [], 0],
    [1, ['a'], 0],
    [3, ['a', 'b', 'c'], 0],
    [4, ['a', 'b'], 2],
    [5, ['a', 'b'], 3],
  ])('%d to do → shows %o and %d more', (count, shown, more) => {
    expect(visibleUpNext(items.slice(0, count))).toEqual({ shown, more });
  });
});

// A widget's last line breaks between its facts, not inside one (non-breaking spaces).
describe('wholeFacts', () => {
  it.each([
    ['Low recovery, 1 ring closed', 'Low\u00A0recovery, 1\u00A0ring\u00A0closed'],
    ['7 receipts · 1 waiting', '7\u00A0receipts\u00A0· 1\u00A0waiting'],
    // One fact wraps like any sentence.
    ['Tap to add a card or scan a receipt', 'Tap to add a card or scan a receipt'],
    // A fact too long for a line still wraps inside.
    [
      '2 cards · tap to scan a receipt or add a card',
      '2\u00A0cards\u00A0· tap to scan a receipt or add a card',
    ],
    // A comma inside an amount is not a break between facts.
    ['You owe 1,900 RSD', 'You owe 1,900 RSD'],
    ['', ''],
  ])('%s', (body, expected) => {
    expect(wholeFacts(body)).toBe(expected);
  });
});
