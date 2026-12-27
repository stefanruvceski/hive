import { addRule } from './with-jitpack-libraries';

const generated = `allprojects {
  repositories {
    google()
    mavenCentral()
    maven { url 'https://www.jitpack.io' }
  }
}

apply plugin: "expo-root-project"
`;

test('asks for the listed libraries at JitPack only and leaves the rest as it was', () => {
  const next = addRule(generated, ['com.github.Dimezis', 'com.github.other']);

  expect(next.startsWith(generated.trimEnd())).toBe(true);
  const rule = next.slice(generated.trimEnd().length);
  expect(rule).toContain('exclusiveContent');
  expect(rule.match(/https?:[^']+/g)).toEqual(['https://www.jitpack.io']);
  expect(rule.match(/includeGroup '[^']+'/g)).toEqual([
    "includeGroup 'com.github.Dimezis'",
    "includeGroup 'com.github.other'",
  ]);
});

test('is added once when prebuild runs again on the same files', () => {
  const once = addRule(generated, ['com.github.Dimezis']);

  expect(addRule(once, ['com.github.Dimezis'])).toBe(once);
});
