import { Stack, useLocalSearchParams } from 'expo-router';

import { MoneyRate } from '@/modules/money/screens/rate';
import { firstParam } from '@/utils/route-params';

export default function MoneyRateRoute() {
  const params = useLocalSearchParams();
  const currency = firstParam(params.currency);
  const date = firstParam(params.date);
  const rate = Number(firstParam(params.rate));
  const edit = currency && date && Number.isFinite(rate) ? { currency, date, rate } : undefined;
  return (
    <>
      <Stack.Screen options={{ title: edit ? 'Edit rate' : 'New rate', headerShown: false }} />
      <MoneyRate key={edit ? `${edit.currency}-${edit.date}` : 'new'} edit={edit} />
    </>
  );
}
