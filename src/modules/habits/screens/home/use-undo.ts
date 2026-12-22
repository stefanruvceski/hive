import { useState } from 'react';
import { Alert } from 'react-native';

/** The last change that can be taken back; `id` tells two changes with the same words apart. */
export type Undo = { id: number; message: string; run: () => void };
export type OfferUndo = (undo: Omit<Undo, 'id'>) => void;

export function useUndo() {
  const [undo, setUndo] = useState<Undo | null>(null);
  const offer: OfferUndo = (next) =>
    setUndo((current) => ({ ...next, id: (current?.id ?? 0) + 1 }));
  return { undo, offer, dismiss: () => setUndo(null) };
}

/** A failed write has already rolled back on screen: says so and offers it again. */
export function askRetry(
  again: () => void,
  title = "Couldn't save",
  body = 'Your change was not saved. Please try again.',
) {
  Alert.alert(title, body, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Try again', onPress: again },
  ]);
}
