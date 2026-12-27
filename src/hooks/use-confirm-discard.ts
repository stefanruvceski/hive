import { usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

/**
 * Asks before a form with unsaved changes is left by Back, a swipe or the hardware back button.
 * `fields` is what the form edits; it counts as changed once it differs from its first value.
 * `unsaved` says that it starts with something to lose, before anything is changed.
 * Returns `leave`: run the navigation of a save or a delete through it, so that one is not asked.
 */
export function useConfirmDiscard(fields: unknown, unsaved = false) {
  const [initial] = useState(() => JSON.stringify(fields));
  const [leaving, setLeaving] = useState(false);
  const dirty = unsaved || JSON.stringify(fields) !== initial;

  // The blocked navigation must be let go first, with `repeat` or `stopAsking`: dispatching it
  // again while the form is still protected only blocks it again, for ever.
  const stopAsking = usePreventRemove(dirty && !leaving, ({ repeat }) => {
    Alert.alert('Discard changes?', 'What you changed here is not saved.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
    ]);
  });

  return (navigate: () => void) => {
    setLeaving(true);
    stopAsking();
    navigate();
  };
}
