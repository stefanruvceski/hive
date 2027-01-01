import { Stack } from 'expo-router';

import { FigurineScreen } from '@/modules/health/screens/figurine';

export default function HealthFigurineRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Figurine', headerShown: false }} />
      <FigurineScreen />
    </>
  );
}
