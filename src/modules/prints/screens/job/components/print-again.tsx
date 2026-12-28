import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Spacing } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { canReachPrinters } from '@/lib/local-printer';

import { Copies } from '../../../components/copies';
import {
  type PrintDetails,
  usePrintAgain,
  usePrinters,
  usePrinterStatus,
} from '../../../data/queries';
import { printerErrorText } from '../../../domain/errors';
import { papers } from '../../../domain/papers';

type Props = {
  print: PrintDetails;
  onError: (error: string | null) => void;
};

/** The same sheet once more. Its size is fixed, so it needs the paper it was made for. */
export function PrintAgain({ print, onError }: Props) {
  const printers = usePrinters().data;
  // The one it came out of, or the one used last when that was removed.
  const printer = print.printer ?? printers?.[0];
  const loaded = usePrinterStatus(printer?.id).data?.paper ?? null;
  const again = usePrintAgain();
  const guard = useSubmitGuard();
  const [copies, setCopies] = useState(1);
  if (!canReachPrinters()) return null;

  const submit = () => {
    if (!printer) return onError('Choose your printer first, on the Prints screen.');
    guard((release) => {
      onError(null);
      again.mutate(
        { job: print, printer, copies },
        {
          // To the list, where its progress is.
          onSuccess: () => router.dismissTo('/prints'),
          onError: (problem) => {
            release();
            onError(printerErrorText(problem));
          },
        },
      );
    });
  };

  return (
    <View style={styles.again}>
      <Copies copies={copies} onChange={setCopies} idPrefix="prints-job" />
      {loaded && loaded !== print.paper ? (
        <ThemedText type="footnote" themeColor="danger" testID="prints-job-other-paper">
          {`The printer has ${papers[loaded].label} loaded. This print needs ${papers[print.paper].label}.`}
        </ThemedText>
      ) : null}
      <PrimaryButton
        label={again.isPending ? 'Sending…' : 'Print again'}
        onPress={submit}
        disabled={again.isPending}
        testID="prints-job-again"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  again: { gap: Spacing.three },
});
