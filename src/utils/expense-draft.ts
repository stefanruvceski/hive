// Hands a half-filled expense from one app to another (a Wallet receipt to Split, a Split share to
// Money). Modules never import each other, and a receipt's items are too much for route params, so
// the draft waits here, in memory only, and the route carries its id. Tested in expense-draft.test.ts.

export type ExpenseDraftItem = { name: string; amountMinor: number };

export type ExpenseHandoff = {
  title: string;
  /** `YYYY-MM-DD`. */
  date: string;
  amountMinor: number;
  currency: string;
  /** What it was made up of; they add up to at most the amount. */
  items: ExpenseDraftItem[];
};

let last: { id: string; draft: ExpenseHandoff } | null = null;
let count = 0;

/** Keeps `draft` for the screen opened next; returns the id to put in its route. */
export function handOver(draft: ExpenseHandoff): string {
  count += 1;
  last = { id: String(count), draft };
  return last.id;
}

/** The draft with this id; undefined when another replaced it, or Hive was started again since. */
export function handedOver(id: string | undefined): ExpenseHandoff | undefined {
  return id !== undefined && last?.id === id ? last.draft : undefined;
}

/**
 * The lines of a receipt that can be shared out. All or none: with a discount as a line of its own,
 * or lines above the total, what each person had cannot be told from them.
 */
export function shareableItems(
  items: readonly ExpenseDraftItem[],
  totalMinor: number,
): ExpenseDraftItem[] {
  const sum = items.reduce((total, item) => total + item.amountMinor, 0);
  const usable = items.every((item) => item.amountMinor > 0) && sum <= totalMinor;
  return usable ? [...items] : [];
}
