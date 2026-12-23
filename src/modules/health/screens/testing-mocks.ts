// Jest only: what the tests of Health's screens put in place of the phone and the router. Used from
// inside `jest.mock`, so nothing of the app may be imported here.

export const mockRouter = () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    dismissTo: jest.fn(),
    canGoBack: () => true,
  },
  useLocalSearchParams: jest.fn(() => ({})),
  useNavigation: () => ({ dispatch: jest.fn() }),
  usePreventRemove: jest.fn(() => () => undefined),
  useIsFocused: () => true,
});

/** No key and no sign-in, unless a test says otherwise. */
export const mockSecrets = () => ({
  readSecret: jest.fn(async () => null),
  writeSecret: jest.fn(async () => undefined),
});

export const mockKeepAwake = () => ({
  activateKeepAwakeAsync: jest.fn(async () => undefined),
  deactivateKeepAwake: jest.fn(async () => undefined),
});
