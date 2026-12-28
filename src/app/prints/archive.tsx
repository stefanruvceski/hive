import { Stack } from 'expo-router';

import { PrintsArchive } from '@/modules/prints/screens/archive';

export default function PrintsArchiveRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Archived prints', headerShown: false }} />
      <PrintsArchive />
    </>
  );
}
