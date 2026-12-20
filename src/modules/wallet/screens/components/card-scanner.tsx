import { type BarcodeType, CameraView, useCameraPermissions } from 'expo-camera';
import { useIsFocused } from 'expo-router';
import { useRef, useSyncExternalStore } from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Layout, Spacing } from '@/constants/theme';

import { CARD_ASPECT } from './card-face';
import { type CardFormat, fromScanner, scannerTypes } from '../../domain/card-format';

type Props = {
  /** Only these codes are read; all card types by default, `['qr']` for a receipt. */
  barcodeTypes?: readonly BarcodeType[];
  onScanned: (data: string, format: CardFormat | null) => void;
  onClose: () => void;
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
 * The camera for scanning a card. Without permission the user can still type the number. The
 * camera runs only while the screen is focused and the app is in front, and a code is reported
 * once even though the scanner reads it on every frame.
 */
export function CardScanner({ barcodeTypes = scannerTypes, onScanned, onClose }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const focused = useIsFocused();
  const active = useSyncExternalStore(subscribeAppState, appIsActive);
  const last = useRef<{ data: string; at: number } | null>(null);

  const report = (data: string, type: string) => {
    const now = Date.now();
    if (last.current && last.current.data === data && now - last.current.at < REPEAT_MS) return;
    last.current = { data, at: now };
    onScanned(data, fromScanner(type));
  };

  if (!permission) return <View style={styles.box} testID="wallet-scanner-loading" />;

  if (!permission.granted) {
    const canAsk = permission.canAskAgain;
    return (
      <View style={styles.box} testID="wallet-scanner-denied">
        <ThemedText role="alert" style={styles.text}>
          {canAsk
            ? 'Hive needs the camera to scan. You can also type it in.'
            : 'Camera access is off. Turn it on in Settings, or type it in.'}
        </ThemedText>
        <PrimaryButton
          label={canAsk ? 'Allow camera' : 'Open Settings'}
          onPress={() => (canAsk ? void requestPermission() : void Linking.openSettings())}
          testID={canAsk ? 'wallet-scanner-allow' : 'wallet-scanner-settings'}
        />
        <PrimaryButton label="Type it in" onPress={onClose} testID="wallet-scanner-close" />
      </View>
    );
  }

  return (
    <View style={styles.box} testID="wallet-scanner">
      {focused && active ? (
        <CameraView
          style={styles.camera}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: [...barcodeTypes] }}
          onBarcodeScanned={({ data, type }) => report(data, type)}
        />
      ) : (
        <View style={styles.camera} testID="wallet-scanner-paused" />
      )}
      <PrimaryButton label="Type it in" onPress={onClose} testID="wallet-scanner-close" />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: Spacing.three, alignItems: 'stretch' },
  camera: {
    width: '100%',
    aspectRatio: CARD_ASPECT,
    borderRadius: Layout.radius.row,
    overflow: 'hidden',
  },
  text: { textAlign: 'center' },
});
