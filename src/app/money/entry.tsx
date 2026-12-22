import { Stack, useLocalSearchParams } from 'expo-router';

import { MoneyEntry } from '@/modules/money/screens/entry';
import { firstParam } from '@/utils/route-params';

export default function MoneyEntryRoute() {
  const params = useLocalSearchParams();
  const id = firstParam(params.id);
  return (
    <>
      <Stack.Screen options={{ title: id ? 'Edit entry' : 'New entry', headerShown: false }} />
      <MoneyEntry
        id={id}
        copy={firstParam(params.copy)}
        date={firstParam(params.date)}
        from={firstParam(params.from)}
      />
    </>
  );
}
