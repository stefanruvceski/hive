import { router } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { goBack } from '@/utils/navigation';
import { countLabel } from '@/utils/plural';

import { type PhotoSource, SheetEditor } from './components/sheet-editor';
import {
  forgetPhotos,
  openSharedPhotos,
  type Picked,
  type PickedPhoto,
  pickPhotoFiles,
  pickPhotos,
} from '../../data/photo-files';
import { usePrinters, usePrinterStatus } from '../../data/queries';
import { MAX_PHOTOS } from '../../domain/templates';

/** How long shared photos wait for the printer to say which paper is in it. */
const PAPER_WAIT_MS = 2000;

type Props = {
  /** Photos shared from another app, by the id in the route: they open by themselves. */
  share?: string;
};

/** Pick photos, or get them from another app; put them on a sheet, print it. */
export function PrintsEdit({ share }: Props) {
  const [first, setFirst] = useState<PickedPhoto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(share !== undefined);
  // Two quick taps would open two pickers.
  const guard = useSubmitGuard();
  // Every copy made while this screen is open, also of photos taken off the sheet: undo brings them
  // back.
  const copies = useRef<PickedPhoto[]>([]);
  const closed = useRef(false);
  // Asked for early, so the sheet starts with the paper that is in the printer. Shared photos are
  // there at once, so they wait for the answer, but not for a printer that is off.
  const printers = usePrinters();
  const status = usePrinterStatus(printers.data?.[0]?.id);
  const [waits, setWaits] = useState(share !== undefined);
  if (waits && first && !printers.isLoading && !status.isLoading) setWaits(false);

  useEffect(() => () => forgetPhotos(copies.current), []);
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);

  /** Runs `use` with what was opened; says so when a photo had to be left out. */
  const take = (opening: Promise<Picked | null>, use: (photos: PickedPhoto[]) => void) =>
    opening
      .then((picked) => {
        if (!picked) return;
        if (closed.current) return forgetPhotos(picked.photos);
        copies.current.push(...picked.photos);
        if (picked.leftOut > 0) setError(leftOutText(picked.leftOut, picked.photos.length));
        if (picked.photos.length > 0) use(picked.photos);
      })
      .catch(() => setError('The photos could not be opened. Try again.'))
      .finally(() => setBusy(false));

  const pick = (from: PhotoSource, room: number, use: (photos: PickedPhoto[]) => void) =>
    guard((release) => {
      setError(null);
      setBusy(true);
      void take(from === 'files' ? pickPhotoFiles(room) : pickPhotos(room), use).finally(release);
    });

  const openShared = useEffectEvent((id: string) =>
    take(openSharedPhotos(id, MAX_PHOTOS), setFirst),
  );
  useEffect(() => {
    if (share === undefined) return;
    void openShared(share);
    const timer = setTimeout(() => setWaits(false), PAPER_WAIT_MS);
    return () => clearTimeout(timer);
  }, [share]);

  if (first && !waits) {
    return (
      <SheetEditor
        first={first}
        paper={status.data?.paper ?? 'postcard'}
        onPick={pick}
        // Back from shared photos leads out of Prints, where nobody would see how the print goes.
        onPrinted={share === undefined ? goBack : () => router.replace('/prints')}
        error={error}
        onError={setError}
      />
    );
  }
  return (
    <ModuleScreen id="prints-edit" title="New print" scrolls={false} error={error}>
      {share !== undefined && (busy || first) ? (
        <LoadingState testID="prints-edit-opening" />
      ) : (
        <EmptyState
          title="Which photos?"
          description={`Pick one, or up to ${MAX_PHOTOS} for one sheet. They stay on your phone and go straight to the printer.`}
          action={
            <>
              <PrimaryButton
                label={busy ? 'Opening…' : 'Choose photos'}
                disabled={busy}
                onPress={() => pick('library', MAX_PHOTOS, setFirst)}
                testID="prints-edit-choose"
              />
              <TextButton
                label="Choose from Files"
                disabled={busy}
                onPress={() => pick('files', MAX_PHOTOS, setFirst)}
                testID="prints-edit-choose-files"
              />
            </>
          }
          testID="prints-edit-empty"
        />
      )}
    </ModuleScreen>
  );
}

const leftOutText = (leftOut: number, opened: number) =>
  opened === 0
    ? 'The photos could not be opened. Try others.'
    : `${countLabel(leftOut, 'photo')} left out: a sheet takes ${MAX_PHOTOS}, and some files cannot be opened.`;
