import { ErrorState } from '@/components/ui/error-state';
import { FormError } from '@/components/ui/form-error';
import { LoadingState } from '@/components/ui/loading-state';
import { type SegmentedOption, SegmentedControl } from '@/components/ui/segmented-control';
import { useAppSettings, useSetAppSetting } from '@/hooks/use-app-settings';
import { type Appearance, type DateFormat, formatDateExample } from '@/utils/app-settings';
import { joinNumber, type NumberFormat } from '@/utils/number-format';

import { AppLockGroup } from './app-lock-group';
import { LogoGroup } from './logo-group';
import { SettingsGroup } from './settings-group';
import { SettingsRow } from './settings-row';

const appearanceOptions: SegmentedOption<Appearance>[] = [
  { value: 'system', label: 'System' },
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
];

const dateFormatOptions: SegmentedOption<DateFormat>[] = [
  { value: 'eu', label: 'Europe' },
  { value: 'iso', label: 'ISO' },
  { value: 'us', label: 'US' },
];

const numberExample = (format: NumberFormat) => joinNumber('1234', '56', format);
const numberFormatOptions: SegmentedOption<NumberFormat>[] = [
  { value: 'sr', label: numberExample('sr') },
  { value: 'en', label: numberExample('en') },
];

/** What the user sets once: Home, the look, how dates and numbers are written, the app lock. */
// Four states, data first (07 §1). Settings are local, so "error" means the database failed.
export function Preferences() {
  const { data, error, isPending, isError, refetch } = useAppSettings();
  const save = useSetAppSetting();

  if (isPending) return <LoadingState testID="settings-loading" />;
  if (isError) {
    return <ErrorState error={error} onRetry={() => void refetch()} testID="settings-error" />;
  }

  return (
    <>
      <SettingsGroup
        title="Home"
        footnote="Today shows a short summary from each app at the top of Home."
        testID="settings-home">
        <SettingsRow
          label="Show Today"
          icon={{ ios: 'rectangle.grid.1x2', android: 'widgets', web: 'widgets' }}
          toggle={{
            value: data.showToday,
            onChange: (value) => save.mutate({ key: 'showToday', value }),
          }}
          testID="settings-show-today"
        />
      </SettingsGroup>

      <SettingsGroup
        title="Appearance"
        footnote="System follows your phone's light or dark setting."
        padded
        testID="settings-appearance-group">
        <SegmentedControl
          label="Appearance"
          options={appearanceOptions}
          value={data.appearance}
          onChange={(value) => save.mutate({ key: 'appearance', value })}
          testID="settings-appearance"
        />
      </SettingsGroup>

      <LogoGroup logo={data.logo} onChange={(value) => save.mutate({ key: 'logo', value })} />

      <SettingsGroup
        title="Date Format"
        footnote={`Dates look like ${formatDateExample(data.dateFormat, new Date())} in every app in Hive.`}
        padded
        testID="settings-date-format-group">
        <SegmentedControl
          label="Date format"
          options={dateFormatOptions}
          value={data.dateFormat}
          onChange={(value) => save.mutate({ key: 'dateFormat', value })}
          testID="settings-date-format"
        />
      </SettingsGroup>

      <SettingsGroup
        title="Number Format"
        footnote="How every app in Hive writes amounts. You can type them either way."
        padded
        testID="settings-number-format-group">
        <SegmentedControl
          label="Number format"
          options={numberFormatOptions}
          value={data.numberFormat}
          onChange={(value) => save.mutate({ key: 'numberFormat', value })}
          testID="settings-number-format"
        />
      </SettingsGroup>

      <AppLockGroup
        lockedApps={data.lockedApps}
        onChange={(value) => save.mutate({ key: 'lockedApps', value })}
      />

      {save.isError && (
        <FormError
          type="footnote"
          message="Couldn't save that change. Try again."
          testID="settings-save-error"
        />
      )}
    </>
  );
}
