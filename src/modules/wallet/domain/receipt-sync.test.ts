import { emptyReceipt } from './fiscal-parse';
import { isDue, MAX_FAILED_ATTEMPTS, nextTryAt, outcome, syncMessage } from './receipt-sync';

const body = JSON.stringify({
  invoiceRequest: { businessName: 'Maxi', locationName: 'Maxi 12' },
  invoiceResult: { totalAmount: 100, sdcTime: '2026-10-25T12:03:11Z' },
});

describe('receipt sync outcome', () => {
  it('stays pending offline and when the office is down', () => {
    expect(outcome(emptyReceipt, { kind: 'offline' })).toEqual({ kind: 'retry' });
    expect(outcome(emptyReceipt, { kind: 'http', code: 503 })).toEqual({ kind: 'retry' });
    expect(outcome(emptyReceipt, { kind: 'http', code: 429 })).toEqual({ kind: 'retry' });
  });

  it('fails an unknown receipt with a message that says how to retry', () => {
    const result = outcome(emptyReceipt, { kind: 'http', code: 404 });
    expect(result).toMatchObject({ kind: 'save', data: { status: 'failed' } });
    expect(result.kind === 'save' && result.data.error).toMatch(/Pull down to try again/);
  });

  it('fails an answer that holds no receipt', () => {
    const result = outcome(emptyReceipt, { kind: 'body', text: '<html>Not found</html>' });
    expect(result).toMatchObject({ kind: 'save', data: { status: 'failed' } });
  });

  it('saves a receipt it could read', () => {
    const result = outcome(emptyReceipt, { kind: 'body', text: body });
    expect(result).toMatchObject({
      kind: 'save',
      data: { status: 'ok', shop: 'Maxi 12', total: 100 },
    });
  });
});

describe('asking again', () => {
  const now = Date.UTC(2026, 11, 1);

  it('says nothing about a receipt when the answer came from something in between', () => {
    for (const code of [0, 401, 403]) {
      expect(outcome(emptyReceipt, { kind: 'http', code })).toEqual({ kind: 'retry' });
    }
  });

  it('waits longer after every answer', () => {
    const waits = [1, 2, 3, 4, 5, 6, 7, 50].map((n) => nextTryAt('busy', n, now) - now);
    expect(waits).toEqual([...waits].sort((a, b) => a - b));
    expect(waits[0]).toBe(60_000);
    expect(nextTryAt('failed', 1, now)).toBeGreaterThan(nextTryAt('busy', 1, now));
  });

  it('gives an unknown receipt up after about a week, a busy office never', () => {
    const failed = { status: 'failed' as const, nextTryAt: now };
    expect(isDue({ ...failed, attempts: MAX_FAILED_ATTEMPTS - 1 }, now)).toBe(true);
    expect(isDue({ ...failed, attempts: MAX_FAILED_ATTEMPTS }, now)).toBe(false);
    expect(isDue({ status: 'pending', attempts: 99, nextTryAt: now }, now)).toBe(true);
  });

  it('waits until the stored time, but not for one a wrong clock wrote', () => {
    const r = { status: 'pending' as const, attempts: 1 };
    expect(isDue({ ...r, nextTryAt: now + 1000 }, now)).toBe(false);
    expect(isDue({ ...r, nextTryAt: null }, now)).toBe(true);
    expect(isDue({ ...r, nextTryAt: now + 400 * 24 * 3_600_000 }, now)).toBe(true);
  });

  it('has a message for every end the receipt does not show itself', () => {
    expect(syncMessage('offline')).toMatch(/offline/);
    expect(syncMessage('busy')).toMatch(/isn't answering/);
    expect(syncMessage('ok')).toBeNull();
  });
});
