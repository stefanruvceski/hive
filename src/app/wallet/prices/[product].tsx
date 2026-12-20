import { Stack, useLocalSearchParams } from 'expo-router';

import { WalletProduct } from '@/modules/wallet/screens/product';
import { firstParam } from '@/utils/route-params';

export default function WalletProductRoute() {
  const params = useLocalSearchParams();
  const product = firstParam(params.product) ?? '';
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <WalletProduct productKey={product} />
    </>
  );
}
