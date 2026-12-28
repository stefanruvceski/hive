import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { TextButton } from '@/components/ui/text-button';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useSubmitGuard } from '@/hooks/use-submit-guard';

import { AdjustTab } from './adjust-tab';
import type { CaptionDrawing } from './caption-art';
import { FiltersTab } from './filters-tab';
import { LayoutTab } from './layout-tab';
import { PaperTab } from './paper-tab';
import { PaperView } from './paper-view';
import { PhotoStrip } from './photo-strip';
import { SheetView } from './sheet-view';
import { TextTab } from './text-tab';
import type { PickedPhoto } from '../../../data/photo-files';
import { usePrinters, usePrinterStatus, usePrintPhoto } from '../../../data/queries';
import type { PaperId } from '../../../data/schema';
import { saveCaption, type SheetFiles, shareSheet, suggestLook } from '../../../data/sheet-files';
import { layoutOf, sharpnessIn } from '../../../domain/arrange';
import { printerErrorText } from '../../../domain/errors';
import {
  addPhotos,
  changePhoto,
  newPhoto,
  newSheet,
  removePhoto,
  replacePhoto,
  swapPhotos,
  toFront,
} from '../../../domain/sheet';
import { MAX_PHOTOS } from '../../../domain/templates';
import { useSheet } from '../use-sheet';

const tabs = [
  { value: 'layout', label: 'Layout' },
  { value: 'adjust', label: 'Adjust' },
  { value: 'filters', label: 'Filters' },
  { value: 'text', label: 'Text' },
  { value: 'paper', label: 'Paper' },
] as const;
type Tab = (typeof tabs)[number]['value'];

/** The sheet never takes more than this much of the screen, so the tools stay in reach. */
const SHEET_SHARE = 0.4;

/** The phone's photo picker, or Files for what is not in it. */
export type PhotoSource = 'library' | 'files';

type Props = {
  first: PickedPhoto[];
  paper: PaperId;
  onPick: (from: PhotoSource, room: number, use: (photos: PickedPhoto[]) => void) => void;
  /** Leaves the screen once the print is on its way. */
  onPrinted: () => void;
  error: string | null;
  onError: (error: string | null) => void;
};

