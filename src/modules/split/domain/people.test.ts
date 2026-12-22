import { groupsOf, mergeOptions, peopleUsedIn, sameName } from './people';
import type { ExpenseLike } from './splits';

const person = (id: string, name: string, isMe = false) => ({ id, name, isMe });
const people = [person('me', 'You', true), person('ana', 'Ana'), person('bo', 'Đorđe')];

const expense = (over: Partial<ExpenseLike> = {}): ExpenseLike & { groupId: string } => ({
  groupId: 'g1',
  amount: 1000,
  rate: 1,
  method: 'equal',
  paidBy: { me: 1000 },
  values: { me: 1, ana: 1 },
  items: [],
  ...over,
});

describe('sameName', () => {
  it('finds someone whatever the case, script or diacritics', () => {
    expect(sameName(people, ' ANA ')?.id).toBe('ana');
    expect(sameName(people, 'Ђорђе')?.id).toBe('bo');
    expect(sameName(people, 'Cleo')).toBeUndefined();
    expect(sameName(people, ' ')).toBeUndefined();
  });

  it('never takes you for someone else', () => {
    expect(sameName(people, 'you')).toBeUndefined();
  });
});

describe('peopleUsedIn', () => {
  const group = { id: 'g1', members: ['me', 'ana', 'bo'] };

  it('names payers, sharers, item people and both sides of a settle-up', () => {
    const used = peopleUsedIn(group, {
      expenses: [
        expense(),
        expense({ method: 'items', items: [{ name: 'x', amount: 1, people: ['bo'] }] }),
        { ...expense({ paidBy: { zed: 1 } }), groupId: 'g2' },
      ],
      payments: [{ groupId: 'g1', fromId: 'cy', toId: 'me' }],
    });
    expect([...used].sort()).toEqual(['ana', 'bo', 'cy', 'me']);
  });

  it('counts every member of an expense split among everyone', () => {
    const used = peopleUsedIn(group, { expenses: [expense({ values: {} })], payments: [] });
    expect([...used].sort()).toEqual(['ana', 'bo', 'me']);
  });
});

describe('merging people', () => {
  const groups = [
    { id: 'g1', name: 'Flat', members: ['me', 'ana'] },
    { id: 'g2', name: 'Trip', members: ['me', 'ana2', 'cleo'] },
  ];
  const all = [...people, person('ana2', 'Ana M.'), person('cleo', 'Cleo')];
  const rows = { expenses: [], payments: [] };

  it('offers only people with no group in common', () => {
    expect(mergeOptions('ana2', all, groups, rows).map((p) => p.id)).toEqual(['ana', 'bo']);
    expect(groupsOf('bo', groups, rows)).toEqual([]);
  });
});
