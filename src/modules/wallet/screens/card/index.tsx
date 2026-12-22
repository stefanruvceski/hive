import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { GlassButton } from '@/components/ui/glass-button';
import { LoadingState } from '@/components/ui/loading-state';
import { OverflowMenu } from '@/components/ui/overflow-menu';
import { PrimaryButton } from '@/components/ui/primary-button';
import { useThemeName } from '@/hooks/use-theme';
import { goBack } from '@/utils/navigation';

import { useFullBrightness } from './use-full-brightness';
import { rememberDeletedCard } from '../../data/deleted-card';
import {
  topCard,
  useCard,
  useDeleteCard,
  useOpenCard,
  usePinCard,
  type WalletCard,
} from '../../data/queries';
import { encode, readable, spaced, trueFormat } from '../../domain/barcodes';
import { cardLook } from '../../domain/card-brands';
import { cardColor } from '../../domain/card-colors';
import { type CardFormat, isCardFormat } from '../../domain/card-format';
import { BarcodeView, FullScreenCode } from '../components/barcode-view';
import { CardFace } from '../components/card-face';
import { WalletScreen } from '../components/wallet-screen';

/** A card at the till: the code large on white, the number under it, full brightness. */
export function WalletCardScreen({ id }: { id: string }) {
  const { data, error, isError, refetch } = useCard(id);

  if (data) {
    // The shortcut to the first card opens that card's own screen, which stays on it even when
    // unpinning it here would make another one the first.
    if (id === topCard) {
      return <Redirect href={{ pathname: '/wallet/card/[id]', params: { id: data.id } }} />;
    }
    return <CardAtTill card={data} />;
  }
  return (
    <WalletScreen id="wallet-card" title="Card">
      {isError ? (
        <ErrorState error={error} onRetry={() => void refetch()} testID="wallet-card-error" />
      ) : data === null ? (
        id === topCard ? (
          <EmptyState
            title="No cards yet"
            action={
              <PrimaryButton
                label="Add card"
                onPress={() => router.replace('/wallet/card-new')}
                testID="wallet-card-add"
              />
            }
            testID="wallet-card-none"
          />
        ) : (
          <EmptyState title="Card not found" testID="wallet-card-missing" />
        )
      ) : (
        <LoadingState testID="wallet-card-loading" />
      )}
    </WalletScreen>
  );
}

function CardAtTill({ card }: { card: WalletCard }) {
  const { id, name, number, note, pinned } = card;
  useFullBrightness();
  const scheme = useThemeName();
  const open = useOpenCard();
  const pin = usePinCard();
  const remove = useDeleteCard();
  const [fullScreen, setFullScreen] = useState(false);

  // Opening a card counts as a use, once per visit.
  const counted = useRef(false);
  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    open.mutate(id);
  }, [id, open]);

  const confirmDelete = () =>
    Alert.alert(`Delete ${name}?`, 'You can undo this right after.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          remove.mutate(id, {
            onSuccess: (row) => {
              rememberDeletedCard(row);
              goBack();
            },
            onError: () => Alert.alert('Could not delete', 'Nothing was removed. Try again.'),
          }),
      },
    ]);

  const saved: CardFormat = isCardFormat(card.format) ? card.format : 'CODE_128';
  const format = trueFormat(number, saved);
  const drawn = encode(number, format) !== null;
  return (
    <WalletScreen
      id="wallet-card"
      title={name}
      trailing={
        <>
          <GlassButton
            icon={{
              ios: 'qrcode.viewfinder',
              android: 'qr_code_scanner',
              web: 'qr_code_scanner',
            }}
            label="Scan a receipt"
            onPress={() =>
              router.push({ pathname: '/wallet', params: { tab: 'receipts', scan: '1' } })
            }
            testID="wallet-card-scan-receipt"
          />
          <OverflowMenu
            label="More actions"
            items={[
              {
                label: pinned ? 'Unpin' : 'Pin to top',
                icon: pinned
                  ? { ios: 'star.slash', android: 'star_border', web: 'star_border' }
                  : { ios: 'star', android: 'star', web: 'star' },
                onPress: () => pin.mutate({ id, pinned: !pinned }),
                testID: 'wallet-card-pin',
              },
              {
                label: 'Edit',
                icon: { ios: 'pencil', android: 'edit', web: 'edit' },
                onPress: () => router.push({ pathname: '/wallet/card-edit/[id]', params: { id } }),
                testID: 'wallet-card-edit',
              },
              {
                label: 'Delete',
                icon: { ios: 'trash', android: 'delete', web: 'delete' },
                destructive: true,
                onPress: confirmDelete,
                testID: 'wallet-card-delete',
              },
            ]}
            testID="wallet-card-menu"
          />
        </>
      }>
      {/* The code comes first: it is what the card is opened for. */}
      <Pressable
        role="button"
        aria-label="Show the code full screen"
        aria-disabled={!drawn}
        disabled={!drawn}
        onPress={() => setFullScreen(true)}
        testID="wallet-card-enlarge">
        <BarcodeView number={number} format={format} testID="wallet-card-barcode" />
      </Pressable>
      {readable(number) ? (
        <ThemedText type="number" selectable style={styles.number} testID="wallet-card-number-text">
          {spaced(number, format)}
        </ThemedText>
      ) : null}
      {drawn ? (
        <ThemedText type="hint" style={styles.number}>
          Tap the code to show it full screen.
        </ThemedText>
      ) : null}
      <View style={styles.face}>
        <CardFace
          name={name}
          look={cardLook(name, cardColor(card.color, scheme))}
          testID="wallet-card-face"
        />
      </View>
      {note ? (
        <ThemedText type="hint" selectable>
          {note}
        </ThemedText>
      ) : null}
      {fullScreen ? (
        <FullScreenCode number={number} format={format} onClose={() => setFullScreen(false)} />
      ) : null}
    </WalletScreen>
  );
}

const styles = StyleSheet.create({
  number: { textAlign: 'center' },
  // Only to recognise the card by: the code above it needs the room.
  face: { width: '55%', alignSelf: 'center' },
});
