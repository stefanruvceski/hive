import { Stack } from 'expo-router';

import { Licenses } from '@/screens/licenses';

export default function LicensesRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Licences', headerShown: false }} />
      <Licenses />
    </>
  );
}
