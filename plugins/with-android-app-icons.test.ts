import { defaultLogo, logos } from '@/utils/logos';

import { addEntries, iconFiles, oneColor } from './with-android-app-icons';
import appConfig from '../app.config';
import drawings from '../assets/logo.json';

const options = { usual: defaultLogo, launchWidth: 108, drawings };

const launcher = {
  action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
  category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
};
const links = {
  action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
  category: [{ $: { 'android:name': 'android.intent.category.BROWSABLE' } }],
};
const manifest = () => ({
  manifest: {
    $: {},
    application: [
      {
        $: { 'android:name': '.MainApplication' },
        activity: [{ $: { 'android:name': '.MainActivity' }, 'intent-filter': [launcher, links] }],
        'activity-alias': [{ $: { 'android:name': '.other' } }],
      },
    ],
  },
});

test('the build has the usual logo of the app as its icon', () => {
  const { plugins = [] } = appConfig({ config: {} } as Parameters<typeof appConfig>[0]);
  expect(plugins).toContainEqual(['./plugins/with-android-app-icons.js', options]);
});

test('every logo is a launcher entry, one of them on, and MainActivity only opens links', () => {
  // Twice: a prebuild over an existing folder must not add them again.
  const [application] = addEntries(addEntries(manifest(), options), options).manifest.application;
  const aliases: { $: Record<string, string>; 'intent-filter'?: unknown[] }[] =
    application['activity-alias'];

  expect(application.activity[0]['intent-filter']).toEqual([links]);
  expect(aliases.map(({ $ }) => $['android:name'])).toEqual([
    '.other',
    ...logos.map(({ id }) => `.logo.${id}`),
  ]);
  const on = aliases.filter(({ $ }) => $['android:enabled'] === 'true');
  expect(on.map(({ $ }) => $['android:icon'])).toEqual(['@mipmap/ic_launcher']);
  for (const entry of aliases.slice(1)) {
    expect(entry.$['android:targetActivity']).toBe('.MainActivity');
    expect(entry['intent-filter']).toEqual([launcher]);
  }
});

test('writes the icons of the other logos, and every drawing an icon asks for', () => {
  const files = iconFiles(options);

  expect(Object.keys(files)).toHaveLength(5 * (logos.length - 1) + 1);
  for (const { id } of logos.filter((logo) => logo.id !== 'comb')) {
    const icon = files[`mipmap-anydpi-v26/logo_${id}.xml`] ?? '';
    for (const [, name] of icon.matchAll(/@drawable\/(\w+)/g)) {
      expect(files).toHaveProperty([`drawable/${name}.xml`]);
    }
    const colors = drawings.logos[id].flatMap((shape) => shape.colors);
    for (const color of colors) expect(files[`drawable/logo_${id}.xml`]).toContain(color);
  }
});

test('every other logo has its picture for the launch, with the tile in light mode only', () => {
  const files = iconFiles(options);
  const [application] = addEntries(manifest(), options).manifest.application;
  const aliases: { $: Record<string, string>; 'meta-data'?: { $: Record<string, string> }[] }[] =
    application['activity-alias'];
  const styleOf = (id: string) =>
    aliases.find(({ $ }) => $['android:name'] === `.logo.${id}`)?.['meta-data']?.[0]?.$[
      'android:resource'
    ];

  // The usual one is the splash of the app itself.
  expect(styleOf('comb')).toBeUndefined();
  for (const { id } of logos.filter((logo) => logo.id !== 'comb')) {
    expect(styleOf(id)).toBe(`@style/logo_${id}_launch`);
    expect(files['values/logo_launch.xml']).toContain(`name="logo_${id}_launch"`);
    expect(files['values/logo_launch.xml']).toContain(`@drawable/logo_${id}_launch<`);
    expect(files[`drawable/logo_${id}_launch.xml`]).toContain(drawings.back.from);
    expect(files[`drawable-night/logo_${id}_launch.xml`]).not.toContain(drawings.back.from);
  }
});

test('in one color the door of the beehive is a hole, not a shape', () => {
  const { paths, clip } = oneColor(drawings.size, drawings.logos.beehive);
  const door = drawings.logos.beehive.at(-1);

  expect(paths).toHaveLength(drawings.logos.beehive.length - 1);
  expect(clip).toBe(`M0,0 V108 H108 V0 Z ${door?.gap}`);
});
