import { Stack } from 'expo-router';

import { SectionsScreen } from '@/modules/health/screens/sections';

export default function HealthSectionsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Sections', headerShown: false }} />
      <SectionsScreen />
    </>
  );
}
