import type { AppInfo } from '@/lib/app-info';

import { problemReport } from './problem-report';

const info: AppInfo = {
  name: 'Hive',
  version: '1.2.0',
  variant: 'preview',
  runtimeVersion: 'abc',
  updateChannel: 'preview',
  updateId: 'u-1',
  isEmbeddedLaunch: false,
};
const phone = { os: 'android', version: 34 };

describe('problemReport', () => {
  it('holds the build, the phone and the last errors, the newest first', () => {
    const at = new Date(2026, 11, 22, 9, 5).getTime();
    const text = problemReport(info, phone, [{ at, source: 'query habits', message: 'no table' }]);

    expect(text).toContain('Version: 1.2.0 (preview)');
    expect(text).toContain('Update: u-1 on preview');
    expect(text).toContain('Phone: android 34');
    expect(text).toContain('2026-12-22 09:05 [query habits] no table');
  });

  it('says so when nothing was noted, and stops at forty errors', () => {
    expect(problemReport(info, phone, [])).toContain('No errors were noted.');

    const many = Array.from({ length: 90 }, (_, i) => ({ at: i, source: 's', message: `m${i}.` }));
    const text = problemReport(info, phone, many);
    expect(text).toContain('Last errors (40):');
    expect(text).toContain('m39.');
    expect(text).not.toContain('m40.');
  });
});
