import { Stack, useLocalSearchParams } from 'expo-router';

import { WalletCardEdit } from '@/modules/wallet/screens/card-edit';
import { firstParam } from '@/utils/route-params';

export default function WalletCardEditRoute() {
  const params = useLocalSearchParams();
  const id = firstParam(params.id) ?? '';
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <WalletCardEdit id={id} />
    </>
  );
}
