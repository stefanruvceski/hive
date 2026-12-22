import { maxKeepReminders, planKeepReminders, reminderReceipt } from './keep-reminders';

const now = new Date(2026, 11, 10, 12);
const kept = (id: string, keepUntil: string) => ({ id, name: 'Gigatron', keepUntil });

describe('planKeepReminders', () => {
  it('reminds the morning before the last day', () => {
    const [reminder] = planKeepReminders([kept('a', '2026-12-24')], now);
    expect(reminder?.at).toEqual(new Date(2026, 11, 23, 10));
    expect(reminder?.title).toBe('Last day tomorrow: Gigatron');
  });

  it('reminds on the day itself when the morning before has passed, and never in the past', () => {
    expect(planKeepReminders([kept('a', '2026-12-11')], now)[0]?.at).toEqual(
      new Date(2026, 11, 11, 10),
    );
    expect(planKeepReminders([kept('a', '2026-12-10'), kept('b', 'soon')], now)).toEqual([]);
  });

  it('plans only the nearest ones, leaving room for the other apps', () => {
    const many = Array.from({ length: 9 }, (_, i) => kept(`r${i}`, `2027-01-${20 - i}`));
    const planned = planKeepReminders(many, now);
    expect(planned).toHaveLength(maxKeepReminders);
    expect(planned[0]?.receiptId).toBe('r8');
  });
});

describe('reminderReceipt', () => {
  it('knows only its own notifications', () => {
    expect(reminderReceipt({ kind: 'wallet-keep', receiptId: 'a' })).toBe('a');
    expect(reminderReceipt({ kind: 'habits-reminder' })).toBeNull();
    expect(reminderReceipt(null)).toBeNull();
  });
});
