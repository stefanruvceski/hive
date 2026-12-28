// Lets the icon on the phone change on Android (docs/decisions/0011): one launcher entry per logo of
// assets/logo.json, only one of them on. modules/app-icon turns them on and off; Expo has nothing for it.
//
// The entries are aliases of MainActivity, which gives its own launcher entry up and stays on for good:
// links, widgets and notifications open it. The usual logo keeps Expo's icon; the others are drawn here,
// as Android's vectors, from the same numbers as in the app.
const fs = require('fs');
const path = require('path');

const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const HEAD = '<?xml version="1.0" encoding="utf-8"?>\n';
const ANDROID = 'xmlns:android="http://schemas.android.com/apk/res/android"';
const filled = (color, d) => `<path android:fillColor="${color}" android:pathData="${d}" />`;

const vector = (size, parts) => `${HEAD}<vector ${ANDROID}
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="${size}dp" android:height="${size}dp"
    android:viewportWidth="${size}" android:viewportHeight="${size}">
${parts.join('\n')}
</vector>
`;

function gradient({ colors, line: [startX, startY, endX, endY], d }) {
  const stops = colors.map(
    (color, index) =>
      `<item android:offset="${index / (colors.length - 1)}" android:color="${color}" />`,
  );
  return `<path android:pathData="${d}"><aapt:attr name="android:fillColor">
<gradient android:type="linear" android:startX="${startX}" android:startY="${startY}" android:endX="${endX}" android:endY="${endY}">
${stops.join('\n')}
</gradient></aapt:attr></path>`;
}

const inColor = ({ size, back }, shapes) =>
  vector(
    size,
    shapes.flatMap((shape) => [
      ...(shape.gap ? [filled(back.gap, shape.gap)] : []),
      gradient(shape),
    ]),
  );

/**
 * A logo in one color: its shapes, and what is left of the square when the gaps are cut out of it (the
 * square runs the other way around than a gap, so their overlap counts as outside).
 */
function oneColor(size, shapes) {
  const gaps = shapes.flatMap(({ gap }) => gap ?? []);
  return {
    paths: shapes.filter(({ gap }) => !gap).map(({ d }) => d),
    clip: [`M0,0 V${size} H${size} V0 Z`, ...gaps].join(' '),
  };
}

function inWhite({ size }, shapes) {
  const { paths, clip } = oneColor(size, shapes);
  const white = paths.map((d) => filled('#FFFFFF', d));
  return vector(size, [`<group><clip-path android:pathData="${clip}" />`, ...white, '</group>']);
}

const adaptive = (id) => `${HEAD}<adaptive-icon ${ANDROID}>
  <background android:drawable="@mipmap/ic_launcher_background" />
  <foreground android:drawable="@drawable/logo_${id}" />
  <monochrome android:drawable="@drawable/logo_${id}_one_color" />
</adaptive-icon>
`;

/**
 * Every file of the icons to choose from: its place under `res/` and what is in it.
 *
 * @param {{ usual: string, drawings: object }} options the logo that is the app's icon already, and assets/logo.json
 * @returns {Record<string, string>}
 */
const iconFiles = ({ usual, drawings }) =>
  Object.fromEntries(
    Object.entries(drawings.logos)
      .filter(([id]) => id !== usual)
      .flatMap(([id, shapes]) => [
        [`drawable/logo_${id}.xml`, inColor(drawings, shapes)],
        [`drawable/logo_${id}_one_color.xml`, inWhite(drawings, shapes)],
        [`mipmap-anydpi-v26/logo_${id}.xml`, adaptive(id)],
      ]),
  );

const LAUNCHER = 'android.intent.category.LAUNCHER';
const inLauncher = (filter) =>
  filter.category?.some(({ $ }) => $['android:name'] === LAUNCHER) ?? false;

/** One launcher entry per logo in place of MainActivity's own; only the usual logo's is on. */
function addEntries(manifest, { usual, drawings }) {
  const activity = AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
  activity['intent-filter'] = activity['intent-filter']?.filter((filter) => !inLauncher(filter));

  const application = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  const others = (application['activity-alias'] ?? []).filter(
    ({ $ }) => !$['android:name'].startsWith('.logo.'),
  );
  const entries = Object.keys(drawings.logos).map((id) => ({
    $: {
      'android:name': `.logo.${id}`,
      'android:targetActivity': '.MainActivity',
      'android:enabled': String(id === usual),
      'android:exported': 'true',
      'android:icon': id === usual ? '@mipmap/ic_launcher' : `@mipmap/logo_${id}`,
      'android:roundIcon': id === usual ? '@mipmap/ic_launcher_round' : `@mipmap/logo_${id}`,
    },
    'intent-filter': [
      {
        action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
        category: [{ $: { 'android:name': LAUNCHER } }],
      },
    ],
  }));
  application['activity-alias'] = [...others, ...entries];
  return manifest;
}

/** `drawings` is an option and not read here: only so does a changed drawing change the fingerprint. */
module.exports = function withAndroidAppIcons(config, options) {
  const { usual, drawings } = options;
  if (!drawings.logos[usual]) throw new Error(`assets/logo.json has no logo "${usual}".`);
  const withEntries = withAndroidManifest(config, (next) => {
    next.modResults = addEntries(next.modResults, options);
    return next;
  });
  return withDangerousMod(withEntries, [
    'android',
    (next) => {
      const res = path.join(next.modRequest.platformProjectRoot, 'app/src/main/res');
      for (const [file, content] of Object.entries(iconFiles(options))) {
        fs.mkdirSync(path.dirname(path.join(res, file)), { recursive: true });
        fs.writeFileSync(path.join(res, file), content);
      }
      return next;
    },
  ]);
};
module.exports.addEntries = addEntries;
module.exports.iconFiles = iconFiles;
module.exports.oneColor = oneColor;
