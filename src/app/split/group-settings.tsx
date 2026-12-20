import { Stack, useLocalSearchParams } from 'expo-router';

import { SplitGroupSettings } from '@/modules/split/screens/group-settings';

export default function SplitGroupSettingsRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: id ? 'Group settings' : 'New group', headerShown: false }} />
      <SplitGroupSettings id={id} />
    </>
  );
}
