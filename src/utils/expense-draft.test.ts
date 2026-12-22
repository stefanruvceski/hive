import { type ExpenseHandoff, handedOver, handOver, shareableItems } from './expense-draft';

const draft: ExpenseHandoff = {
  title: 'Lidl',
  date: '2026-12-20',
  amountMinor: 1000,
  currency: 'RSD',
  items: [],
};

describe('handing over an expense', () => {
  it('gives the draft back by its id, also when it is read twice', () => {
    const id = handOver(draft);
    expect(handedOver(id)).toEqual(draft);
    expect(handedOver(id)).toEqual(draft);
  });

  it('knows nothing of a made-up id, or of a draft another replaced', () => {
    const old = handOver(draft);
    handOver({ ...draft, title: 'Maxi' });
    expect(handedOver(old)).toBeUndefined();
    expect(handedOver('nope')).toBeUndefined();
    expect(handedOver(undefined)).toBeUndefined();
  });
});

describe('shareableItems', () => {
  const milk = { name: 'Milk', amountMinor: 300 };

  it('keeps lines that add up to the total or less', () => {
    expect(shareableItems([milk], 300)).toEqual([milk]);
    expect(shareableItems([milk], 500)).toEqual([milk]);
  });

  it('gives none when a line is a discount or they are more than the total', () => {
    expect(shareableItems([milk, { name: 'Discount', amountMinor: -50 }], 250)).toEqual([]);
    expect(shareableItems([milk], 200)).toEqual([]);
  });
});
