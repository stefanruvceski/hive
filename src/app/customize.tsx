import { Stack, useLocalSearchParams } from 'expo-router';

import { Customize } from '@/screens/customize';
import { firstParam } from '@/utils/route-params';

export default function CustomizeRoute() {
  // Deep links are untrusted: `group` only picks which section to scroll to, and an id that no
  // group has is ignored.
  const params = useLocalSearchParams();
  const group = firstParam(params.group);
  return (
    <>
      <Stack.Screen options={{ title: 'Customize Home' }} />
      <Customize focusGroup={group} />
    </>
  );
}
