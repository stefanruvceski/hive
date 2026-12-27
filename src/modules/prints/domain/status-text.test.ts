import { printerStatusText } from './status-text';

describe('printerStatusText', () => {
  it('says what the printer does, or what it needs', () => {
    expect(printerStatusText(undefined)).toBe('Checking…');
    expect(printerStatusText({ state: 'unreachable', problem: null, paper: null })).toMatch(
      /Not reachable/,
    );
    expect(printerStatusText({ state: 'ready', problem: null, paper: 'l' })).toBe(
      'Ready · L, 89 × 119 mm',
    );
    expect(printerStatusText({ state: 'ready', problem: null, paper: null })).toBe('Ready');
    expect(printerStatusText({ state: 'printing', problem: null, paper: null })).toBe('Printing');
    expect(printerStatusText({ state: 'stopped', problem: 'no-ribbon', paper: null })).toMatch(
      /ribbon/,
    );
  });
});
