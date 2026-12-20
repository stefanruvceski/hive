import { useNavigation, usePreventRemove } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert } from 'react-native';

/**
 * Asks before a form with unsaved changes is left by Back, a swipe or the hardware back button.
 * `fields` is what the form edits; it counts as changed once it differs from its first value.
 * Returns `leave`: run the navigation of a save or a delete through it, so that one is not asked.
 */
export function useConfirmDiscard(fields: unknown) {
  const navigation = useNavigation();
  const [initial] = useState(() => JSON.stringify(fields));
  const leaving = useRef(false);
  const dirty = JSON.stringify(fields) !== initial;

  usePreventRemove(dirty, ({ data }) => {
    if (leaving.current) {
      navigation.dispatch(data.action);
      return;
    }
    Alert.alert('Discard changes?', 'What you changed here is not saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  return (navigate: () => void) => {
    leaving.current = true;
    navigate();
  };
}
