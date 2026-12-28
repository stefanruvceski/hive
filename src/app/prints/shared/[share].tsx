import { Stack, useLocalSearchParams } from 'expo-router';

import { PrintsEdit } from '@/modules/prints/screens/edit';
import { firstParam } from '@/utils/route-params';

export default function PrintsSharedRoute() {
  const params = useLocalSearchParams();
  return (
    <>
      <Stack.Screen options={{ title: 'Print a photo', headerShown: false }} />
      <PrintsEdit share={firstParam(params.share)} />
    </>
  );
}
