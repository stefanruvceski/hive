import appConfig from '../app.config';

// Release builds rename Java classes (R8). A library whose C++ calls Java by name breaks only
// there, never in a development build, unless it has a rule (its own, or one in app.config.ts).
it('keeps the classes native code looks up by name', () => {
  const { plugins = [] } = appConfig({ config: {} } as Parameters<typeof appConfig>[0]);
  const build = plugins.find((plugin) => plugin[0] === 'expo-build-properties');
  const rules = JSON.stringify(build);
  for (const name of ['com.swmansion.worklets', 'expo.modules.gl']) {
    expect(rules).toContain(`-keep class ${name}.** { *; }`);
  }
});
