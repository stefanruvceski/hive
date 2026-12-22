import { defaultHomeGroups, hiveModules } from './registry';

// Every module needs a one-line description and a Home group it starts in.
describe('hiveModules', () => {
  it.each(hiveModules.map((module) => [module.id, module] as const))(
    '%s has a description and a default Home group',
    (_id, module) => {
      expect(module.description.trim()).not.toBe('');
      expect(defaultHomeGroups.map((group) => group.id)).toContain(module.group);
    },
  );
});

describe('quick actions', () => {
  const actions = hiveModules.flatMap((module) =>
    (module.quickActions ?? []).map((action) => ({ module, action })),
  );

  it('have ids of their own', () => {
    const ids = actions.map(({ action }) => action.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(actions.map(({ module, action }) => [action.id, module, action] as const))(
    '%s stays inside its own app, so its lock covers it',
    (_id, module, action) => {
      const path = typeof action.href === 'string' ? action.href : action.href.pathname;
      expect(`${path}/`.startsWith(`/${module.id}/`)).toBe(true);
    },
  );

  it('open the wallet card that is pinned or was used last', () => {
    expect(actions.find(({ action }) => action.id === 'wallet-show-card')?.action.href).toEqual({
      pathname: '/wallet/card/[id]',
      params: { id: 'top' },
    });
  });
});

it('offers a lock for the apps with private numbers and documents', () => {
  expect(hiveModules.filter((module) => module.lockable).map((module) => module.id)).toEqual([
    'money',
    'wallet',
  ]);
});
