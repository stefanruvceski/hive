import { Stack } from 'expo-router';

import { BooksTodos } from '@/modules/books/screens/todos';

export default function BooksTodosRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'To-dos', headerShown: false }} />
      <BooksTodos />
    </>
  );
}
