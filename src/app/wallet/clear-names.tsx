import { Stack } from 'expo-router';

import { WalletClearNames } from '@/modules/wallet/screens/clear-names';

export default function WalletClearNamesRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Clear names', headerShown: false }} />
      <WalletClearNames />
    </>
  );
}
