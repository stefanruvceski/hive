import { Stack, useLocalSearchParams } from 'expo-router';

import { SplitExpense } from '@/modules/split/screens/expense';

export default function SplitExpenseRoute() {
  const { groupId, id } = useLocalSearchParams<{ groupId?: string; id?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: id ? 'Edit expense' : 'New expense', headerShown: false }} />
      <SplitExpense groupId={groupId} id={id} />
    </>
  );
}
