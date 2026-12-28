import {
  applySettingChange,
  colorSchemeOverride,
  defaultAppSettings,
  formatDateExample,
  parseAppSettings,
  toSettingRow,
} from './app-settings';

describe('parseAppSettings', () => {
  it('returns the defaults when nothing is stored', () => {
    expect(parseAppSettings([])).toEqual(defaultAppSettings);
  });

  it('reads stored values', () => {
    const rows = [
      toSettingRow({ key: 'appearance', value: 'dark' }),
      toSettingRow({ key: 'logo', value: 'beehive' }),
      toSettingRow({ key: 'showToday', value: false }),
      toSettingRow({ key: 'dateFormat', value: 'iso' }),
      toSettingRow({ key: 'backupFolder', value: 'file:///b/' }),
      toSettingRow({ key: 'lastBackup', value: '2026-11-05T10:00:00.000Z' }),
      toSettingRow({ key: 'numberFormat', value: 'en' }),
      toSettingRow({ key: 'lockedApps', value: ['money'] }),
      toSettingRow({ key: 'welcomeDone', value: true }),
    ];
    expect(parseAppSettings(rows)).toEqual({
      appearance: 'dark',
      logo: 'beehive',
      showToday: false,
      dateFormat: 'iso',
      numberFormat: 'en',
      backupFolder: 'file:///b/',
      lastBackup: '2026-11-05T10:00:00.000Z',
      lockedApps: ['money'],
      welcomeDone: true,
    });
  });

  it('ignores unknown keys and keeps the default for malformed or invalid values', () => {
    const rows = [
      { key: 'appearance', value: '"sepia"' },
      { key: 'logo', value: '"a logo of a later Hive"' },
      { key: 'showToday', value: 'not json' },
      { key: 'dateFormat', value: '42' },
      { key: 'numberFormat', value: '"de"' },
      { key: 'lockedApps', value: '["money", 3]' },
      { key: 'welcomeDone', value: '"yes"' },
      { key: 'somethingElse', value: '"x"' },
      { key: 'toString', value: '"x"' },
    ];
    expect(parseAppSettings(rows)).toEqual(defaultAppSettings);
  });
});

describe('applySettingChange', () => {
  it('changes only the given setting', () => {
    expect(applySettingChange(defaultAppSettings, { key: 'appearance', value: 'light' })).toEqual({
      ...defaultAppSettings,
      appearance: 'light',
    });
  });
});

describe('colorSchemeOverride', () => {
  it('follows the phone for System and forces Dark or Light', () => {
    expect(colorSchemeOverride('system')).toBe('unspecified');
    expect(colorSchemeOverride('dark')).toBe('dark');
    expect(colorSchemeOverride('light')).toBe('light');
  });
});

describe('formatDateExample', () => {
  const date = new Date(2026, 9, 31);

  it('writes the date in each format', () => {
    expect(formatDateExample('eu', date)).toBe('31.10.2026');
    expect(formatDateExample('iso', date)).toBe('2026-10-31');
    expect(formatDateExample('us', date)).toBe('10/31/2026');
  });

  it('pads single-digit days and months', () => {
    expect(formatDateExample('eu', new Date(2027, 0, 5))).toBe('05.01.2027');
  });
});
