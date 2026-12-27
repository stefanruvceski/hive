// Scaffolds a Hive module (a mini-app) in the shape docs/agent-rules/01 and src/modules/AGENTS.md
// require, registers it on Home and in the backup, and generates its first database migration:
//   pnpm new:module habits
// Generated code passes `pnpm check` as-is. Nothing existing is ever overwritten.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  fail,
  format,
  invalidateRouteTypes,
  KEBAB,
  names,
  root,
  run,
  writeAll,
} from './scaffold-utils.mjs';

const [id] = process.argv.slice(2);
if (!id || !KEBAB.test(id) || id === 'registry') {
  fail('Usage: pnpm new:module <kebab-case-id>   e.g. pnpm new:module habits');
}
const { pascal, camel, snake, title } = names(id);

// Checked before anything is written: the app's color and its default Home group
// (docs/design/tokens.md, Main.dc.html).
const themeSource = readFileSync(join(root, 'src/constants/theme.ts'), 'utf8');
const tints = [
  ...(themeSource.match(/export const AppTints = \{([\s\S]*?)\} as const;/)?.[1] ?? '').matchAll(
    /^\s*([a-z]+):/gm,
  ),
].map((m) => m[1]);
if (!tints.includes(id)) {
  fail(
    `No app color for "${id}": add it to AppTints in src/constants/theme.ts and docs/design/tokens.md first.`,
  );
}
const defaultGroups = {
  money: 'money',
  wallet: 'money',
  invest: 'money',
  split: 'money',
  health: 'body-mind',
  habits: 'body-mind',
  books: 'creative',
  drawify: 'creative',
  music: 'creative',
  feeder: 'household',
};
const group = defaultGroups[id] ?? 'creative';

const schema = `import { sqliteTable, text } from 'drizzle-orm/sqlite-core';

// ${title} tables. Every table name starts with \`${snake}_\` so modules never collide in hive.db.
// After changing this file run \`pnpm db:generate\` and commit the new migration (07 §8).

export const ${camel}Items = sqliteTable('${snake}_items', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  /** ISO text: a backup holds only text, numbers and booleans, and refuses a Date column. */
  createdAt: text('created_at').notNull(),
});
`;

const queries = `import { queryOptions, useQuery } from '@tanstack/react-query';
import { desc } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';

import { ${camel}Items } from './schema';

export type ${pascal}Item = typeof ${camel}Items.$inferSelect;

// Hierarchical key factory — every key for this module comes from here (07 §1).
export const ${camel}Keys = {
  all: ['${id}'] as const,
  items: () => [...${camel}Keys.all, 'items'] as const,
};

// Shared queryOptions: the same definition for useQuery, prefetchQuery and tests.
export const ${camel}ItemsQuery = () =>
  queryOptions({
    queryKey: ${camel}Keys.items(),
    queryFn: async (): Promise<${pascal}Item[]> =>
      getDb().select().from(${camel}Items).orderBy(desc(${camel}Items.createdAt)).all(),
  });

export function use${pascal}Items() {
  return useQuery(${camel}ItemsQuery());
}
`;

const homeScreen = `import { FlatList, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { GlassSurface } from '@/components/ui/glass-surface';
import { ModuleScreen } from '@/components/ui/module-screen';
import { QueryGate } from '@/components/ui/query-gate';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';

import { type ${pascal}Item, use${pascal}Items } from '../../data/queries';

/** ${title}'s entry screen. The list scrolls itself, so only the rows on screen are drawn. */
export function ${pascal}Home() {
  const insets = useSafeAreaInsets();
  const items = use${pascal}Items();
  return (
    <ModuleScreen id="${id}" title="${title}" scrolls={false}>
      <QueryGate queries={[items]} id="${id}">
        <FlatList
          data={items.data}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.list,
            { paddingBottom: insets.bottom + Spacing.five },
          ]}
          ListEmptyComponent={<EmptyState title="Nothing here yet" testID="${id}-empty" />}
          testID="${id}-list"
        />
      </QueryGate>
    </ModuleScreen>
  );
}

const keyExtractor = (item: ${pascal}Item) => item.id;

// No blur: one per row of a scrolling list costs frames.
const renderItem = ({ item }: { item: ${pascal}Item }) => (
  <GlassSurface
    kind="glass"
    blur={false}
    radius={Layout.radius.row}
    style={styles.row}
    testID={\`${id}-item-\${item.id}\`}>
    <ThemedText>{item.title}</ThemedText>
  </GlassSurface>
);

const styles = StyleSheet.create({
  list: {
    flexGrow: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
    gap: Spacing.two,
  },
  row: { padding: Spacing.three },
});
`;

