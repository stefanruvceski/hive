import { Stack } from 'expo-router';

import { WalletRunningLow } from '@/modules/wallet/screens/running-low';

export default function WalletRunningLowRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <WalletRunningLow />
    </>
  );
}
