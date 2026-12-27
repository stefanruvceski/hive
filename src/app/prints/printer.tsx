import { Stack } from 'expo-router';

import { PrintsPrinter } from '@/modules/prints/screens/printer';

export default function PrintsPrinterRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Printer', headerShown: false }} />
      <PrintsPrinter />
    </>
  );
}
