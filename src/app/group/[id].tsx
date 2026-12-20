import { Stack, useLocalSearchParams } from 'expo-router';

import { GroupFolder } from '@/screens/group-folder';
import { firstParam } from '@/utils/route-params';

export default function GroupFolderRoute() {
  // Deep links are untrusted: anything but a single id string shows the folder's "nothing here" state.
  const params = useLocalSearchParams();
  const id = firstParam(params.id) ?? '';
  return (
    <>
      <Stack.Screen options={{ title: 'Group' }} />
      <GroupFolder groupId={id} />
    </>
  );
}
