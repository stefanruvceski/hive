// Lets the icon on the phone change on Android (docs/decisions/0011): one launcher entry per logo of
// assets/logo.json, only one of them on. modules/app-icon turns them on and off; Expo has nothing for it.
//
// The entries are aliases of MainActivity, which gives its own launcher entry up and stays on for good:
// links, widgets and notifications open it. The usual logo keeps Expo's icon; the others are drawn here,
// as Android's vectors, from the same numbers as in the app. So are the pictures for Hive's launch: every
// entry says which one is its own.
const fs = require('fs');
const path = require('path');

const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const HEAD = '<?xml version="1.0" encoding="utf-8"?>\n';
const ANDROID = 'xmlns:android="http://schemas.android.com/apk/res/android"';
const filled = (color, d) => `<path android:fillColor="${color}" android:pathData="${d}" />`;

const vector = (size, parts, dp = size) => `${HEAD}<vector ${ANDROID}
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="${dp}dp" android:height="${dp}dp"
    android:viewportWidth="${size}" android:viewportHeight="${size}">
${parts.join('\n')}
</vector>
`;

function shaded(d, colors, place) {
  const stops = colors.map(
    (color, index) =>
      `<item android:offset="${index / (colors.length - 1)}" android:color="${color}" />`,
  );
  return `<path android:pathData="${d}"><aapt:attr name="android:fillColor">
<gradient ${place}>
${stops.join('\n')}
</gradient></aapt:attr></path>`;
}

const along = ([startX, startY, endX, endY]) =>
  `android:type="linear" android:startX="${startX}" android:startY="${startY}" android:endX="${endX}" android:endY="${endY}"`;

const mark = ({ back }, shapes) =>
  shapes.flatMap(({ colors, line, d, gap }) => [
    ...(gap ? [filled(back.gap, gap)] : []),
    shaded(d, colors, along(line)),
  ]);

const inColor = (drawings, shapes) => vector(drawings.size, mark(drawings, shapes));

/** An app icon shows the drawing without this much of every side, and so does the tile. */
const EDGE = 18;

/** The navy tile with its honey glow. */
function tile({ size, back }) {
  const end = size - EDGE;
  const side = end - EDGE;
  const r = back.corner * side;
  const turn = (x, y) => `A${r},${r} 0 0 1 ${x},${y}`;
  const d = `M${EDGE + r},${EDGE} H${end - r} ${turn(end, EDGE + r)} V${end - r} ${turn(end - r, end)} H${EDGE + r} ${turn(EDGE, end - r)} V${EDGE + r} ${turn(EDGE + r, EDGE)} Z`;
  const alpha = Math.round(back.glowOpacity * 255).toString(16);
  const glow = back.glow.slice(1);
  return [
    shaded(d, [back.from, back.to], along([EDGE, EDGE, end, end])),
    shaded(
      d,
      [`#${alpha}${glow}`, `#00${glow}`],
      `android:type="radial" android:centerX="${size / 2}" android:centerY="${size / 2}" android:gradientRadius="${back.glowRadius}"`,
    ),
  ];
}

/** Android's square for the picture at the launch of an app, in dp. */
const LAUNCH = 288;

/** The logo at the launch: on its tile in light mode, alone in dark, as assets/images/splash-icon*.png. */
function atLaunch(drawings, shapes, { width, dark }) {
  const side = (LAUNCH * (drawings.size - 2 * EDGE)) / width;
  const move = (side - drawings.size) / 2;
  const parts = [...(dark ? [] : tile(drawings)), ...mark(drawings, shapes)];
  return vector(
    side,
    [`<group android:translateX="${move}" android:translateY="${move}">`, ...parts, '</group>'],
    LAUNCH,
  );
}

const launchStyles = (ids) => `${HEAD}<resources>
${ids
  .map(
    (id) => `  <style name="logo_${id}_launch" parent="Theme.App.SplashScreen">
    <item name="windowSplashScreenAnimatedIcon">@drawable/logo_${id}_launch</item>
  </style>`,
  )
  .join('\n')}
</resources>
`;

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
 * Every file of the logos to choose from: its place under `res/` and what is in it.
 *
 * @param {{ usual: string, launchWidth: number, drawings: object }} options the logo that is the app's
 *   icon already, the width of a logo at the launch in dp, and assets/logo.json
 * @returns {Record<string, string>}
 */
function iconFiles({ usual, launchWidth: width, drawings }) {
  const others = Object.entries(drawings.logos).filter(([id]) => id !== usual);
  return Object.fromEntries([
    ...others.flatMap(([id, shapes]) => [
      [`drawable/logo_${id}.xml`, inColor(drawings, shapes)],
      [`drawable/logo_${id}_one_color.xml`, inWhite(drawings, shapes)],
      [`mipmap-anydpi-v26/logo_${id}.xml`, adaptive(id)],
      [`drawable/logo_${id}_launch.xml`, atLaunch(drawings, shapes, { width, dark: false })],
      [`drawable-night/logo_${id}_launch.xml`, atLaunch(drawings, shapes, { width, dark: true })],
    ]),
    ['values/logo_launch.xml', launchStyles(others.map(([id]) => id))],
  ]);
}

const LAUNCHER = 'android.intent.category.LAUNCHER';
/** What modules/app-icon reads from an entry. The usual logo has none: the app's own launch is right. */
const LAUNCH_STYLE = 'com.ruvceski.hive.LAUNCH_STYLE';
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
    'meta-data':
      id === usual
        ? []
        : [
            {
              $: {
                'android:name': LAUNCH_STYLE,
                'android:resource': `@style/logo_${id}_launch`,
              },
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
