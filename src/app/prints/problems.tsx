import { Stack } from 'expo-router';

import { PrintsProblems } from '@/modules/prints/screens/problems';

export default function PrintsProblemsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Print problems', headerShown: false }} />
      <PrintsProblems />
    </>
  );
}