/** Everything that can be done to a sheet, and the button that prints it. */
export function SheetEditor({ first, paper, onPick, onPrinted, error, onError }: Props) {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const printer = usePrinters().data?.[0];
  const loaded = usePrinterStatus(printer?.id).data?.paper ?? null;
  const print = usePrintPhoto();
  const guard = useSubmitGuard();
  const { sheet, change, undo, redo } = useSheet(
    newSheet(
      first.map((photo) => newPhoto(photo.id, photo)),
      paper,
    ),
  );
  const leave = useConfirmDiscard(sheet);
  const [photos, setPhotos] = useState(first);
  const [picked, setPicked] = useState<string | null>(null);
  const [swapping, setSwapping] = useState(false);
  const [tab, setTab] = useState<Tab>(first.length > 1 ? 'layout' : 'adjust');
  const [copies, setCopies] = useState(1);
  const [plain, setPlain] = useState(false);
  const [busy, setBusy] = useState<'auto' | 'share' | null>(null);
  const [failed, setFailed] = useState(false);
  const caption = useRef<CaptionDrawing>(null);

  // One photo is always the chosen one: after Undo or Remove the first takes over.
  const chosen = sheet.photos.find(({ id }) => id === picked) ?? sheet.photos[0];
  if (!chosen) return null;
  const selected = chosen.id;
  const several = sheet.photos.length > 1;
  const layout = layoutOf(sheet);
  const slot = layout.slots.find(({ photo }) => photo === selected);
  const small = slot !== undefined && sharpnessIn(chosen, slot) < 0.5;

  const select = (id: string) => {
    if (swapping && id !== selected) change((s) => swapPhotos(s, selected, id));
    setSwapping(false);
    setPicked(id);
  };

  const add = (from: PhotoSource) =>
    onPick(from, MAX_PHOTOS - sheet.photos.length, (added) => {
      setPhotos((known) => [...known, ...added]);
      change((s) =>
        addPhotos(
          s,
          added.map((photo) => newPhoto(photo.id, photo)),
        ),
      );
    });
  const replace = () =>
    onPick('library', 1, ([next]) => {
      if (!next) return;
      setPhotos((known) => [...known, next]);
      change((s) => replacePhoto(s, selected, next));
      setPicked(next.id);
    });

  const auto = () => {
    const source = photos.find(({ id }) => id === selected);
    if (!source) return;
    setBusy('auto');
    suggestLook(source)
      .then((look) =>
        change((s) => changePhoto(s, selected, (p) => ({ ...p, look: { ...p.look, ...look } }))),
      )
      .catch(() => onError('Auto did not work on this photo.'))
      .finally(() => setBusy(null));
  };

  /** The caption is drawn by the phone's text engine, so it is saved from the screen. */
  const files = async (): Promise<SheetFiles> => {
    if (!sheet.caption) return { photos, caption: null };
    if (!caption.current) throw new Error('The caption is not on screen');
    return { photos, caption: await saveCaption(caption.current, sheet) };
  };

  const share = () =>
    guard((release) => {
      onError(null);
      setBusy('share');
      files()
        .then((ready) => shareSheet(sheet, ready))
        .catch(() => onError('The sheet could not be shared. Try again.'))
        .finally(() => {
          setBusy(null);
          release();
        });
    });

  const submit = () => {
    if (!printer) return onError('Choose your printer first, on the Prints screen.');
    guard((release) => {
      onError(null);
      const stop = (problem: unknown) => {
        release();
        onError(printerErrorText(problem, sheet.paper));
      };
      files().then(
        (ready) =>
          print.mutate(
            { printer, sheet, files: ready, copies },
            { onSuccess: () => leave(onPrinted), onError: stop },
          ),
        stop,
      );
    });
  };

  const room = {
    width: Math.min(window.width, MaxContentWidth) - 2 * Layout.screenMargin,
    height: window.height * SHEET_SHARE,
  };

  return (
    <ModuleScreen
      id="prints-edit"
      title="New print"
      scrolls={false}
      error={failed ? 'This phone cannot draw the sheet, so it cannot print it either.' : error}
      trailing={
        <PrimaryButton
          size="compact"
          label={print.isPending ? 'Sending…' : 'Print'}
          onPress={submit}
          disabled={print.isPending || failed}
          testID="prints-edit-print"
        />
      }>
      {/* Outside the scrolling part, so moving a photo never scrolls the screen. */}
      <PaperView sheet={sheet} room={room}>
        {(size) => (
          <SheetView
            {...size}
            sheet={sheet}
            photos={photos}
            selected={selected}
            onSelect={select}
            onChangePhoto={(photo) => change((s) => changePhoto(s, photo.id, () => photo))}
            plain={plain}
            onFailed={() => setFailed(true)}
            captionRef={caption}
          />
        )}
      </PaperView>
      <View style={[styles.width, styles.bar]}>
        <TextButton
          label="Undo"
          onPress={() => undo?.()}
          disabled={!undo}
          testID="prints-edit-undo"
        />
        <TextButton
          label="Redo"
          onPress={() => redo?.()}
          disabled={!redo}
          testID="prints-edit-redo"
        />
        <Pressable
          role="button"
          aria-label="Hold to see the original"
          onPressIn={() => setPlain(true)}
          onPressOut={() => setPlain(false)}
          style={styles.hold}
          testID="prints-edit-original">
          <ThemedText type="action" themeColor="accentText">
            Original
          </ThemedText>
        </Pressable>
        <TextButton
          label="Share"
          onPress={share}
          disabled={busy !== null || failed}
          testID="prints-edit-share"
        />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.width,
          styles.tools,
          { paddingBottom: insets.bottom + Spacing.five },
        ]}
        testID="prints-edit-content">
        <PhotoStrip
          sheet={sheet}
          photos={photos}
          selected={selected}
          swapping={swapping}
          onSelect={select}
          onAdd={() => add('library')}
          onAddFiles={() => add('files')}
          onReplace={replace}
          onSwap={() => setSwapping(!swapping)}
          onFront={() => change((s) => toFront(s, selected))}
          onRemove={() => change((s) => removePhoto(s, selected))}
        />
        {small ? (
          <ThemedText type="footnote" themeColor="danger" testID="prints-edit-small">
            This photo is small for its place and may look soft on paper.
          </ThemedText>
        ) : null}
        <SegmentedControl
          label="Tools"
          options={tabs}
          value={tab}
          onChange={setTab}
          testID="prints-edit-tab"
        />
        {tab === 'layout' ? (
          <LayoutTab sheet={sheet} selected={selected} onChange={change} />
        ) : null}
        {tab === 'adjust' ? (
          <AdjustTab
            photo={chosen}
            several={several}
            onChange={change}
            onAuto={auto}
            autoBusy={busy !== null}
          />
        ) : null}
        {tab === 'filters' ? (
          <FiltersTab photo={chosen} several={several} onChange={change} />
        ) : null}
        {tab === 'text' ? <TextTab caption={sheet.caption} onChange={change} /> : null}
        {tab === 'paper' ? (
          <PaperTab
            sheet={sheet}
            loaded={loaded}
            copies={copies}
            onCopies={setCopies}
            onChange={change}
          />
        ) : null}
      </ScrollView>
    </ModuleScreen>
  );
}

const styles = StyleSheet.create({
  width: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
  },
  bar: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  hold: { minHeight: Layout.minTouchAndroid, justifyContent: 'center' },
  tools: { gap: Spacing.three },
});
