import type { ConfigContext, ExpoConfig } from 'expo/config';

import logoDrawings from './assets/logo.json';

/**
 * App variants let the dev, preview and production builds be installed side by side
 * on the same device. Select with APP_VARIANT (set per EAS build profile in eas.json).
 * https://docs.expo.dev/build-reference/variants/
 */
type Variant = 'development' | 'preview' | 'production';

const variant: Variant = (process.env.APP_VARIANT as Variant) ?? 'development';

const config: Record<Variant, { name: string; bundleId: string; scheme: string }> = {
  development: { name: 'Hive (Dev)', bundleId: 'com.ruvceski.hive.dev', scheme: 'hive-dev' },
  preview: {
    name: 'Hive (Preview)',
    bundleId: 'com.ruvceski.hive.preview',
    scheme: 'hive-preview',
  },
  production: { name: 'Hive', bundleId: 'com.ruvceski.hive', scheme: 'hive' },
};

const { name, bundleId, scheme } = config[variant];

/**
 * Permissions libraries add to the manifest that Hive never uses (overlay, system settings, legacy
 * storage: files go through the system picker). The dev client keeps them for its tools.
 */
const blockedPermissions = [
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.WRITE_SETTINGS',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
];

/**
 * Packages whose classes are looked up at run time: by name from C++, or by their constructor
 * through reflection. R8 renames or strips what nothing in Java calls, and these libraries don't say
 * so themselves: without a rule only release builds break. Expo's own rule keeps the constructors of
 * `ExpoView`s only, and expo-gl's `GLView` is a plain `TextureView`, so Health closed the app at the
 * first 3D figure; expo-gl also calls `GLContext.flush` from C++ for every frame.
 */
const keptPackages = ['com.swmansion.worklets', 'expo.modules.gl'];

/** What the camera is for, for every plugin that writes it: the last one would win. */
const cameraReason = 'Hive uses the camera to scan loyalty card barcodes and receipt QR codes.';

const healthPermissions = [
  'android.permission.health.READ_STEPS',
  'android.permission.health.READ_SLEEP',
  'android.permission.health.READ_WEIGHT',
  'android.permission.health.READ_HEART_RATE_VARIABILITY',
  'android.permission.health.READ_RESTING_HEART_RATE',
  'android.permission.health.WRITE_EXERCISE',
];

/**
 * What Share → Hive takes: pictures for Prints, books for the shelf in Books. Downloads often come
 * without a type of their own (`octet-stream`), and Books looks into the file anyway.
 */
const sharedTypes = [
  'image/*',
  'application/epub+zip',
  'application/x-mobipocket-ebook',
  'application/vnd.amazon.ebook',
  'application/vnd.amazon.mobi8-ebook',
  'application/x-fictionbook+xml',
  'application/vnd.comicbook+zip',
  'application/x-cbz',
  'text/markdown',
  'text/html',
  'application/octet-stream',
];

/**
 * The home-screen widgets, drawn in src/modules/health/widgets/ and src/modules/feeder/widgets/. A
 * widget someone has placed is found by its name: never rename one.
 */
const homeWidgets = (
  [
    ['HealthToday', 'Today', 'Today’s workout, one tap away', 2, 2],
    ['HealthRings', 'Rings', 'How far today’s rings are', 3, 2],
    ['HealthWeek', 'Week', 'This week’s workouts and targets', 4, 2],
    ['HealthRecovery', 'Recovery', 'How ready you are to train', 2, 1],
    ['HealthWeight', 'Weight', 'Your weight and where it is going', 2, 1],
    ['FeederToday', 'Feeder: today', 'Today’s meals of the pet feeder', 4, 2],
    ['FeederFeed', 'Feeder: feed', 'Opens Hive to feed the cat', 2, 1],
    ['FeederNext', 'Feeder: coming meals', 'When the next meals come', 2, 2],
    ['FeederStatus', 'Feeder: status', 'How the feeder was when Hive looked', 2, 1],
  ] as const
).map(([widget, displayName, description, columns, rows]) => ({
  name: widget,
  displayName,
  description,
  android: {
    targetCellWidth: columns,
    targetCellHeight: rows,
    minWidth: 60 * columns,
    minHeight: 60 * rows,
    resizeMode: 'both' as const,
  },
}));

/** The logo at the launch, in dp: the usual one and, on Android 12 and up, the chosen one. */
const SPLASH_WIDTH = 108;

// Filled in by `eas init` (or copy from https://expo.dev/accounts/<owner>/projects/hive).
// Not secret — it only identifies the EAS project for builds and updates.
const EAS_PROJECT_ID = '95d9b519-c2b3-42f1-9ac0-2041d75c0e12';
const EAS_OWNER = 'stefanruvceski';

