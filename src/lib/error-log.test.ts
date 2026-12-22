import { closeDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';

import { cleanErrorMessage, clearErrorLog, logAppError, readErrorLog } from './error-log';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));

beforeEach(() => openTestDatabase());

describe('logAppError', () => {
  it('keeps the newest errors first, and can be emptied', () => {
    logAppError('query', new Error('one'));
    logAppError('render', new Error('two'));

    expect(readErrorLog().map((e) => [e.source, e.message])).toEqual([
      ['render', 'Error: two'],
      ['query', 'Error: one'],
    ]);
    clearErrorLog();
    expect(readErrorLog()).toEqual([]);
  });

  it('counts the same error in a row once, and never grows past its limit', () => {
    logAppError('query', new Error('same'));
    logAppError('query', new Error('same'));
    expect(readErrorLog()).toHaveLength(1);

    for (let i = 0; i < 250; i += 1) logAppError('query', new Error(`error ${i}`));
    expect(readErrorLog()).toHaveLength(200);
  });

  it('never throws, not even without a database', () => {
    closeDb();
    // A new database without tables: what a failed first migration leaves.
    expect(() => logAppError('database', new Error('no table'))).not.toThrow();
  });
});

describe('cleanErrorMessage', () => {
  it('keeps only the host of a link, and no file names', () => {
    const message = cleanErrorMessage(
      new Error(
        'GET https://suf.purs.gov.rs/v/?vl=SECRET failed for content://docs/tree/My%20Files',
      ),
    );
    expect(message).toBe('Error: GET https://suf.purs.gov.rs/… failed for [file]');
  });

  it('drops the values of a failed query but keeps the reason', () => {
    const error = new Error('Failed query: insert into x values (?)\nparams: Ana,104052135', {
      cause: new Error('UNIQUE constraint failed: x.pib'),
    });
    expect(cleanErrorMessage(error)).toBe(
      'Error: Failed query: insert into x values (?) < Error: UNIQUE constraint failed: x.pib',
    );
  });

  it('never quotes text that could not be read as JSON', () => {
    let error: unknown;
    try {
      JSON.parse('{"name": Ana}');
    } catch (caught) {
      error = caught;
    }
    expect(cleanErrorMessage(error)).toBe('SyntaxError');
  });
});
