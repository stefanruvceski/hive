import { Stack } from 'expo-router';

import { PrintsEdit } from '@/modules/prints/screens/edit';

export default function PrintsEditRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Print a photo', headerShown: false }} />
      <PrintsEdit />
    </>
  );
}
