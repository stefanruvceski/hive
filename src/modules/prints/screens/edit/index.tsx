import { useEffect, useRef, useState } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { countLabel } from '@/utils/plural';

import { SheetEditor } from './components/sheet-editor';
import { forgetPhotos, type PickedPhoto, pickPhotos } from '../../data/photo-files';
import { usePrinters, usePrinterStatus } from '../../data/queries';
import { MAX_PHOTOS } from '../../domain/templates';

/** Pick photos, put them on a sheet, print it. */
export function PrintsEdit() {
  const [first, setFirst] = useState<PickedPhoto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Two quick taps would open two pickers.
  const guard = useSubmitGuard();
  // Every copy made while this screen is open, also of photos taken off the sheet: undo brings them
  // back.
  const copies = useRef<PickedPhoto[]>([]);
  // Asked for early, so the sheet starts with the paper that is in the printer.
  const loaded = usePrinterStatus(usePrinters().data?.[0]?.id).data?.paper;

  useEffect(() => () => forgetPhotos(copies.current), []);

  /** Runs `use` with what was picked; says so when a photo had to be left out. */
  const pick = (room: number, use: (photos: PickedPhoto[]) => void) =>
    guard((release) => {
      setError(null);
      setBusy(true);
      pickPhotos(room)
        .then((picked) => {
          if (!picked) return;
          copies.current.push(...picked.photos);
          if (picked.leftOut > 0) setError(leftOutText(picked.leftOut, picked.photos.length));
          if (picked.photos.length > 0) use(picked.photos);
        })
        .catch(() => setError('The photos could not be opened. Try again.'))
        .finally(() => {
          setBusy(false);
          release();
        });
    });

  if (first) {
    return (
      <SheetEditor
        first={first}
        paper={loaded ?? 'postcard'}
        onPick={pick}
        error={error}
        onError={setError}
      />
    );
  }
  return (
    <ModuleScreen id="prints-edit" title="New print" scrolls={false} error={error}>
      <EmptyState
        title="Which photos?"
        description={`Pick one, or up to ${MAX_PHOTOS} for one sheet. They stay on your phone and go straight to the printer.`}
        action={
          <PrimaryButton
            label={busy ? 'Opening…' : 'Choose photos'}
            disabled={busy}
            onPress={() => pick(MAX_PHOTOS, setFirst)}
            testID="prints-edit-choose"
          />
        }
        testID="prints-edit-empty"
      />
    </ModuleScreen>
  );
}

const leftOutText = (leftOut: number, opened: number) =>
  opened === 0
    ? 'The photos could not be opened. Try others.'
    : `${countLabel(leftOut, 'photo')} left out: a sheet takes ${MAX_PHOTOS}, and some files cannot be opened.`;
