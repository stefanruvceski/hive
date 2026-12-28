import { Stack, useLocalSearchParams } from 'expo-router';

import { PrintsJob } from '@/modules/prints/screens/job';
import { firstParam } from '@/utils/route-params';

export default function PrintsJobRoute() {
  const params = useLocalSearchParams();
  return (
    <>
      <Stack.Screen options={{ title: 'Print', headerShown: false }} />
      <PrintsJob id={firstParam(params.id) ?? ''} />
    </>
  );
}
