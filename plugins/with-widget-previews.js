// What Android shows of a widget before it is on the home screen. Without this the widget picker draws
// an empty placeholder for every widget: expo-widgets has no option for it (58.0.35).
//
// The previews are ordinary Android layouts, so they are sharp at every size and follow the phone's dark
// mode. They repeat the look of src/modules/*/widgets/home-widgets.android.tsx with made-up numbers,
// because the picker runs before Hive has told a widget anything. Android 12 and up shows them; older
// phones keep the placeholder.
const fs = require('fs');
const path = require('path');

const { withDangerousMod, XML } = require('expo/config-plugins');

/** The tokens of src/constants/theme.ts the widgets are drawn with; the test compares them. */
const colors = {
  light: {
    back: '#EEF2F5',
    text: '#0F172A',
    soft: '#475569',
    health: '#E11D48',
    feeder: '#4D7C0F',
  },
  dark: { back: '#0A0F1C', text: '#F8FAFC', soft: '#A3AEC2', health: '#FB7185', feeder: '#BEF264' },
};
/** `separator`, four times as strong: Android's progress bar draws its background at a quarter. */
const TRACK = { light: '#4F0F172A', dark: '#4FFFFFFF' };

const text = (words, color, size, more = {}) => ({ words, color, size, ...more });
const bar = (color, share, high = 5) => ({ bar: share, color, high });
/** A label and its bar, as in Rings and Week. */
const measure = (label, share, { color = 'text', size = 12, above = 6, high = 5 } = {}) => [
  text(label, color, size, { above }),
  bar('health', share, high),
];
const meal = (time, portions) => ({
  row: [text(time, 'text', 15, { bold: true, wide: 64 }), text(portions, 'text', 15)],
});
/** Today's letter has the color, and so has the mark of a day that is done. */
const day = (letter, mark, today = false) => ({
  column: [
    text(letter, today ? 'health' : 'soft', 12, { bold: today }),
    text(mark, mark === '✓' ? 'health' : 'soft', 16, { bold: true }),
  ],
});

const previews = {
  HealthToday: [
    text('Fri 14 Aug', 'soft', 12),
    text('Swing and squat', 'text', 18, { bold: true }),
    text('At 18:00', 'soft', 13),
    text('Start workout', 'health', 14, { bold: true, above: 8 }),
  ],
  HealthRings: [
    text('Rings, Fri 14 Aug', 'soft', 12),
    ...measure('Steps  5,900 / 8,000 steps', 0.74),
    ...measure('Training time  30 / 45 min', 0.66),
    ...measure('Sleep  7.1 / 7.5 h', 0.95),
  ],
  HealthWeek: [
    text('3 of 5 done this week', 'text', 14, { bold: true }),
    {
      above: 6,
      row: [
        day('M', '✓'),
        day('T', '–'),
        day('W', '✓'),
        day('T', '✓'),
        day('F', '○', true),
        day('S', '·'),
        day('S', '–'),
      ],
    },
    ...measure('Strength workouts  2 / 3 workouts', 0.66, {
      color: 'soft',
      size: 11,
      above: 4,
      high: 4,
    }),
  ],
  HealthRecovery: [
    text('Recovery, Fri 14 Aug', 'soft', 12),
    text('Good', 'health', 24, { bold: true }),
    text('HRV 68 · HR 52 · 7h 40m', 'text', 12),
  ],
  HealthWeight: [
    text('Weight, 14 Aug', 'soft', 12),
    text('82.4 kg', 'text', 24, { bold: true }),
    text('−0.3 kg a week', 'soft', 12),
  ],
  FeederToday: [
    text('Meals on Fri 14.8.', 'feeder', 13, { bold: true }),
    { above: 4, ...meal('07:00', '2 portions') },
    meal('13:00', '1 portion'),
    meal('19:00', '2 portions'),
    text('5 portions in all · as of Fri 13:52', 'soft', 12, { above: 4 }),
  ],
  FeederFeed: [text('Feed', 'feeder', 20, { bold: true }), text('2 portions…', 'soft', 12)],
  FeederNext: [
    text('Coming meals', 'feeder', 13, { bold: true }),
    text('Fri 19:00  2 portions', 'text', 13),
    text('Sat 07:00  2 portions', 'text', 13),
    text('Sat 13:00  1 portion', 'text', 13),
    text('as of Fri 13:52', 'soft', 11),
    text('Skip one…', 'feeder', 14, { bold: true, above: 6 }),
  ],
  FeederStatus: [
    text('Feeder', 'soft', 12),
    text('Online', 'text', 18, { bold: true }),
    text('Checked Fri 13:52', 'soft', 12),
  ],
};