const homeSummary = `// Pure ${title} logic for Home's Today widget. Tested in home-summary.test.ts.

import type { HomeSummary } from '@/utils/home-summary';

/** What ${title} says on Home today. */
export function ${camel}HomeSummary(items: number): HomeSummary {
  const headline =
    items === 0 ? 'Nothing here yet' : items === 1 ? '1 item' : \`\${items} items\`;
  return { kind: 'message', headline, body: 'Open ${title}', label: headline };
}
`;

const homeSummaryTest = `import { ${camel}HomeSummary } from './home-summary';

describe('${camel}HomeSummary', () => {
  it('counts the items', () => {
    expect(${camel}HomeSummary(0)).toMatchObject({ headline: 'Nothing here yet' });
    expect(${camel}HomeSummary(1)).toMatchObject({ headline: '1 item' });
    expect(${camel}HomeSummary(3)).toMatchObject({ headline: '3 items' });
  });
});
`;

const homeSummaryHook = `import type { HomeSummaryResult } from '@/utils/home-summary';

import { use${pascal}Items } from './queries';
import { ${camel}HomeSummary } from '../domain/home-summary';

/**
 * ${title}'s widget on Home's Today section. Data first, like the screens. Home runs this on every
 * start: give it a query of its own that reads only what the widget shows.
 */
export function use${pascal}HomeSummary(): HomeSummaryResult {
  const query = use${pascal}Items();
  if (query.data) {
    return { status: 'success', summary: ${camel}HomeSummary(query.data.length) };
  }
  return query.isError ? { status: 'error' } : { status: 'pending' };
}
`;

const homeTest = `import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ${pascal}Home } from './index';
import { use${pascal}Items } from '../../data/queries';

// The database boundary: the module's query hooks (09 §5). Domain logic is tested without mocks.
jest.mock('../../data/queries');
const mockedItems = jest.mocked(use${pascal}Items);
const result = (value: object) => value as ReturnType<typeof use${pascal}Items>;

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const renderScreen = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <${pascal}Home />
    </SafeAreaProvider>,
  );

describe('${pascal}Home', () => {
  it('renders the stored items', async () => {
    mockedItems.mockReturnValue(
      result({ data: [{ id: '1', title: 'First item', createdAt: '2026-01-01T10:00:00.000Z' }] }),
    );
    await renderScreen();

    expect(screen.getByText('First item')).toBeOnTheScreen();
  });

  it('shows the empty state when nothing is stored', async () => {
    mockedItems.mockReturnValue(result({ data: [] }));
    await renderScreen();

    expect(screen.getByTestId('${id}-empty')).toBeOnTheScreen();
  });

  it('shows a retryable error with friendly copy', async () => {
    mockedItems.mockReturnValue(
      result({ isError: true, error: new Error('SELECT failed'), refetch: jest.fn() }),
    );
    await renderScreen();

    expect(screen.getByTestId('${id}-error')).toBeOnTheScreen();
    expect(screen.queryByText(/SELECT failed/)).not.toBeOnTheScreen();
  });
});
`;

const route = `import { Stack } from 'expo-router';

import { ${pascal}Home } from '@/modules/${id}/screens/home';

export default function ${pascal}Route() {
  return (
    <>
      <Stack.Screen options={{ title: '${title}', headerShown: false }} />
      <${pascal}Home />
    </>
  );
}
`;

// Opens the module from its tile on its group card (#30). In a group of more than four apps only the
// three most used have a tile; the rest open from the folder (home-group-<group>-more → group-open-<id>).
const flow = `# ${title}: opens from its Home card and renders.
appId: com.ruvceski.hive.dev
tags:
  - ${id}
---
- launchApp
- tapOn:
    id: 'home-open-${id}'
- assertVisible:
    id: '${id}-screen'
`;

