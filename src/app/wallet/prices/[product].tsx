import { Stack, useLocalSearchParams } from 'expo-router';

import { WalletProduct } from '@/modules/wallet/screens/product';
import { firstParam } from '@/utils/route-params';

export default function WalletProductRoute() {
  const params = useLocalSearchParams();
  const product = firstParam(params.product) ?? '';
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      {/* Keyed: another product on the same screen starts without a half-typed name. */}
      <WalletProduct key={product} productKey={product} />
    </>
  );
}