const escaped = (words) =>
  words.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const element = (name, attributes, children = []) => {
  const list = Object.entries(attributes)
    .map(
      ([key, value]) => ` ${key === 'style' ? key : `android:${key}`}="${escaped(String(value))}"`,
    )
    .join('');
  return children.length
    ? `<${name}${list}>\n${children.join('\n')}\n</${name}>`
    : `<${name}${list} />`;
};
const wrap = { layout_width: 'wrap_content', layout_height: 'wrap_content' };
const above = (part) => (part.above ? { layout_marginTop: `${part.above}dp` } : {});

function view(part) {
  if (part.row) {
    const row = { ...wrap, orientation: 'horizontal', ...above(part) };
    return element('LinearLayout', row, part.row.map(view));
  }
  if (part.column) {
    const column = {
      ...wrap,
      layout_width: '32dp',
      orientation: 'vertical',
      gravity: 'center_horizontal',
    };
    return element('LinearLayout', column, part.column.map(view));
  }
  if (part.bar !== undefined) {
    return element('ProgressBar', {
      style: '@android:style/Widget.Material.ProgressBar.Horizontal',
      layout_width: 'match_parent',
      layout_height: `${part.high}dp`,
      max: 100,
      progress: Math.round(part.bar * 100),
      progressTint: `@color/widget_preview_${part.color}`,
      progressBackgroundTint: '@color/widget_preview_track',
      progressBackgroundTintMode: 'src_in',
    });
  }
  return element('TextView', {
    ...wrap,
    ...(part.wide ? { layout_width: `${part.wide}dp` } : {}),
    ...above(part),
    text: part.words,
    textColor: `@color/widget_preview_${part.color}`,
    textSize: `${part.size}sp`,
    ...(part.bold ? { textStyle: 'bold' } : {}),
    maxLines: 1,
    ellipsize: 'end',
  });
}

const HEAD = '<?xml version="1.0" encoding="utf-8"?>\n';
const ANDROID = 'xmlns:android="http://schemas.android.com/apk/res/android"';

const layoutXml = (parts) =>
  `${HEAD}${element(
    'LinearLayout',
    {
      id: '@android:id/background',
      layout_width: 'match_parent',
      layout_height: 'match_parent',
      orientation: 'vertical',
      gravity: 'center_vertical',
      padding: '16dp',
      background: '@drawable/widget_preview_background',
    },
    parts.map(view),
  ).replace('<LinearLayout', `<LinearLayout ${ANDROID}`)}\n`;

const colorsXml = (scheme) => {
  const all = Object.entries({ ...colors[scheme], track: TRACK[scheme] });
  const lines = all.map(
    ([name, value]) => `  <color name="widget_preview_${name}">${value}</color>`,
  );
  return `${HEAD}<resources>\n${lines.join('\n')}\n</resources>\n`;
};

const backgroundXml = `${HEAD}<shape ${ANDROID} android:shape="rectangle">
  <solid android:color="@color/widget_preview_back" />
  <corners android:radius="24dp" />
</shape>
`;

/** `HealthToday` → `health_today`, the way expo-widgets names a widget's own files. */
const resourceName = (name) => name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();

/**
 * Every file of the previews: its place under `res/` and what is in it.
 *
 * @param {string[]} names
 * @returns {Record<string, string>}
 */
function previewFiles(names) {
  const layouts = names.map((name) => {
    if (!previews[name]) throw new Error(`with-widget-previews has no preview for "${name}".`);
    return [`layout/${resourceName(name)}_preview.xml`, layoutXml(previews[name])];
  });
  return Object.fromEntries([
    ...layouts,
    ['drawable/widget_preview_background.xml', backgroundXml],
    ['values/widget_previews.xml', colorsXml('light')],
    ['values-night/widget_previews.xml', colorsXml('dark')],
  ]);
}

/** Has to be added before expo-widgets: of two plugins that write files, the last one added runs first. */
module.exports = function withWidgetPreviews(config, widgets) {
  return withDangerousMod(config, [
    'android',
    async (next) => {
      const res = path.join(next.modRequest.platformProjectRoot, 'app/src/main/res');
      const names = widgets.map(({ name }) => name);
      for (const [file, content] of Object.entries(previewFiles(names))) {
        fs.mkdirSync(path.dirname(path.join(res, file)), { recursive: true });
        fs.writeFileSync(path.join(res, file), content);
      }
      for (const name of names.map(resourceName)) {
        const info = path.join(res, `xml/${name}_info.xml`);
        const xml = await XML.readXMLAsync({ path: info });
        xml['appwidget-provider'].$['android:previewLayout'] = `@layout/${name}_preview`;
        await XML.writeXMLAsync({ path: info, xml });
      }
      return next;
    },
  ]);
};
module.exports.colors = colors;
module.exports.previewFiles = previewFiles;
module.exports.previews = previews;
