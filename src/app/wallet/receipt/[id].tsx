import { Stack, useLocalSearchParams } from 'expo-router';

import { WalletReceiptScreen } from '@/modules/wallet/screens/receipt';
import { firstParam } from '@/utils/route-params';

export default function WalletReceiptRoute() {
  const params = useLocalSearchParams();
  const id = firstParam(params.id) ?? '';
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <WalletReceiptScreen id={id} />
    </>
  );
}
