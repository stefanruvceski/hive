import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { Chips, Group } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { StepButton } from '@/components/ui/step-button';
import { TextButton } from '@/components/ui/text-button';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { goBack } from '@/utils/navigation';

import { PhotoFrame, ZOOM_STEP } from './components/photo-frame';
import { forgetPhoto, type PickedPhoto, pickPhoto } from '../../data/photo-files';
import { usePrinters, usePrinterStatus, usePrintPhoto } from '../../data/queries';
import { type Finish, finishes, type PaperId, paperIds } from '../../data/schema';
import { centered, clampView, type CropView, isTooSmall } from '../../domain/crop';
import { printerErrorText } from '../../domain/errors';
import { finishText } from '../../domain/job-text';
import { pageFor, papers, turned } from '../../domain/papers';

/** One cassette of postcards. */
const MAX_COPIES = 18;
/** The paper never takes more than this much of the screen, so the choices stay in reach. */
const PAPER_SHARE = 0.42;

const paperOptions = paperIds.map((id) => ({ value: id, label: papers[id].label }));
const finishOptions = finishes.map((id) => ({ value: id, label: finishText[id] }));
const wayOptions = [
  { value: 'upright', label: 'Upright' },
  { value: 'sideways', label: 'Sideways' },
] as const;

/** Pick a photo, fit it on the paper, print it. */
export function PrintsEdit() {
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Two quick taps would open two pickers.
  const guard = useSubmitGuard();

  useEffect(() => (photo ? () => forgetPhoto(photo) : undefined), [photo]);

  const pick = () =>
    guard((release) => {
      setError(null);
      pickPhoto()
        .then((picked) => {
          if (picked) setPhoto(picked);
        })
        .catch(() => setError('This photo could not be opened. Try another one.'))
        .finally(release);
    });

  if (!photo) {
    return (
      <ModuleScreen id="prints-edit" title="Print a photo" scrolls={false} error={error}>
        <EmptyState
          title="Which photo?"
          description="It stays on your phone and goes straight to the printer."
          action={
            <PrimaryButton label="Choose a photo" onPress={pick} testID="prints-edit-choose" />
          }
          testID="prints-edit-empty"
        />
      </ModuleScreen>
    );
  }
  // Another photo starts over.
  return <PhotoForm key={photo.uri} photo={photo} onPick={pick} error={error} onError={setError} />;
}

type FormProps = {
  photo: PickedPhoto;
  onPick: () => void;
  error: string | null;
  onError: (error: string | null) => void;
};

