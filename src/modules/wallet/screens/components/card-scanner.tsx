import type { BarcodeType } from 'expo-camera';
import { useState } from 'react';

import { CodeScanner } from '@/components/code-scanner';
import { tapHaptic } from '@/lib/haptics';

import { CARD_ASPECT } from './card-face';
import { usePhotoScan } from './use-photo-scan';
import { scannedCard } from '../../domain/barcodes';
import { type CardFormat, scannerTypes } from '../../domain/card-format';

type Props = {
  /** Only these codes are read; all card types by default, `['qr']` for a receipt. */
  barcodeTypes?: readonly BarcodeType[];
  onScanned: (data: string, format: CardFormat | null) => void;
  onClose: () => void;
  /** What closing leads to: typing the number of a card, or just out of the camera. */
  closeLabel?: string;
  /** What to point the camera at. */
  hint?: string;
};

/** The camera for a card or a receipt; a picture on the phone can be read instead. */
export function CardScanner({
  barcodeTypes = scannerTypes,
  onScanned,
  onClose,
  closeLabel = 'Type it in',
  hint = 'Point the camera at the barcode.',
}: Props) {
  const [problem, setProblem] = useState<string | null>(null);
  const report = (data: string, type: string) => {
    const card = scannedCard(type, data);
    onScanned(card?.number ?? data, card?.format ?? null);
  };
  const { pick, busy } = usePhotoScan({
    barcodeTypes,
    onScanned: ({ data, type }) => {
      tapHaptic();
      report(data, type);
    },
    onProblem: setProblem,
  });
  const pickPhoto = () => {
    setProblem(null);
    pick();
  };
  return (
    <CodeScanner
      id="wallet-scanner"
      barcodeTypes={barcodeTypes}
      onScanned={report}
      onClose={onClose}
      closeLabel={closeLabel}
      hint={hint}
      aspect={CARD_ASPECT}
      photo={{ pick: pickPhoto, busy, problem }}
    />
  );
}
