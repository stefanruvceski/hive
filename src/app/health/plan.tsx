import { Stack } from 'expo-router';

import { PlanScreen } from '@/modules/health/screens/plan';

export default function HealthPlanRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Plan', headerShown: false }} />
      <PlanScreen />
    </>
  );
}