const files = [
  [`src/modules/${id}/data/schema.ts`, schema],
  [`src/modules/${id}/data/queries.ts`, queries],
  [`src/modules/${id}/data/home-summary.ts`, homeSummaryHook],
  [`src/modules/${id}/domain/home-summary.ts`, homeSummary],
  [`src/modules/${id}/domain/home-summary.test.ts`, homeSummaryTest],
  [`src/modules/${id}/screens/home/index.tsx`, homeScreen],
  [`src/modules/${id}/screens/home/index.test.tsx`, homeTest],
  [`src/app/${id}/index.tsx`, route],
  [`.maestro/${id}.yaml`, flow],
];

/** `source` with `pattern` replaced; stops when the file no longer has the expected shape. */
function edit(source, path, pattern, replacement) {
  if (!pattern.test(source)) fail(`Could not find where ${path} lists the modules (${pattern})`);
  return source.replace(pattern, replacement);
}

/** Adds `line` after the last import whose path matches `from`, else after the last import. */
function addImport(source, path, line, from) {
  const last = source.match(new RegExp(`(?:import|\\} from)[^;]*?'${from}';\\n`, 'g'))?.at(-1);
  if (!last) fail(`Could not find the module imports of ${path}`);
  const at = source.lastIndexOf(last) + last.length;
  return `${source.slice(0, at)}${line}\n${source.slice(at)}`;
}

// The shell's own lists of modules, worked out before anything is written.
const registryPath = 'src/modules/registry.ts';
const backupPath = 'src/modules/backup-tables.ts';
const backupTestPath = 'src/modules/backup-tables.test.ts';
const read = (path) => readFileSync(join(root, path), 'utf8');

// Registered on Home (default order within its group = registry order).
const entry = `  {
    id: '${id}',
    title: '${title}',
    description: '${title} module.',
    icon: { ios: 'square.grid.2x2', android: 'apps', web: 'apps' },
    tint: '${id}',
    group: '${group}',
    href: '/${id}',
    useHomeSummary: use${pascal}HomeSummary,
  },
`;
const registry = edit(
  addImport(
    read(registryPath),
    registryPath,
    `import { use${pascal}HomeSummary } from './${id}/data/home-summary';`,
    '\\./[a-z0-9-]+/data/home-summary',
  ),
  registryPath,
  /(export const hiveModules: readonly HiveModule\[\] = \[)([\s\S]*?)(\];)/,
  (_, open, body, close) => `${open}\n${body.trim() ? `${body.trimEnd()}\n` : ''}${entry}${close}`,
);

// In the all-apps backup, or a restore would lose this module's data. The test lists it as well, so
// a table added later and forgotten there fails.
const backup = edit(
  addImport(
    read(backupPath),
    backupPath,
    `import { ${camel}Items } from './${id}/data/schema';`,
    '\\./[a-z0-9-]+/data/schema',
  ),
  backupPath,
  /(export const backupTables = \[)([\s\S]*?)(\] as const;)/,
  (_, open, body, close) => `${open}${body}  ${camel}Items,\n${close}`,
);
const backupTest = edit(
  addImport(
    read(backupTestPath),
    backupTestPath,
    `import * as ${camel} from './${id}/data/schema';`,
    '\\./[a-z0-9-]+/data/schema',
  ),
  backupTestPath,
  /((?:\.\.\.tablesOf\(\w+\),\s*)+)(\])/,
  (_, tables, close) => `${tables}...tablesOf(${camel}),\n${close}`,
);

writeAll(files);
invalidateRouteTypes();
const lists = [
  [registryPath, registry],
  [backupPath, backup],
  [backupTestPath, backupTest],
];
for (const [path, content] of lists) writeFileSync(join(root, path), content);

const written = [...files, ...lists].map(([path]) => path);
run('eslint', ['--fix', ...written.filter((path) => /\.tsx?$/.test(path))]);
format(written);
run('drizzle-kit', ['generate', '--name', `${snake}_init`]);

console.warn(`
Created module ${title} (${id}), registered it on Home (tile and Today widget), added it to the
backup and generated its first migration.

Next steps:
1. Set the real description, icon and Home group in src/modules/registry.ts.
2. Replace the sample \`${snake}_items\` table, then \`pnpm db:generate\` (review the SQL before committing).
   List every new table in src/modules/backup-tables.ts, parents before children.
3. Say something useful on Home: src/modules/${id}/domain/home-summary.ts.
4. Add screens with \`pnpm new:screen ${id}/<name>\`; put pure logic in src/modules/${id}/domain/ with tests.
5. pnpm check — then rebuild the dev client only if you added a native dependency.`);
