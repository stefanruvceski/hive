import { showSnackbar } from '@/components/ui/snackbar';
import { useSubmitGuard } from '@/hooks/use-submit-guard';

type Accept<Before> = {
  /** Starts the mutation with these callbacks. `Before` is what Undo needs, if anything. */
  save: (callbacks: { onSuccess: (before: Before) => void; onError: () => void }) => void;
  undo: (before: Before) => void;
  /** Closes the screen, or takes the accepted answer off it. */
  onSaved: (before: Before) => void;
  /** Said once it is saved, next to Undo. */
  done: string;
  failed: string;
};

/**
 * Saves what the user agreed to in an answer from Claude: once, however often the button is tapped,
 * and always with a way back. Use it in the part of the screen that goes away once it is saved.
 */
export function useAcceptAnswer(): <Before>(accept: Accept<Before>) => void {
  const guard = useSubmitGuard();
  return ({ save, undo, onSaved, done, failed }) =>
    guard((release) =>
      save({
        onSuccess: (before) => {
          showSnackbar({ message: done, actionLabel: 'Undo', onAction: () => undo(before) });
          onSaved(before);
        },
        onError: () => {
          release();
          showSnackbar({ message: failed, tone: 'error' });
        },
      }),
    );
}
