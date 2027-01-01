import { type BarcodeType, CameraView, useCameraPermissions } from 'expo-camera';
import { useIsFocused } from 'expo-router';
import { useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Linking, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { GlassButton } from '@/components/ui/glass-button';
import { GlassSurface } from '@/components/ui/glass-surface';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { Wallpaper } from '@/components/ui/wallpaper';
import { BarcodeColors, Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { tapHaptic } from '@/lib/haptics';

type Props = {
  /** Prefix of every testID. */
  id: string;
  /** Only these codes are read. */
  barcodeTypes: readonly BarcodeType[];
  onScanned: (data: string, type: string) => void;
  onClose: () => void;
  closeLabel: string;
  /** What to point the camera at. */
  hint: string;
  /** Width by height of the window the code belongs in. */
  aspect: number;
  /** A picture on the phone can be read instead. */
  photo?: { pick: () => void; busy: boolean; problem: string | null };
};

/** The same code read again within this time is the same scan, not a new one. */
const REPEAT_MS = 1500;

const subscribeAppState = (onChange: () => void) => {
  const subscription = AppState.addEventListener('change', onChange);
  return () => subscription.remove();
};
// Paused only when the app is known to be away (`currentState` can be unknown at start).
const appIsActive = () =>
  AppState.currentState !== 'background' && AppState.currentState !== 'inactive';

/**
 * The camera over the whole screen, for reading a code. Without permission the user can still close
 * it, or pick a picture where the screen offers that. The camera runs only while the screen is
 * focused, the app is in front and no picture is being read, and a code is reported once even though
 * the scanner reads it on every frame.
 */
export function CodeScanner(props: Props) {
  return (
    <Modal
      visible
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={props.onClose}>
      <Scanner {...props} />
    </Modal>
  );
}

function Scanner({ id, barcodeTypes, onScanned, onClose, closeLabel, hint, aspect, photo }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const focused = useIsFocused();
  const active = useSyncExternalStore(subscribeAppState, appIsActive);
  const insets = useSafeAreaInsets();
  const [torch, setTorch] = useState(false);
  const last = useRef<{ data: string; at: number } | null>(null);

  const report = (data: string, type: string) => {
    const now = Date.now();
    if (last.current && last.current.data === data && now - last.current.at < REPEAT_MS) return;
    last.current = { data, at: now };
    tapHaptic();
    onScanned(data, type);
  };

  const problem = photo?.problem ?? null;
  const reading = photo?.busy ? 'Reading the photo…' : null;
  const note = { role: problem ? 'alert' : 'status', text: problem ?? reading } as const;

  const edges = {
    paddingTop: insets.top + Spacing.three,
    paddingBottom: insets.bottom + Spacing.three,
  };
  const close = <PrimaryButton label={closeLabel} onPress={onClose} testID={`${id}-close`} />;

  if (!permission) return <View style={styles.camera} testID={`${id}-loading`} />;

  if (!permission.granted) {
    const canAsk = permission.canAskAgain;
    return (
      <Wallpaper style={styles.fill} testID={`${id}-denied`}>
        <View style={[styles.denied, edges]}>
          <ThemedText role="alert" style={styles.text}>
            {canAsk
              ? 'Hive needs the camera to scan.'
              : 'Camera access is off. Turn it on in Settings.'}
          </ThemedText>
          <PrimaryButton
            label={canAsk ? 'Allow camera' : 'Open Settings'}
            onPress={() => (canAsk ? void requestPermission() : void Linking.openSettings())}
            testID={canAsk ? `${id}-allow` : `${id}-settings`}
          />
          {photo ? (
            <TextButton
              label="Choose a photo"
              disabled={photo.busy}
              onPress={photo.pick}
              testID={`${id}-photo`}
            />
          ) : null}
          {note.text ? (
            <ThemedText role={note.role} style={styles.text} testID={`${id}-note`}>
              {note.text}
            </ThemedText>
          ) : null}
          {close}
        </View>
      </Wallpaper>
    );
  }

  return (
    <View style={styles.camera} testID={id}>
      {focused && active && !photo?.busy ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: [...barcodeTypes] }}
          // `raw` is Android's code as it is; there `data` is the text made for people.
          onBarcodeScanned={({ data, raw, type }) => report(raw ?? data, type)}
        />
      ) : (
        <View style={StyleSheet.absoluteFill} testID={`${id}-paused`} />
      )}
      <View style={[styles.controls, edges]} pointerEvents="box-none">
        <View style={styles.top}>
          {photo ? (
            <GlassButton
              icon={{ ios: 'photo', android: 'image', web: 'image' }}
              label="Choose a photo"
              disabled={photo.busy}
              onPress={photo.pick}
              testID={`${id}-photo`}
            />
          ) : (
            <View />
          )}
          <GlassButton
            icon={
              torch
                ? { ios: 'flashlight.on.fill', android: 'flashlight_on', web: 'flashlight_on' }
                : { ios: 'flashlight.off.fill', android: 'flashlight_off', web: 'flashlight_off' }
            }
            label={torch ? 'Turn the light off' : 'Turn the light on'}
            onPress={() => setTorch((on) => !on)}
            testID={`${id}-torch`}
          />
        </View>
        <View style={[styles.window, { aspectRatio: aspect }]} pointerEvents="none" />
        <View style={styles.bottom}>
          <GlassSurface kind="bar" radius={Layout.radius.row} style={styles.hint}>
            <ThemedText
              role={note.text ? note.role : undefined}
              style={styles.text}
              testID={`${id}-note`}>
              {note.text ?? hint}
            </ThemedText>
          </GlassSurface>
          {close}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  camera: { flex: 1, backgroundColor: BarcodeColors.ink },
  denied: {
    flex: 1,
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Layout.screenMargin,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  controls: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: Layout.screenMargin,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  top: { flexDirection: 'row', justifyContent: 'space-between' },
  window: {
    width: '100%',
    borderRadius: Layout.radius.row,
    borderWidth: 2,
    borderColor: BarcodeColors.paper,
  },
  bottom: { gap: Spacing.three },
  hint: { padding: Spacing.three },
  text: { textAlign: 'center' },
});
