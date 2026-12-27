// Jest only, never bundled: stand-ins for what the phone and the router bring, for jest.mock().

export function mockSecureStore() {
  const kept = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => kept.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => void kept.set(key, value)),
    deleteItemAsync: jest.fn(async (key: string) => void kept.delete(key)),
  };
}

export function mockExpoCrypto() {
  let request = 0;
  return {
    randomUUID: () => `00000000-0000-4000-8000-${String((request += 1)).padStart(12, '0')}`,
  };
}

export const mockPhoneCrypto = () => ({
  phoneCrypto:
    jest.requireActual<typeof import('./domain/test-crypto')>('./domain/test-crypto').nodeCrypto,
  newNonce: () => new TextEncoder().encode('ABCDEFGHJKMN'),
});

export const mockRouter = () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    setParams: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
  },
  useIsFocused: () => true,
  usePreventRemove: () => () => undefined,
  useLocalSearchParams: jest.fn(() => ({})),
  Stack: { Screen: () => null },
});

export const mockNotifications = () => ({
  AndroidImportance: { DEFAULT: 3 },
  DEFAULT_ACTION_IDENTIFIER: 'default',
  SchedulableTriggerInputTypes: { DATE: 'date' },
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  scheduleNotificationAsync: jest.fn(async () => ''),
  setNotificationChannelAsync: jest.fn(async () => null),
  useLastNotificationResponse: jest.fn(() => null),
});
