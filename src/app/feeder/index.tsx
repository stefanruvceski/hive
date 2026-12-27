import { router, Stack, useLocalSearchParams } from 'expo-router';

import { FeederHome } from '@/modules/feeder/screens/home';
import { firstParam } from '@/utils/route-params';

/** Taken out of the address once it was used, so the same widget or shortcut works again. */
const forget = () => router.setParams({ feed: '', skip: '' });

export default function FeederRoute() {
  // From a widget, Search, a shortcut or any other link: they open a question with the amount filled
  // in. Nothing is fed or skipped by a link.
  const params = useLocalSearchParams();
  const feed = firstParam(params.feed);
  const portions = feed !== undefined && /^\d{1,2}$/.test(feed) ? Number(feed) : null;
  return (
    <>
      <Stack.Screen options={{ title: 'Feeder', headerShown: false }} />
      <FeederHome feed={portions} skip={firstParam(params.skip) === '1'} onAsked={forget} />
    </>
  );
}
