import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Field, Group, LinkRow } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';

import { ask } from '../../../components/ask';
import { PlanPreview } from '../../../components/plan-preview';
import type { Wish } from '../../../components/use-apply-plan';
import {
  type Preset,
  useDeletePreset,
  usePresets,
  useSavePreset,
} from '../../../data/settings-queries';
import type { DayOrder } from '../../../domain/day-order';
import { isEveryDay, type RawMeal, readPlan, writePlan } from '../../../domain/meal-plan';
import { mostInADay, portionsLabel } from '../../../domain/meals';

type Props = {
  /** The schedule without one-day changes: what "Save this schedule" keeps. */
  plan: readonly RawMeal[];
  productId: string;
  order: DayOrder | null;
  disabled: boolean;
  onApply: (wish: Pick<Wish, 'next' | 'note'>) => void;
};

/** Schedules kept under a name, such as "Diet" or "Away". */
export function PresetsGroup({ plan, productId, order, disabled, onApply }: Props) {
  const presets = usePresets().data ?? [];
  const save = useSavePreset();
  const remove = useDeletePreset();
  const [open, setOpen] = useState<Preset | 'new' | null>(null);
  const [name, setName] = useState('');
  const close = () => {
    setOpen(null);
    setName('');
  };
  const chosen = open === 'new' ? null : open;
  const meals = chosen ? readPlan(chosen.plan) : null;
  // Another feeder may mean other days by the same bits.
  const fits = meals && (chosen?.productId === productId || meals.every(isEveryDay));
  const taken = presets.some((preset) => preset.name === name.trim());

  const keep = async () => {
    if (taken && !(await ask('Replace it?', `There already is a preset called ${name.trim()}.`, 'Replace'))) return; // prettier-ignore
    save.mutate(
      { name, plan: writePlan(plan), productId },
      {
        onSuccess: close,
        onError: () =>
          showSnackbar({ message: 'The preset was not saved. Try again.', tone: 'error' }),
      },
    );
  };

  return (
    <Group title="Presets">
      {presets.map((preset) => (
        <LinkRow
          key={preset.id}
          title={preset.name}
          value={`${portionsLabel(mostInADay(readPlan(preset.plan) ?? []))} a day`}
          onPress={() => setOpen(preset)}
          testID={`feeder-preset-${preset.id}`}
        />
      ))}
      <LinkRow
        title="Save this schedule as a preset"
        onPress={() => setOpen('new')}
        testID="feeder-preset-new"
      />
      <BottomSheet visible={open !== null} onClose={close} id="feeder-preset">
        {open === 'new' ? (
          <>
            <ThemedText type="headline" role="heading">
              New preset
            </ThemedText>
            <Field
              label="Name"
              value={name}
              onChangeText={setName}
              placeholder="Normal, Diet, Away…"
              maxLength={40}
              autoFocus
              testID="feeder-preset-name"
            />
            <PlanPreview plan={plan} order={order} testID="feeder-preset-plan" />
            <PrimaryButton
              label="Save"
              disabled={name.trim() === '' || save.isPending}
              onPress={() => void keep()}
              testID="feeder-preset-save"
            />
          </>
        ) : null}
        {chosen && meals ? (
          <>
            <ThemedText type="headline" role="heading">
              {chosen.name}
            </ThemedText>
            <PlanPreview plan={meals} order={order} testID="feeder-preset-plan" />
            <ThemedText type="hint">
              {fits
                ? 'This replaces every meal in the schedule.'
                : 'This preset was made for another feeder, which may count the days differently.'}
            </ThemedText>
            <PrimaryButton
              label="Use this schedule"
              disabled={!fits || disabled}
              onPress={() => {
                close();
                onApply({ next: meals, note: `Preset ${chosen.name}` });
              }}
              testID="feeder-preset-apply"
            />
            <View style={styles.delete}>
              <TextButton
                label="Delete preset"
                destructive
                onPress={() =>
                  remove.mutate(chosen.id, {
                    onSuccess: close,
                    onError: () =>
                      showSnackbar({
                        message: 'Could not delete the preset. Try again.',
                        tone: 'error',
                      }),
                  })
                }
                testID="feeder-preset-delete"
              />
            </View>
          </>
        ) : null}
      </BottomSheet>
    </Group>
  );
}

const styles = StyleSheet.create({ delete: { paddingTop: Spacing.one } });
