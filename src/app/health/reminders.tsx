import { Stack } from 'expo-router';

import { RemindersScreen } from '@/modules/health/screens/reminders';

export default function HealthRemindersRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Reminders', headerShown: false }} />
      <RemindersScreen />
    </>
  );
}
