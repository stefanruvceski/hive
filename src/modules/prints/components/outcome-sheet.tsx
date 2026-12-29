import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { FormError } from '@/components/ui/form-error';
import { Chips } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { useSubmitGuard } from '@/hooks/use-submit-guard';

import {
  type BeforeSettled,
  type PrintJob,
  useSettlePrint,
  useUnsettlePrint,
} from '../data/queries';
import {
  chosenReason,
  type FailReason,
  failReasons,
  type Outcome,
  reasonText,
} from '../domain/outcome';

type Props = {
  print: Pick<PrintJob, 'id' | 'status' | 'problem'>;
  open: boolean;
  onClose: () => void;
};

/** The user says how a print ended, and why it failed: only they see the paper. */
export function OutcomeSheet({ print, open, onClose }: Props) {
  // Here and not in the form, which is gone by the time Undo is pressed.
  const unsettle = useUnsettlePrint();
  const saved = (before: BeforeSettled | null, result: Result) => {
    onClose();
    if (!before) return;
    showSnackbar({
      message: `Marked as ${result}`,
      actionLabel: 'Undo',
      onAction: () =>
        unsettle.mutate(before, {
          onError: () =>
            showSnackbar({ message: 'That was not undone. Please try again.', tone: 'error' }),
        }),
    });
  };
  return (
    <BottomSheet visible={open} onClose={onClose} id="prints-outcome">
      {open ? <OutcomeForm print={print} onSaved={saved} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

const results = [
  { value: 'printed', label: 'Printed' },
  { value: 'failed', label: 'Failed' },
] as const;
type Result = (typeof results)[number]['value'];

const reasons = failReasons.map((value) => ({ value, label: reasonText[value] }));

const resultOf = ({ status }: Pick<PrintJob, 'status'>): Result | null => {
  if (status === 'completed') return 'printed';
  return status === 'failed' ? 'failed' : null;
};

/** Null while something is still to be chosen. */
function outcomeOf(result: Result | null, reason: FailReason | null): Outcome | null {
  if (result === 'printed') return { printed: true };
  return result === 'failed' && reason ? { printed: false, reason } : null;
}

type FormProps = Omit<Props, 'open'> & {
  onSaved: (before: BeforeSettled | null, result: Result) => void;
};

function OutcomeForm({ print, onSaved, onClose }: FormProps) {
  const settle = useSettlePrint();
  const guard = useSubmitGuard();
  const [result, setResult] = useState(resultOf(print));
  const [reason, setReason] = useState<FailReason | null>(chosenReason(print.problem));
  const outcome = outcomeOf(result, reason);

  const save = () => {
    if (!result || !outcome) return;
    guard((release) =>
      settle.mutate(
        { id: print.id, outcome },
        { onSuccess: (before) => onSaved(before, result), onError: release },
      ),
    );
  };

  return (
    <>
      <ThemedText type="headline" role="heading">
        How did it go?
      </ThemedText>
      <Chips
        label="How did it go?"
        options={results}
        value={result}
        onChange={setResult}
        idPrefix="prints-outcome"
      />
      {result === 'failed' ? (
        <>
          <ThemedText type="footnote" themeColor="textSecondary">
            What went wrong?
          </ThemedText>
          <Chips
            label="What went wrong?"
            options={reasons}
            value={reason}
            onChange={setReason}
            idPrefix="prints-reason"
            maxRows={reasons.length}
          />
        </>
      ) : null}
      {settle.isError ? (
        <FormError message="That was not saved. Please try again." testID="prints-outcome-error" />
      ) : null}
      <PrimaryButton
        label="Save"
        onPress={save}
        disabled={!outcome || settle.isPending}
        testID="prints-outcome-save"
      />
      <TextButton label="Cancel" onPress={onClose} testID="prints-outcome-cancel" />
    </>
  );
}
