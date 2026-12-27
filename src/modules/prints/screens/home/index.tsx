import { router } from 'expo-router';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkRow, Group } from '@/components/ui/form-fields';
import { GlassSurface } from '@/components/ui/glass-surface';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QueryGate } from '@/components/ui/query-gate';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { canReachPrinters } from '@/lib/local-printer';
import { formatDate } from '@/utils/format-date';

import {
  type Printer,
  type PrintJob,
  useCancelPrint,
  useFollowPrints,
  usePrinters,
  usePrinterStatus,
  usePrintJobs,
} from '../../data/queries';
import { storedProblemText } from '../../domain/errors';
import { orderText, statusText } from '../../domain/job-text';
import { printerStatusText } from '../../domain/status-text';

/** Prints' entry screen: the printer, a new print, and everything printed so far. */
export function PrintsHome() {
  const insets = useSafeAreaInsets();
  const printers = usePrinters();
  const jobs = usePrintJobs();
  useFollowPrints(jobs.data?.some(isGoing) ?? false);
  return (
    <ModuleScreen id="prints" title="Prints" scrolls={false}>
      <QueryGate queries={[printers, jobs]} id="prints">
        <FlatList
          data={jobs.data}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + Spacing.five }]}
          ListHeaderComponent={<Start printer={printers.data?.[0]} />}
          ListEmptyComponent={
            <EmptyState
              title="No prints yet"
              description="Photos you print on your SELPHY show up here."
              testID="prints-empty"
            />
          }
          testID="prints-list"
        />
      </QueryGate>
    </ModuleScreen>
  );
}

const isGoing = ({ status }: PrintJob) => status === 'sending' || status === 'printing';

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

const keyExtractor = (item: PrintJob) => item.id;
const renderItem = ({ item }: { item: PrintJob }) => <JobRow job={item} />;

function JobRow({ job }: { job: PrintJob }) {
  const cancel = useCancelPrint();
  const stop = () =>
    cancel.mutate(job, {
      onError: () =>
        showSnackbar({ message: 'Could not reach the printer to stop it.', tone: 'error' }),
    });
  return (
    // No blur: one per row of a scrolling list costs frames.
    <GlassSurface
      kind="glass"
      blur={false}
      radius={Layout.radius.row}
      style={styles.row}
      testID={`prints-job-${job.id}`}>
      <ThemedText aria-live={isGoing(job) ? 'polite' : undefined}>
        {statusText[job.status]}
      </ThemedText>
      <ThemedText type="footnote" themeColor="textSecondary">
        {`${orderText(job)} · ${formatDate(job.createdAt)}`}
      </ThemedText>
      {job.problem ? (
        <ThemedText type="footnote" themeColor="danger">
          {storedProblemText(job.problem)}
        </ThemedText>
      ) : null}
      {job.status === 'unknown' ? (
        <ThemedText type="footnote" themeColor="textSecondary">
          The connection was lost, so Hive does not know whether it was printed.
        </ThemedText>
      ) : null}
      {job.status === 'printing' && job.printerJobId !== null ? (
        <TextButton
          label="Cancel"
          align="start"
          onPress={stop}
          disabled={cancel.isPending}
          testID={`prints-cancel-${job.id}`}
        />
      ) : null}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  list: {
    flexGrow: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
    gap: Spacing.two,
  },
  start: { gap: Spacing.three, paddingBottom: Spacing.three },
  status: { paddingBottom: Spacing.two },
  row: { padding: Spacing.three },
});
