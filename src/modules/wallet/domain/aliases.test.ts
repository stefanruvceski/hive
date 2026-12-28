import {
  type AliasGroup,
  applyNames,
  canonical,
  groupIndex,
  groupOf,
  groupsFromRows,
  merge,
  pair,
  putBack,
  rename,
  rowsFromGroups,
  unmerge,
} from './aliases';

// Ported from hive-poc AliasesTest.kt.
describe('aliases', () => {
  it('merges, renames and unmerges', () => {
    let g: AliasGroup[] = merge([], 'A', 'B');
    expect(canonical(g, 'B')).toBe('A');
    g = rename(g, 'B', 'Nice');
    g = merge(g, 'C', 'A'); // C joins the named group: the name stays
    expect(g).toHaveLength(1);
    expect(g[0]?.keys).toEqual(['C', 'A', 'B']);
    expect(g[0]?.name).toBe('Nice');
    expect(merge(g, 'A', 'B')).toEqual(g);
    expect(unmerge(g, 'B')).toEqual([]);
    expect(canonical(g, 'X')).toBe('X');
  });

  it('renames a key that has no group yet, and clears with a blank name', () => {
    const g = rename([], 'A', ' Mine ');
    expect(groupOf(g, 'A')?.name).toBe('Mine');
    expect(rename(g, 'A', '')).toEqual([]);
    expect(groupOf(rename([], 'A', null), 'A')).toBeUndefined();
    expect(pair('B', 'A')).toBe('A|B');
  });

  it('keeps a merged group when only its name is cleared', () => {
    const g = rename(merge([], 'A', 'B'), 'A', null);
    expect(g).toHaveLength(1);
    expect(g[0]?.name).toBeNull();
  });

  it('survives a round trip through stored rows', () => {
    const groups = [...rename(merge([], 'A', 'B'), 'A', 'Nice'), { keys: ['Z'], name: 'Only' }];
    let n = 0;
    expect(groupsFromRows(rowsFromGroups(groups, () => `g${n++}`))).toEqual(groups);
  });
});

describe('groupIndex', () => {
  it('finds the same group as groupOf', () => {
    const groups = merge(merge([], 'A', 'B'), 'C', 'D');
    const index = groupIndex(groups);
    for (const key of ['A', 'B', 'C', 'D', 'X']) expect(index.get(key)).toBe(groupOf(groups, key));
  });
});

describe('many names at once', () => {
  const before: AliasGroup[] = [
    { keys: ['A', 'B'], name: null },
    { keys: ['X'], name: 'Ex' },
    { keys: ['K'], name: 'Known' },
  ];
  const names = [
    { keys: ['A', 'C'], name: 'Ay' },
    { keys: ['K', 'L'], name: 'Known' },
    { keys: ['D'], name: 'Dee' },
  ];
  const sorted = (groups: readonly AliasGroup[]) =>
    [...groups].sort((a, b) => (a.keys[0] ?? '').localeCompare(b.keys[0] ?? ''));

  it('names and joins, and leaves the rest alone', () => {
    expect(sorted(applyNames(before, names))).toEqual([
      { keys: ['A', 'B', 'C'], name: 'Ay' },
      { keys: ['D'], name: 'Dee' },
      { keys: ['K', 'L'], name: 'Known' },
      { keys: ['X'], name: 'Ex' },
    ]);
  });

  it('are put back as they were, without what was changed elsewhere in between', () => {
    const keys = names.flatMap((name) => name.keys);
    const after = rename(applyNames(before, names), 'X', 'Changed later');
    expect(sorted(putBack(after, keys, before))).toEqual([
      { keys: ['A', 'B'], name: null },
      { keys: ['K'], name: 'Known' },
      { keys: ['X'], name: 'Changed later' },
    ]);
  });

  it('never file one spelling twice, whatever was unmerged or merged in between', () => {
    const keys = names.flatMap((name) => name.keys);
    // B was split off and named, D joined a product the names never touched.
    const split = rename(unmerge(applyNames(before, names), 'B'), 'B', 'Bee');
    const after = merge(split, 'X', 'D');
    const back = putBack(after, keys, before);
    const filed = back.flatMap((group) => group.keys);
    expect(new Set(filed).size).toBe(filed.length);
    expect(groupOf(back, 'B')?.name).toBe('Bee');
    expect(groupOf(back, 'X')?.name).toBe('Ex');
  });
});
