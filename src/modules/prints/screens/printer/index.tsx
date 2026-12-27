import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Field, Group, LinkRow } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { TextButton } from '@/components/ui/text-button';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import type { PrinterAddress } from '@/lib/local-printer';
import { goBack } from '@/utils/navigation';

import { useNearbyPrinters, useSavePrinter } from '../../data/queries';
import { parseAddress } from '../../domain/address';
import { printerErrorText } from '../../domain/errors';

/** Picks the printer: from those on this Wi-Fi, or by its address. */
export function PrintsPrinter() {
  const nearby = useNearbyPrinters();
  const save = useSavePrinter();
  const guard = useSubmitGuard();
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);

  const choose = (printer: PrinterAddress) =>
    guard((release) => {
      setError(null);
      save.mutate(printer, {
        onSuccess: () => goBack(),
        onError: (problem) => {
          release();
          setError(printerErrorText(problem));
        },
      });
    });

  const chooseTyped = () => {
    const typed = parseAddress(address);
    if (typed) choose(typed);
    else setError('Type an address on your Wi-Fi, like 192.168.1.20.');
  };

  return (
    <ModuleScreen id="prints-printer" title="Printer" error={error}>
      <Group title="On this Wi-Fi">
        {nearby.data?.map((printer) => (
          <LinkRow
            key={`${printer.host}:${printer.port}`}
            title={printer.name}
            value={printer.host}
            onPress={() => choose(printer)}
            testID={`prints-printer-${printer.host}`}
          />
        ))}
        <ThemedText
          type="footnote"
          themeColor="textSecondary"
          aria-live="polite"
          testID="prints-printer-search">
          {searchText(nearby)}
        </ThemedText>
        <TextButton
          label="Search again"
          align="start"
          onPress={() => void nearby.refetch()}
          disabled={nearby.isFetching}
          testID="prints-printer-again"
        />
      </Group>
      <Group title="By address">
        <Field
          label="Address"
          value={address}
          onChangeText={setAddress}
          onSubmitEditing={chooseTyped}
          placeholder="192.168.1.20"
          keyboardType="numbers-and-punctuation"
          autoCapitalize="none"
          autoCorrect={false}
          testID="prints-printer-address"
        />
        <TextButton
          label="Use this address"
          align="start"
          onPress={chooseTyped}
          disabled={save.isPending}
          testID="prints-printer-use"
        />
      </Group>
    </ModuleScreen>
  );
}

function searchText({ data, isFetching, isError }: ReturnType<typeof useNearbyPrinters>): string {
  if (isFetching) return 'Searching…';
  if (isError) return 'The search did not work. Try again, or type the address.';
  if (data?.length) return 'Tap your printer.';
  return 'No SELPHY found. Switch it on and wait a minute: it joins the Wi-Fi slowly.';
}
