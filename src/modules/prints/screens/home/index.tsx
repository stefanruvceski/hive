import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { Group, LinkRow } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { OverflowMenu, type OverflowMenuItem } from '@/components/ui/overflow-menu';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QueryGate } from '@/components/ui/query-gate';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';
import { canReachPrinters } from '@/lib/local-printer';

import { PrintList } from '../../components/print-list';
import { useListActions } from '../../components/use-list-actions';
import {
  type Printer,
  type PrintJob,
  useCancelPrint,
  useFollowPrints,
  usePrinters,
  usePrinterStatus,
  usePrintJobs,
} from '../../data/queries';
import { isGoing } from '../../domain/job-text';
import { printerStatusText } from '../../domain/status-text';

/** Prints' entry screen: the printer, a new print, and everything printed so far. */
export function PrintsHome() {
  const printers = usePrinters();
  const jobs = usePrintJobs();
  useFollowPrints(jobs.data?.some(isGoing) ?? false);
  return (
    <ModuleScreen
      id="prints"
      title="Prints"
      scrolls={false}
      trailing={<Tidy ended={jobs.data?.filter((job) => !isGoing(job)) ?? []} />}>
      <QueryGate queries={[printers, jobs]} id="prints">
        <PrintList
          prints={jobs.data}
          header={<Start printer={printers.data?.[0]} />}
          empty={
            <EmptyState
              title="Nothing in the list"
              description="What you print on your SELPHY shows up here. Archived prints are in the menu above."
              testID="prints-empty"
            />
          }
          under={(job) => <Cancel job={job} />}
          testID="prints-list"
        />
      </QueryGate>
    </ModuleScreen>
  );
}

/** What keeps the list short, and what it adds up to. */
function Tidy({ ended }: { ended: PrintJob[] }) {
  const { archive } = useListActions();
  const items: OverflowMenuItem[] = [
    {
      label: 'Archived prints',
      icon: { ios: 'archivebox', android: 'archive', web: 'archive' },
      onPress: () => router.push('/prints/archive'),
      testID: 'prints-archived',
    },
    {
      label: 'Print problems',
      icon: { ios: 'exclamationmark.triangle', android: 'warning', web: 'warning' },
      onPress: () => router.push('/prints/problems'),
      testID: 'prints-to-problems',
    },
  ];
  if (ended.length > 0) {
    items.unshift({
      label: 'Archive all finished',
      icon: { ios: 'checkmark.circle', android: 'done_all', web: 'done_all' },
      onPress: () => archive(ended.map(({ id }) => id)),
      testID: 'prints-archive-finished',
    });
  }
  return <OverflowMenu label="More actions" items={items} testID="prints-menu" />;
}

const openPrinter = () => router.push('/prints/printer');

function Start({ printer }: { printer: Printer | undefined }) {
  const status = usePrinterStatus(printer?.id);
  if (!canReachPrinters()) {
    return (
      <ThemedText type="body" themeColor="textSecondary" testID="prints-unsupported">
        Printing works only on Android for now.
      </ThemedText>
    );
  }
  if (!printer) {
    return (
      <Group title="Printer">
        <LinkRow title="Find your SELPHY" onPress={openPrinter} testID="prints-find-printer" />
      </Group>
    );
  }
  return (
    <View style={styles.start}>
      <Group title="Printer">
        <LinkRow
          title={printer.name}
          value="Change"
          onPress={openPrinter}
          testID="prints-printer"
        />
        <ThemedText
          type="footnote"
          themeColor={status.data?.problem ? 'danger' : 'textSecondary'}
          aria-live="polite"
          style={styles.status}
          testID="prints-status">
          {status.isError ? 'Could not read the printer.' : printerStatusText(status.data)}
        </ThemedText>
      </Group>
      <PrimaryButton
        label="Print a photo"
        onPress={() => router.push('/prints/edit')}
        testID="prints-new"
      />
    </View>
  );
}

function Cancel({ job }: { job: PrintJob }) {
  const cancel = useCancelPrint();
  if (job.status !== 'printing' || job.printerJobId === null) return null;
  const stop = () =>
    cancel.mutate(job, {
      onError: () =>
        showSnackbar({ message: 'Could not reach the printer to stop it.', tone: 'error' }),
    });
  return (
    <TextButton
      label="Cancel"
      align="start"
      onPress={stop}
      disabled={cancel.isPending}
      testID={`prints-cancel-${job.id}`}
    />
  );
}

const styles = StyleSheet.create({
  start: { gap: Spacing.three, paddingBottom: Spacing.three },
  status: { paddingBottom: Spacing.two },
});
