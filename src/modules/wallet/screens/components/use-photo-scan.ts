import type { BarcodeType } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { useSubmitGuard } from '@/hooks/use-submit-guard';

import { scanPhoto } from '../../data/photo-scan';
import type { PhotoCode } from '../../domain/photo-code';

type Options = {
  barcodeTypes: readonly BarcodeType[];
  onScanned: (code: PhotoCode) => void;
  /** Why the picture gave nothing, in words for the user. */
  onProblem: (text: string) => void;
};

/** iOS finds only QR codes in a picture; its camera reads every type. */
const noCodeText = () =>
  Platform.OS === 'ios'
    ? 'No QR code found in this picture. On iPhone, other barcodes can only be read with the camera.'
    : 'No barcode or QR code found in this photo. Try a sharper, closer one.';

/** Picks a picture and reports the code in it. What comes after the screen is gone is dropped. */
export function usePhotoScan({ barcodeTypes, onScanned, onProblem }: Options) {
  const [busy, setBusy] = useState(false);
  // Two quick taps would open two pickers.
  const guard = useSubmitGuard();
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const pick = () =>
    guard((release) => {
      setBusy(true);
      scanPhoto(barcodeTypes)
        .then((scan) => {
          if (!scan || !open.current) return;
          if (scan.code) onScanned(scan.code);
          else onProblem(noCodeText());
        })
        .catch(() => {
          if (open.current) onProblem('This picture could not be opened. Try another one.');
        })
        .finally(() => {
          setBusy(false);
          release();
        });
    });

  return { pick, busy };
}
