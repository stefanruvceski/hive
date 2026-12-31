import { Stack, useLocalSearchParams } from 'expo-router';

import { BooksSend } from '@/modules/books/screens/send';
import { firstParam } from '@/utils/route-params';

export default function BooksSendRoute() {
  const params = useLocalSearchParams();
  return (
    <>
      <Stack.Screen options={{ title: 'Send to the Picco', headerShown: false }} />
      <BooksSend id={firstParam(params.id) ?? ''} />
    </>
  );
}
