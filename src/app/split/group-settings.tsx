import { Stack, useLocalSearchParams } from 'expo-router';

import { SplitGroupSettings } from '@/modules/split/screens/group-settings';
import { firstParam } from '@/utils/route-params';

export default function SplitGroupSettingsRoute() {
  const params = useLocalSearchParams();
  const id = firstParam(params.id);
  return (
    <>
      <Stack.Screen options={{ title: id ? 'Group settings' : 'New group', headerShown: false }} />
      <SplitGroupSettings id={id} />
    </>
  );
}
