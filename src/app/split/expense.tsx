import { Stack, useLocalSearchParams } from 'expo-router';

import { SplitExpense } from '@/modules/split/screens/expense';
import { firstParam } from '@/utils/route-params';

export default function SplitExpenseRoute() {
  const params = useLocalSearchParams();
  const groupId = firstParam(params.groupId);
  const id = firstParam(params.id);
  return (
    <>
      <Stack.Screen options={{ title: id ? 'Edit expense' : 'New expense', headerShown: false }} />
      <SplitExpense groupId={groupId} id={id} from={firstParam(params.from)} />
    </>
  );
}
