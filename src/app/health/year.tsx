import { Stack } from 'expo-router';

import { YearScreen } from '@/modules/health/screens/year';

export default function HealthYearRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Year in review', headerShown: false }} />
      <YearScreen />
    </>
  );
}
