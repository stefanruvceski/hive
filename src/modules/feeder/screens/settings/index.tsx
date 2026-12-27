import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Field, Group } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useFormatDate } from '@/hooks/use-format-date';
import { toIsoDate } from '@/utils/format-date';
import { goBack } from '@/utils/navigation';

import { BackgroundGroup } from './components/background-group';
import { ResetGroup } from './components/reset-group';
import { ask } from '../../components/ask';
import { FeederScreen, type FeederView } from '../../components/feeder-screen';
import { InfoRow } from '../../components/info-row';
import { useSignOutOfTuya } from '../../data/account-queries';
import { requestNoticePermission } from '../../data/reminder-notifications';
import { useSetFeederSettings } from '../../data/settings-queries';
import { dayOrderOf, daysLabel } from '../../domain/day-order';
import { byHandSince } from '../../domain/history';
import { readTime } from '../../domain/home-summary';
import { isOn, mealHex } from '../../domain/meal-plan';
import { portionsLabel, timeOf } from '../../domain/meals';
import { emptyOn } from '../../domain/reminders';
import { sizeNames, typedPortions } from '../../domain/settings';

/** The user's own numbers, what the feeder says about itself, and signing out. */
export function FeederSettings() {
  return (
    <FeederScreen id="feeder-settings" title="Feeder settings" banners={false}>
      {(view) => (
        <>
          <Numbers view={view} />
          <BackgroundGroup view={view} />
          <Details view={view} />
          <SignOut view={view} />
          <ResetGroup status={view.feeder.status} />
        </>
      )}
    </FeederScreen>
  );
}

const sizeLabels = { snack: 'Snack', normal: 'Normal', large: 'Large' } as const;
const shown = (value: number | null) => (value === null ? '' : String(value));

function Numbers({ view }: { view: FeederView }) {
  const { feeder, log, now } = view;
  const { settings, status } = feeder;
  const formatDate = useFormatDate();
  const save = useSetFeederSettings();
  const [fields, setFields] = useState({
    petName: settings.petName,
    snack: shown(settings.sizes.snack),
    normal: shown(settings.sizes.normal),
    large: shown(settings.sizes.large),
    dailyLimit: shown(settings.dailyLimit),
    refill: shown(settings.refill?.portions ?? null),
  });
  const [filledOn, setFilledOn] = useState(settings.refill?.filledOn ?? toIsoDate(now));
  const leave = useConfirmDiscard({ fields, filledOn });
  const set = (key: keyof typeof fields) => (value: string) =>
    setFields((old) => ({ ...old, [key]: value }));

  const sizes = {
    snack: typedPortions(fields.snack, status.maxPortions),
    normal: typedPortions(fields.normal, status.maxPortions),
    large: typedPortions(fields.large, status.maxPortions),
  };
  const dailyLimit = typedPortions(fields.dailyLimit);
  const refill = typedPortions(fields.refill);
  const valid = [...Object.values(sizes), dailyLimit, refill].every((value) => value !== false);
  const empty = emptyOn(
    refill ? { portions: refill, filledOn } : null,
    status.plan,
    byHandSince(log, filledOn),
  );

  const keep = () => {
    if (!valid) return;
    save.mutate(
      {
        petName: fields.petName.trim(),
        sizes: {
          snack: sizes.snack || null,
          normal: sizes.normal || null,
          large: sizes.large || null,
        },
        dailyLimit: dailyLimit || null,
        refill: refill ? { portions: refill, filledOn } : null,
      },
      {
        onSuccess: () => {
          // The reminder needs it; without it the date is still in these settings.
          if (refill) void requestNoticePermission().catch(() => false);
          leave(() => goBack());
        },
        onError: () =>
          showSnackbar({ message: 'The settings were not saved. Try again.', tone: 'error' }),
      },
    );
  };
  const amount = (key: 'snack' | 'normal' | 'large' | 'dailyLimit' | 'refill') => ({
    value: fields[key],
    onChangeText: set(key),
    keyboardType: 'number-pad' as const,
    maxLength: 3,
    placeholder: 'Not set',
  });

  return (
    <>
      <Group title="Your cat">
        <Field
          label="Name"
          value={fields.petName}
          onChangeText={set('petName')}
          maxLength={40}
          testID="feeder-pet-name"
        />
      </Group>
      <Group title="Quick amounts, in portions">
        <ThemedText type="hint">
          Buttons in the feed sheet. Hive doesn’t suggest amounts: ask your vet if you are not sure.
        </ThemedText>
        {sizeNames.map((name) => (
          <Field
            key={name}
            label={sizeLabels[name]}
            {...amount(name)}
            {...(sizes[name] === false
              ? { error: `Between 1 and ${status.maxPortions}, or empty` }
              : {})}
            testID={`feeder-set-${name}`}
          />
        ))}
        <Field
          label="Daily limit: Hive asks before going over it"
          {...amount('dailyLimit')}
          {...(dailyLimit === false ? { error: 'A whole number, or empty' } : {})}
          testID="feeder-daily-limit"
        />
      </Group>
      <Group title="Refill reminder">
        <ThemedText type="hint">
          The feeder can’t tell how much food it holds. Give your own estimate and Hive reminds you
          the day before it would run out.
        </ThemedText>
        <Field
          label="Portions in a full feeder"
          {...amount('refill')}
          {...(refill === false ? { error: 'A whole number, or empty' } : {})}
          testID="feeder-refill"
        />
        {refill ? (
          <>
            <InfoRow label="Filled on" value={formatDate(filledOn)} testID="feeder-filled-on" />
            <InfoRow
              label="Empty around, by your estimate"
              value={empty ? formatDate(empty) : 'Unknown'}
              testID="feeder-empty-on"
            />
            <TextButton
              label="I filled it today"
              align="start"
              onPress={() => setFilledOn(toIsoDate(now))}
              testID="feeder-filled-today"
            />
          </>
        ) : null}
      </Group>
      <PrimaryButton
        label="Save"
        onPress={keep}
        disabled={!valid || save.isPending}
        testID="feeder-settings-save"
      />
    </>
  );
}

