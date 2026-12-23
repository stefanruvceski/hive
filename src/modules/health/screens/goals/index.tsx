import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Chips } from '@/components/ui/form-fields';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';

import { Card } from '../../components/card';
import { HealthPage } from '../../components/health-page';
import { Stepper } from '../../components/stepper';
import { useSetPrefs } from '../../data/health-queries';
import { formatNumber, formatShort } from '../../domain/numbers';
import {
  type GoalKind,
  goalKinds,
  maxGoals,
  maxRings,
  type RingKind,
  ringKinds,
} from '../../domain/prefs';

type Measure = { title: string; unit: string; default: number; step: number };

/** What the daily rings and the weekly targets measure, and how much of it is enough. */
export function GoalsScreen() {
  const set = useSetPrefs();
  return (
    <HealthPage id="health-goals-edit" title="Rings and targets">
      {({ prefs }) => (
        <>
          <Picks<RingKind>
            title="Daily rings"
            about="Close them every day."
            kinds={ringKinds}
            value={prefs.rings}
            most={maxRings}
            onChange={(rings) => set.mutate({ rings })}
            id="ring"
          />
          <Picks<GoalKind>
            title="Weekly targets"
            about="From Monday to Sunday."
            kinds={goalKinds}
            value={prefs.goals}
            most={maxGoals}
            onChange={(goals) => set.mutate({ goals })}
            id="goal"
          />
        </>
      )}
    </HealthPage>
  );
}

function Picks<K extends string>({
  title,
  about,
  kinds,
  value,
  most,
  onChange,
  id,
}: {
  title: string;
  about: string;
  kinds: Record<K, Measure>;
  value: readonly { kind: K; amount: number }[];
  most: number;
  onChange: (value: { kind: K; amount: number }[]) => void;
  id: string;
}) {
  const free = (Object.keys(kinds) as K[]).filter(
    (kind) => !value.some((entry) => entry.kind === kind),
  );
  const amount = (kind: K, count: number) => {
    const { unit, step } = kinds[kind];
    if (step === 0) return kind === 'plan' ? 'Follows the plan' : `${count} ${unit}`;
    return `${step % 1 === 0 ? formatNumber(count) : formatShort(count)} ${unit}`;
  };
  const step = (kind: K, by: number) =>
    onChange(
      value.map((entry) =>
        entry.kind === kind
          ? { ...entry, amount: Math.max(kinds[kind].step, entry.amount + by * kinds[kind].step) }
          : entry,
      ),
    );
  return (
    <Card
      title={title}
      value={`${value.length} of ${most}`}
      about={about}
      testID={`health-${id}s-edit`}>
      {value.map(({ kind, amount: count }) => (
        <View key={kind} style={styles.pick}>
          {kinds[kind].step > 0 ? (
            <Stepper
              title={kinds[kind].title}
              value={amount(kind, count)}
              canLess={count > kinds[kind].step}
              onLess={() => step(kind, -1)}
              onMore={() => step(kind, 1)}
              testID={`health-${id}-${kind}`}
            />
          ) : (
            <View>
              <ThemedText type="segment">{kinds[kind].title}</ThemedText>
              <ThemedText type="hint">{amount(kind, count)}</ThemedText>
            </View>
          )}
          <TextButton
            label="Remove"
            align="start"
            onPress={() => onChange(value.filter((entry) => entry.kind !== kind))}
            testID={`health-${id}-${kind}-remove`}
          />
        </View>
      ))}
      {value.length < most ? (
        <>
          <ThemedText type="hint">Add one:</ThemedText>
          <Chips
            label={`Add to ${title}`}
            options={free.map((kind) => ({ value: kind, label: kinds[kind].title }))}
            value={null}
            onChange={(kind) => onChange([...value, { kind, amount: kinds[kind].default }])}
            idPrefix={`health-${id}-add`}
          />
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({ pick: { gap: Spacing.half } });
