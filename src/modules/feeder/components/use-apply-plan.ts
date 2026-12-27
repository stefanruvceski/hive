import { showSnackbar } from '@/components/ui/snackbar';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { serviceMessage } from '@/lib/service-error';

import { ask } from './ask';
import type { Feeder } from './use-feeder';
import { type PlanChange, type PlanResult, useChangePlan } from '../data/plan-queries';
import { type RawMeal, readPlan, writePlan } from '../domain/meal-plan';
import type { Override } from '../domain/overrides';
import { planWarnings } from '../domain/plan-checks';
import type { Settings } from '../domain/settings';

export type Wish = {
  /** The schedule it was made from, when that is not the one on the screen now (a form). */
  shown?: readonly RawMeal[];
  next: readonly RawMeal[];
  /** "Added 07:30" */
  note: string;
  starts?: readonly Override[];
  /** The one-day changes it ends. */
  ends?: readonly Override[];
  paused?: Settings['paused'];
};

/** `failed`: nothing was changed. `cancelled`: the user thought again. */
export type Applied = PlanResult['state'] | 'failed' | 'cancelled';

/** Sends the schedule as it was before a change, and with it what belonged to it. */
const undoOf = (change: PlanChange, wish: Wish, before: Settings['paused']): PlanChange => ({
  shown: writePlan(change.next),
  next: readPlan(change.shown) ?? [],
  note: `Undone: ${change.note}`,
  starts: wish.ends ?? [],
  ends: (wish.starts ?? []).map(({ id }) => id),
  ...(wish.paused === undefined ? {} : { paused: before }),
});

type Send = (input: PlanChange) => Promise<PlanResult>;

/** Sends it and tells how it ended. Not tied to a screen: the user may have left it meanwhile. */
async function sendAndTell(send: Send, input: PlanChange, undo?: PlanChange): Promise<Applied> {
  try {
    const { state } = await send(input);
    if (state === 'saved') {
      showSnackbar({
        message: 'Saved on the feeder.',
        ...(undo ? { actionLabel: 'Undo', onAction: () => void sendAndTell(send, undo) } : {}),
      });
      return state;
    }
    showSnackbar({
      message:
        state === 'unconfirmed'
          ? 'The feeder hasn’t confirmed the change.'
          : 'The schedule was changed elsewhere. Nothing was sent; here is the new one.',
      tone: 'error',
    });
    return state;
  } catch (error) {
    showSnackbar({ message: serviceMessage(error, 'Tuya'), tone: 'error' });
    return 'failed';
  }
}

/**
 * The way every screen changes the schedule: says what the user should know first, sends it, and
 * tells how it ended.
 */
export function useApplyPlan(feeder: Feeder | null) {
  const change = useChangePlan();
  const guard = useSubmitGuard();

  async function confirmed(shown: readonly RawMeal[], wish: Wish): Promise<boolean> {
    const warnings = planWarnings({
      before: shown,
      after: wish.next,
      now: new Date(),
      order: feeder?.order ?? null,
      dailyLimit: feeder?.settings.dailyLimit ?? null,
    });
    const others = warnings.filter(({ kind }) => kind !== 'no-food');
    if (others.length > 0) {
      const text = others.map((warning) => warning.text).join('\n\n');
      if (!(await ask('Before you save', text, 'Save anyway'))) return false;
    }
    // Pause has asked already.
    if (wish.paused) return true;
    // On its own, so it is never read past.
    const none = warnings.find(({ kind }) => kind === 'no-food');
    return !none || ask('No scheduled food?', none.text, 'Turn it off', true);
  }

  function apply(wish: Wish): Promise<Applied> {
    return new Promise((resolve) => {
      guard((release) => {
        const run = async (): Promise<Applied> => {
          const shown = wish.shown ?? feeder?.plan;
          if (!feeder || !shown) return 'failed';
          if (!(await confirmed(shown, wish))) return 'cancelled';
          const input: PlanChange = {
            shown: writePlan(shown),
            next: wish.next,
            note: wish.note,
            starts: wish.starts ?? [],
            ends: (wish.ends ?? []).map(({ id }) => id),
            ...(wish.paused === undefined ? {} : { paused: wish.paused }),
          };
          return sendAndTell(
            (plan) => change.mutateAsync(plan),
            input,
            undoOf(input, wish, feeder.settings.paused),
          );
        };
        run()
          .then(resolve, () => resolve('failed'))
          .finally(release);
      });
    });
  }

  return { apply, saving: change.isPending };
}
