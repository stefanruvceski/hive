// What Search can do with the words typed into it ("coffee 350" → an expense). Pure types: the
// apps make the actions (`useTypedActions` in the registry), Search shows them.

export type TypedAction = {
  /** Unique within its app. */
  id: string;
  /** What a tap does, with the values it will save: "Add expense: coffee, 350 RSD". */
  title: string;
  /** Where it goes: "Food, today". */
  detail: string;
  /**
   * Saves at once and offers Undo itself. The row is gone by the time it is saved, and with it any
   * `mutate` callback: wait for `mutateAsync` instead.
   */
  run: () => void;
};

export const noActions: readonly TypedAction[] = [];