function PhotoForm({ photo, onPick, error, onError }: FormProps) {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const printer = usePrinters().data?.[0];
  const loaded = usePrinterStatus(printer?.id).data?.paper;
  const print = usePrintPhoto();
  const guard = useSubmitGuard();
  const [chosen, setChosen] = useState<PaperId | null>(null);
  const [finish, setFinish] = useState<Finish>('borderless');
  const [sideways, setSideways] = useState(photo.width > photo.height);
  const [copies, setCopies] = useState(1);
  const [asked, setAsked] = useState<CropView>(centered);

  // The paper in the printer, unless the user says otherwise.
  const paper = chosen ?? loaded ?? 'postcard';
  const upright = pageFor(paper, finish);
  const page = sideways ? turned(upright) : upright;
  // What was asked for, as far as this paper allows it.
  const view = clampView(asked, photo, page);

  const submit = () => {
    if (!printer) return onError('Choose your printer first, on the Prints screen.');
    guard((release) => {
      onError(null);
      print.mutate(
        { printer, photo, view, sideways, paper, finish, copies },
        {
          onSuccess: () => goBack(),
          onError: (problem) => {
            release();
            onError(printerErrorText(problem, paper));
          },
        },
      );
    });
  };

  const zoomBy = (by: number) =>
    setAsked(clampView({ ...view, zoom: view.zoom * by }, photo, page));

  return (
    <ModuleScreen
      id="prints-edit"
      title="Print a photo"
      scrolls={false}
      error={error}
      trailing={
        <PrimaryButton
          size="compact"
          label={print.isPending ? 'Sending…' : 'Print'}
          onPress={submit}
          disabled={print.isPending}
          testID="prints-edit-print"
        />
      }>
      {/* Outside the scrolling part, so dragging the photo never scrolls the screen. */}
      <PhotoFrame
        photo={photo}
        page={page}
        paper={paperOnScreen(paper, finish, sideways, {
          width: Math.min(window.width, MaxContentWidth) - 2 * Layout.screenMargin,
          height: window.height * PAPER_SHARE,
        })}
        view={view}
        onChange={setAsked}
      />
      <ScrollView
        contentContainerStyle={[styles.form, { paddingBottom: insets.bottom + Spacing.five }]}
        testID="prints-edit-content">
        <View style={styles.steps}>
          <StepButton
            label="Zoom out"
            glyph="−"
            onPress={() => zoomBy(1 / ZOOM_STEP)}
            testID="prints-edit-zoom-out"
          />
          <TextButton label="Another photo" onPress={onPick} testID="prints-edit-another" />
          <StepButton
            label="Zoom in"
            glyph="+"
            onPress={() => zoomBy(ZOOM_STEP)}
            testID="prints-edit-zoom-in"
          />
        </View>
        {isTooSmall(view, photo, page) ? (
          <ThemedText type="footnote" themeColor="danger" testID="prints-edit-small">
            This part of the photo is small and may look soft on paper.
          </ThemedText>
        ) : null}
        <SegmentedControl
          label="Photo on the paper"
          options={wayOptions}
          value={sideways ? 'sideways' : 'upright'}
          onChange={(way) => setSideways(way === 'sideways')}
          testID="prints-edit-way"
        />
        <SegmentedControl
          label="Edge"
          options={finishOptions}
          value={finish}
          onChange={setFinish}
          testID="prints-edit-finish"
        />
        <Group title="Paper">
          <Chips
            label="Paper"
            options={paperOptions}
            value={paper}
            onChange={setChosen}
            idPrefix="prints-edit-paper"
          />
          {loaded && loaded !== paper ? (
            <ThemedText type="footnote" themeColor="danger" testID="prints-edit-other-paper">
              {`The printer has ${papers[loaded].label} loaded.`}
            </ThemedText>
          ) : null}
          {papers[paper].tried ? null : (
            <ThemedText type="footnote" themeColor="textSecondary" testID="prints-edit-untried">
              Not tried on this paper yet: a little more or less may be cut off at the edges.
            </ThemedText>
          )}
        </Group>
        <Group title="Copies">
          <View style={styles.steps}>
            <StepButton
              label="Fewer copies"
              glyph="−"
              disabled={copies <= 1}
              onPress={() => setCopies(copies - 1)}
              testID="prints-edit-fewer"
            />
            <ThemedText type="headline" aria-live="polite" testID="prints-edit-copies">
              {copies}
            </ThemedText>
            <StepButton
              label="More copies"
              glyph="+"
              disabled={copies >= MAX_COPIES}
              onPress={() => setCopies(copies + 1)}
              testID="prints-edit-more"
            />
          </View>
        </Group>
      </ScrollView>
    </ModuleScreen>
  );
}

/** The largest paper of this shape that fits, with its border to scale. */
function paperOnScreen(
  id: PaperId,
  finish: Finish,
  sideways: boolean,
  room: { width: number; height: number },
) {
  const { size, border } = papers[id];
  const [width, height] = sideways ? [size.height, size.width] : [size.width, size.height];
  const [x, y] = sideways ? [border.y, border.x] : [border.x, border.y];
  const scale = Math.min(room.width / width, room.height / height);
  const edge = finish === 'border' ? scale : 0;
  return { width: width * scale, height: height * scale, borderX: x * edge, borderY: y * edge };
}

const styles = StyleSheet.create({
  form: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
    paddingTop: Spacing.three,
    gap: Spacing.three,
  },
  steps: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
