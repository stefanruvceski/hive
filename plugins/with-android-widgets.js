// Home-screen widgets on Android only. The expo-widgets plugin always adds an iOS app extension too,
// which needs its own App Group and signing profile before any iOS build works; Hive has no iOS
// widgets, so everything the plugin does to iOS is put back as it was.
const withWidgets = require('expo-widgets/app.plugin').default;

const withWidgetPreviews = require('./with-widget-previews');

module.exports = function withAndroidWidgets(config, widgets) {
  const { ios, extra } = structuredClone({ ios: config.ios, extra: config.extra });
  const iosMods = config.mods?.ios && { ...config.mods.ios };
  const next = withWidgets(withWidgetPreviews(config, widgets), { enableAndroid: true, widgets });
  return { ...next, ios, extra, mods: { ...next.mods, ios: iosMods } };
};
