import { AppTints, Colors } from '@/constants/theme';

import { colors, previewFiles, previews } from './with-widget-previews';
import appConfig from '../app.config';

type WidgetPlugin = [name: string, widgets: { name: string }[]];
const { plugins = [] } = appConfig({ config: {} } as Parameters<typeof appConfig>[0]);
const [, widgets] = plugins.find(
  (plugin) => plugin[0] === './plugins/with-android-widgets.js',
) as WidgetPlugin;
const names = widgets.map(({ name }) => name);

test('every widget has a preview in the widget picker, and no preview is left over', () => {
  expect(names.length).toBeGreaterThan(0);
  expect(Object.keys(previews).sort()).toEqual([...names].sort());
  expect(() => previewFiles(['HealthNew'])).toThrow('no preview for "HealthNew"');
});

test('writes a layout per widget, with colors for light and dark', () => {
  const files = previewFiles(names);

  expect(Object.keys(files)).toHaveLength(names.length + 3);
  expect(files['layout/health_today_preview.xml']).toContain('android:text="Start workout"');
  expect(files['values/widget_previews.xml']).toContain(Colors.light.background);
  expect(files['values-night/widget_previews.xml']).toContain(Colors.dark.background);
  const defined = files['values/widget_previews.xml'] ?? '';
  for (const used of Object.values(files)
    .join()
    .matchAll(/@color\/(\w+)/g)) {
    expect(defined).toContain(`name="${used[1]}"`);
  }
});

test('has only views a widget may have, or the picker shows an error', () => {
  const layouts = Object.entries(previewFiles(names)).filter(([file]) =>
    file.startsWith('layout/'),
  );
  for (const [, xml] of layouts) {
    const views = [...xml.matchAll(/<([A-Z]\w+)/g)].map(([, view]) => view);
    expect(['LinearLayout', 'TextView', 'ProgressBar']).toEqual(expect.arrayContaining(views));
  }
});

test('has the colors of the widgets themselves', () => {
  for (const scheme of ['light', 'dark'] as const) {
    expect(colors[scheme]).toEqual({
      back: Colors[scheme].background,
      text: Colors[scheme].text,
      soft: Colors[scheme].textTertiary,
      health: AppTints.health[scheme],
      feeder: AppTints.feeder[scheme],
    });
  }
});
