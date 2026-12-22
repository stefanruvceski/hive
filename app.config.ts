import type { ConfigContext, ExpoConfig } from 'expo/config';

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
    // TODO: restore './assets/expo.icon' (Icon Composer file) once it is copied from the original
    // repo; until then iOS falls back to the top-level `icon` PNG so builds don't fail.
    supportsTablet: false,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: bundleId,
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: true,
    // Hive's data stays on the phone unless the user exports it: no silent Android cloud backup
    // of hive.db (the in-app backup is the way to move data).
    allowBackup: false,
    blockedPermissions: variant === 'development' ? undefined : blockedPermissions,
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    // Local reminders only: no push token, no APNs entitlement.
    ['expo-notifications', { enableRemoteNotifications: false }],
    // App lock (Settings): Face ID needs its reason written in the native build.
    [
      'expo-local-authentication',
      { faceIDPermission: 'Hive uses Face ID to open the apps you chose to lock.' },
    ],
    // Wallet scans barcodes and receipt QR codes: camera only, no microphone.
    [
      'expo-camera',
      {
        cameraPermission:
          'Hive uses the camera to scan loyalty card barcodes and receipt QR codes.',
        microphonePermission: false,
        recordAudioAndroid: false,
      },
    ],
    [
      'expo-splash-screen',
      {
        // The app's own background (Colors.light/dark.background), so launch blends into Home.
        backgroundColor: '#EEF2F5',
        image: './assets/images/splash-icon.png',
        imageWidth: 76,
        dark: { backgroundColor: '#0A0F1C' },
      },
    ],
    // Release builds: R8 shrinks and minifies the Java/Kotlin code and drops unused resources.
    [
      'expo-build-properties',
      {
        android: {
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          // Worklets are looked up by name from native code; R8 must not rename or drop them.
          extraProguardRules: '-keep class com.swmansion.worklets.** { *; }',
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
