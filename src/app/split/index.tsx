import { Stack } from 'expo-router';

import { SplitHome } from '@/modules/split/screens/home';

export default function SplitRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Split', headerShown: false }} />
      <SplitHome />
    </>
  );
}