/** Everything the feeder says, with the schedule as it came: how its day order is found out. */
function Details({ view }: { view: FeederView }) {
  const { status, plan, order } = view.feeder;
  const known = dayOrderOf(status.productId) !== null;
  return (
    <Group title="About the feeder">
      <InfoRow label="Name" value={status.name} testID="feeder-detail-name" />
      <InfoRow
        label="Product"
        value={status.productId || 'Unknown'}
        testID="feeder-detail-product"
      />
      <InfoRow
        label="Most at a time"
        value={portionsLabel(status.maxPortions)}
        testID="feeder-detail-max"
      />
      <InfoRow
        label="Last read"
        value={readTime(status.readAt, view.now)}
        testID="feeder-detail-read"
      />
      <InfoRow
        label="Weekdays"
        value={known ? 'Known' : 'Not known for this product'}
        testID="feeder-detail-days"
      />
      {(plan ?? []).map((meal, index) => (
        <InfoRow
          key={`${mealHex(meal)}-${index}`}
          label={[timeOf(meal), daysLabel(meal, order), ...(isOn(meal) ? [] : ['off'])].join(', ')}
          value={mealHex(meal).replace(/(..)(?=.)/g, '$1 ')}
          testID={`feeder-raw-${index}`}
        />
      ))}
      <ThemedText type="footnote">
        The five numbers of each meal are days, hour, minute, portions and on or off, as the feeder
        sends them.
      </ThemedText>
    </Group>
  );
}

function SignOut({ view }: { view: FeederView }) {
  const signOut = useSignOutOfTuya();
  const waiting = view.feeder.overrides.length > 0;
  return (
    <Group title="Tuya">
      <TextButton
        label="Sign out"
        align="start"
        destructive
        disabled={signOut.isPending}
        onPress={() => {
          const text = waiting
            ? 'A meal still has a change for one day. After signing out Hive can’t put it back: do that in the schedule first, or change the meal in the Tuya app.'
            : 'The feeder keeps its schedule. Your history, presets and settings stay in Hive.';
          void ask('Sign out of Tuya?', text, 'Sign out', true).then((yes) => {
            if (!yes) return;
            signOut.mutate(undefined, {
              onError: () =>
                showSnackbar({ message: 'Could not sign out. Try again.', tone: 'error' }),
            });
          });
        }}
        testID="feeder-sign-out"
      />
    </Group>
  );
}
