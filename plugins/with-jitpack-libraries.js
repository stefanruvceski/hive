// Libraries that exist only on JitPack. Gradle asks every repository in turn, and Maven Central comes
// before JitPack. Maven Central answers cloud servers "429 Too Many Requests" instead of "not here",
// which ends the build (expo-blur's BlurView, 2026-12-27). So these are asked for at JitPack only.
//
// Listed one by one: other `com.github.…` libraries, such as Glide, are on Maven Central.
const { withProjectBuildGradle } = require('expo/config-plugins');

const MARK = '// with-jitpack-libraries';

/** `contents` of android/build.gradle with the rule at its end, once. */
function addRule(contents, groups) {
  if (contents.includes(MARK)) return contents;
  return `${contents.trimEnd()}

${MARK}
allprojects {
  repositories {
    exclusiveContent {
      forRepository {
        maven { url 'https://www.jitpack.io' }
      }
      filter {
${groups.map((group) => `        includeGroup '${group}'`).join('\n')}
      }
    }
  }
}
`;
}

module.exports = function withJitpackLibraries(config, groups) {
  return withProjectBuildGradle(config, (gradle) => {
    if (gradle.modResults.language !== 'groovy') {
      throw new Error('with-jitpack-libraries expects a Groovy android/build.gradle.');
    }
    gradle.modResults.contents = addRule(gradle.modResults.contents, groups);
    return gradle;
  });
};
module.exports.addRule = addRule;
