import appConfig from '../app.config';

// React Native 0.88 registers its Back callback only on Android 16 and up (ReactActivity.java). An
// app that opts into predictive back is closed by Back on Android 13–15, from any screen. Turn it on
// again only after trying Back in a build on Android 15.
it('stays out of predictive back, which closes the app on Android 13–15', () => {
  const { android } = appConfig({ config: {} } as Parameters<typeof appConfig>[0]);
  expect(android?.predictiveBackGestureEnabled).toBe(false);
});
