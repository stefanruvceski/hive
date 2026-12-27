import { Stack } from 'expo-router';

import { PrintsHome } from '@/modules/prints/screens/home';

export default function PrintsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Prints', headerShown: false }} />
      <PrintsHome />
    </>
  );
}