export default ({ config: base }: ConfigContext): ExpoConfig => ({
  ...base,
  name,
  slug: 'hive',
  owner: EAS_OWNER || undefined,
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme,
  userInterfaceStyle: 'automatic',
  // Fingerprint-based runtime version: EAS Update only targets builds with identical native code.
  // https://docs.expo.dev/eas-update/runtime-versions/#fingerprint-runtime-version-policy
  runtimeVersion: { policy: 'fingerprint' },
  updates: EAS_PROJECT_ID
    ? {
        url: `https://u.expo.dev/${EAS_PROJECT_ID}`,
        // Check on every launch but never wait for the network: the cached bundle starts at once
        // and a downloaded update applies on the next launch.
        checkAutomatically: 'ON_LOAD',
        fallbackToCacheTimeout: 0,
      }
    : undefined,
  ios: {
    bundleIdentifier: bundleId,
    supportsTablet: false,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: bundleId,
    adaptiveIcon: {
      // Under the background image; seen only where that can't be drawn.
      backgroundColor: '#0A0F1C',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    // React Native hears a predictive Back only on Android 16 and up (`ReactActivity.java`); with this
    // on, Back on Android 13–15 closed the app from every screen. Off, it works on all of them.
    predictiveBackGestureEnabled: false,
    // Hive's data stays on the phone unless the user exports it: no silent Android cloud backup
    // of hive.db (the in-app backup is the way to move data).
    allowBackup: false,
    blockedPermissions: variant === 'development' ? undefined : blockedPermissions,
    permissions: healthPermissions,
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    // Local reminders only: no push token, no APNs entitlement.
    [
      'expo-notifications',
      {
        enableRemoteNotifications: false,
        // Android draws the icon's shape in this color (Colors.light.accentStrong).
        icon: './assets/images/notification-icon.png',
        color: '#0F766E',
      },
    ],
    // App lock (Settings): Face ID needs its reason written in the native build.
    [
      'expo-local-authentication',
      { faceIDPermission: 'Hive uses Face ID to open the apps you chose to lock.' },
    ],
    // Wallet scans barcodes and receipt QR codes: camera only, no microphone.
    [
      'expo-camera',
      {
        cameraPermission: cameraReason,
        microphonePermission: false,
        recordAudioAndroid: false,
      },
    ],
    // Prints takes photos from the phone's own photo picker: no permission. The camera is Wallet's, so
    // never `cameraPermission: false` here: that removes it from the whole app.
    [
      'expo-image-picker',
      {
        photosPermission: 'Hive puts the photos you choose on the sheet you print.',
        cameraPermission: cameraReason,
        microphonePermission: false,
      },
    ],
    // Share → Hive opens photos in Prints and puts books on the shelf (src/app/+native-intent.ts).
    // Android only, like printing.
    [
      'expo-sharing',
      {
        android: {
          enabled: true,
          singleShareMimeTypes: sharedTypes,
          multipleShareMimeTypes: sharedTypes,
        },
      },
    ],
    // Keys and sign-ins of connected services (Health). No Face ID prompt: the app lock does that.
    ['expo-secure-store', { faceIDPermission: false }],
    // Health reads sleep, steps, HRV and weight from Health Connect, and writes strength workouts.
    'react-native-health-connect',
    ['./plugins/with-android-widgets.js', homeWidgets],
    // The icons to choose from in Settings, and the one from the start (`defaultLogo`).
    [
      './plugins/with-android-app-icons.js',
      { usual: 'comb', launchWidth: SPLASH_WIDTH, drawings: logoDrawings },
    ],
    // Heap and metaspace of Gradle: R8 needs more than the template's 2 GB for a release build.
    ['./plugins/with-gradle-memory.js', '-Xmx4g -XX:MaxMetaspaceSize=1g'],
    // expo-blur's Android library: only JitPack has it.
    ['./plugins/with-jitpack-libraries.js', ['com.github.Dimezis']],
    [
      'expo-splash-screen',
      {
        // The app's own background (Colors.light/dark.background), so launch blends into Home.
        backgroundColor: '#EEF2F5',
        image: './assets/images/splash-icon.png',
        imageWidth: SPLASH_WIDTH,
        dark: { backgroundColor: '#0A0F1C', image: './assets/images/splash-icon-dark.png' },
      },
    ],
    // Release builds: R8 shrinks and minifies the Java/Kotlin code and drops unused resources.
    [
      'expo-build-properties',
      {
        android: {
          // Health Connect needs Android 8.
          minSdkVersion: 26,
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          extraProguardRules: keptPackages
            .map((name) => `-keep class ${name}.** { *; }`)
            .join('\n'),
          // https only outside development (the dev client loads Metro over http on the LAN).
          usesCleartextTraffic: variant === 'development',
        },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    eas: EAS_PROJECT_ID ? { projectId: EAS_PROJECT_ID } : undefined,
    variant,
  },
});
