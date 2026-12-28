// More memory for Android builds. Expo's template gives Gradle 2 GB, and a release build runs out of it:
// "R8: java.lang.OutOfMemoryError" (the preview APK of #135). expo-build-properties has no option for it.
const { withGradleProperties } = require('expo/config-plugins');

const KEY = 'org.gradle.jvmargs';

/** Replaces the line if it is there: Gradle takes only one. */
const withMemory = (properties, value) => [
  ...properties.filter((item) => item.type !== 'property' || item.key !== KEY),
  { type: 'property', key: KEY, value },
];

module.exports = function withGradleMemory(config, value) {
  return withGradleProperties(config, (next) => {
    next.modResults = withMemory(next.modResults, value);
    return next;
  });
};
module.exports.withMemory = withMemory;
