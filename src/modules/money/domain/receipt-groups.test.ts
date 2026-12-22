import { collapseReceipts, likelyDuplicates } from './receipt-groups';

const line = (id: string, sourceRef: string | null, amountRsdMinor: number, note = 'Maxi') => ({
  id,
  kind: 'expense' as const,
  space: 'private' as const,
  businessId: null as string | null,
  amountRsdMinor,
  categoryId: 'food',
  date: '2026-11-02',
  createdAt: '',
  note,
  sourceRef,
});

describe('collapseReceipts', () => {
  it('turns the lines of a receipt into one row in printed order, others stay as they are', () => {
    const rows = collapseReceipts([
      line('typed', null, 500),
      line('b', 'wallet:r1:10', 200),
      line('a', 'wallet:r1:2', 100),
      line('single', 'wallet:r2:0', 900),
    ]);
    expect(rows.map((row) => row.kind)).toEqual(['entry', 'receipt', 'entry']);
    expect(rows[1]).toMatchObject({ receiptId: 'r1', shop: 'Maxi', totalRsdMinor: 300 });
    expect(rows[1]).toMatchObject({ lines: [{ id: 'a' }, { id: 'b' }] });
  });
});

describe('likelyDuplicates', () => {
  it('finds a typed entry with the total of a receipt of the same day and owner', () => {
    const receipt = [line('a', 'wallet:r1:0', 100), line('b', 'wallet:r1:1', 200)];
    expect(likelyDuplicates([...receipt, line('typed', null, 300)])).toEqual(
      new Map([['typed', 'Maxi']]),
    );
    expect(likelyDuplicates([...receipt, line('typed', null, 299)]).size).toBe(0);
    const other = { ...line('typed', null, 300), space: 'business' as const, businessId: 'b1' };
    expect(likelyDuplicates([...receipt, other]).size).toBe(0);
    const nextDay = { ...line('typed', null, 300), date: '2026-11-03' };
    expect(likelyDuplicates([...receipt, nextDay]).size).toBe(0);
  });

  it('never matches receipts with each other', () => {
    expect(
      likelyDuplicates([line('a', 'wallet:r1:0', 100), line('b', 'wallet:r2:0', 100)]).size,
    ).toBe(0);
  });
});
