import { Stack, useLocalSearchParams } from 'expo-router';

import { FeederHome } from '@/modules/feeder/screens/home';
import { firstParam } from '@/utils/route-params';

export default function FeederRoute() {
  // From Search, a shortcut or any link: it only fills in the amount. Nothing is fed by a link.
  const feed = firstParam(useLocalSearchParams().feed);
  const portions = feed !== undefined && /^\d{1,2}$/.test(feed) ? Number(feed) : null;
  return (
    <>
      <Stack.Screen options={{ title: 'Feeder', headerShown: false }} />
      <FeederHome key={feed ?? ''} feed={portions} />
    </>
  );
}
