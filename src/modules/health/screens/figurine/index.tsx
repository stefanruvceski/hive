import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Chips, Field } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QueryGate } from '@/components/ui/query-gate';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { showSnackbar } from '@/components/ui/snackbar';
import { Spacing } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { firstParam } from '@/utils/route-params';

import { Card } from '../../components/card';
import { HealthPage } from '../../components/health-page';
import { PaperPicture } from '../../components/paper-picture';
import { type FigurinePlan, useFigurine, useShareFigurine } from '../../data/figurine-queries';
import { useCustomExercises } from '../../data/health-queries';
import {
  baseLines,
  bestLifts,
  figurineName,
  type Lift,
  liftText,
  type Size,
  sizes,
} from '../../domain/figurine';
import type { HealthData } from '../../domain/health-data';
import { listExercises } from '../../domain/library-search';
import { formatNumber } from '../../domain/numbers';
import { MOST_LETTERS } from '../../figure/statue';

const moments = [
  { value: 'start', label: 'Start' },
  { value: 'end', label: 'End' },
] as const;
type Moment = (typeof moments)[number]['value'];

const views = [
  { value: 'front', label: 'Front', turn: -25 },
  { value: 'side', label: 'Side', turn: 65 },
  { value: 'back', label: 'Back', turn: 155 },
] as const;
type Look = (typeof views)[number]['value'];

/** The user's best lift as a small statue, for a 3D printer. */
export function FigurineScreen() {
  return (
    <HealthPage id="health-figurine" title="Figurine">
      {(data) => <Lifts data={data} />}
    </HealthPage>
  );
}

function Lifts({ data }: { data: HealthData }) {
  const asked = firstParam(useLocalSearchParams().id);
  const customs = useCustomExercises();
  const lifts = customs.data ? bestLifts(data, listExercises(customs.data)) : [];
  const [picked, setPicked] = useState<string | null>(asked ?? null);
  const lift = lifts.find(({ exerciseId }) => exerciseId === picked) ?? lifts[0];
  return (
    <QueryGate queries={[customs]} id="health-figurine-own">
      {lift ? (
        <>
          <ThemedText>
            Your best lift, standing on your shelf. Hive makes it, you print it.
          </ThemedText>
          <Maker
            key={lift.exerciseId}
            lift={lift}
            choice={
              <Chips
                options={lifts.map((other) => ({
                  value: other.exerciseId,
                  label: `${other.name}, ${liftText(other)}`,
                }))}
                value={lift.exerciseId}
                onChange={setPicked}
                idPrefix="health-figurine-lift"
                label="Lift"
              />
            }
          />
        </>
      ) : (
        <EmptyState
          title="No lift yet"
          description="Finish a strength workout, and its heaviest set can become a small statue."
          testID="health-figurine-none"
        />
      )}
    </QueryGate>
  );
}

function Maker({ lift, choice }: { lift: Lift; choice: React.ReactNode }) {
  const [moment, setMoment] = useState<Moment>('end');
  const [view, setView] = useState<Look>('front');
  const [size, setSize] = useState<Size>('120');
  const [typed, setTyped] = useState(baseLines(lift));
  // The drawing follows when a field is left: it takes a moment, too long for every letter.
  const [lines, setLines] = useState(typed);
  const plan: FigurinePlan = {
    figure: lift.figure,
    kg: lift.kg > 0 ? lift.kg : NO_WEIGHT,
    moment,
    tall: Number(size),
    lines,
  };
  const turn = views.find(({ value }) => value === view)?.turn ?? 0;
  const drawing = useFigurine(plan, turn);
  const share = useShareFigurine();
  const guard = useSubmitGuard();
  const save = () =>
    guard((release) =>
      share.mutate(
        { name: figurineName(lift), plan: { ...plan, lines: typed } },
        {
          onError: () =>
            showSnackbar({ message: 'Could not make the file. Try again.', tone: 'error' }),
          onSettled: release,
        },
      ),
    );
  return (
    <>
      {drawing.isError ? (
        <ErrorState
          error={drawing.error}
          onRetry={() => void drawing.refetch()}
          testID="health-figurine-error"
        />
      ) : (
        <PaperPicture
          uri={drawing.data?.uri}
          alt={`Figurine of ${figurineName(lift)}`}
          testID="health-figurine-preview"
        />
      )}
      <SegmentedControl
        label="Look from"
        options={views}
        value={view}
        onChange={setView}
        testID="health-figurine-view"
      />
      <Card title="Lift" testID="health-figurine-choice">
        {choice}
        <SegmentedControl
          label="Moment"
          options={moments}
          value={moment}
          onChange={setMoment}
          testID="health-figurine-moment"
        />
      </Card>
      <Card title="On the base" testID="health-figurine-base">
        <View style={styles.fields}>
          {LINES.map((label, i) => (
            <Field
              key={label}
              label={label}
              value={typed[i]}
              maxLength={MOST_LETTERS}
              autoCapitalize="characters"
              onChangeText={(text) => setTyped(i === 0 ? [text, typed[1]] : [typed[0], text])}
              onBlur={() => setLines(typed)}
              testID={`health-figurine-line-${i + 1}`}
            />
          ))}
        </View>
      </Card>
      <Card
        title="Height standing"
        value={drawing.data ? sizeText(drawing.data.size) : undefined}
        testID="health-figurine-size">
        <SegmentedControl
          label="Height"
          options={sizes}
          value={size}
          onChange={setSize}
          testID="health-figurine-height"
        />
        <ThemedText type="hint">
          Figure, shorts, weight, base and letters are separate parts, so each can have its own
          color. Turn on tree supports in the slicer.
        </ThemedText>
      </Card>
      <PrimaryButton
        label={share.isPending ? 'Making the file…' : 'Make the file'}
        disabled={share.isPending}
        onPress={save}
        testID="health-figurine-make"
      />
    </>
  );
}

const LINES = ['Large', 'Small'] as const;
/** Nothing is in the hand: the figure still needs some weight to stand by. */
const NO_WEIGHT = 16;

/** "6 × 6 × 14 cm", with the base. */
const sizeText = ({ wide, deep, high }: { wide: number; deep: number; high: number }) =>
  `${[wide, deep, high].map((side) => formatNumber(side / 10)).join(' × ')} cm`;

const styles = StyleSheet.create({ fields: { gap: Spacing.three } });
