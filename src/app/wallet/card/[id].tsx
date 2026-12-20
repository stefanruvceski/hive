import { Stack, useLocalSearchParams } from 'expo-router';

import { WalletCardScreen } from '@/modules/wallet/screens/card';
import { firstParam } from '@/utils/route-params';

export default function WalletCardRoute() {
  const params = useLocalSearchParams();
  const id = firstParam(params.id) ?? '';
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <WalletCardScreen id={id} />
    </>
  );
}
