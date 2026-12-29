import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { Group } from '@/components/ui/form-fields';
import { KeyValueRow } from '@/components/ui/key-value-row';
import { ModuleScreen } from '@/components/ui/module-screen';
import { QueryGate } from '@/components/ui/query-gate';
import { countLabel } from '@/utils/plural';

import { usePrintRecord } from '../../data/queries';
import type { Count, PrintRecord } from '../../domain/outcome';

/** What goes wrong with prints, the most common first. */
export function PrintsProblems() {
  const record = usePrintRecord();
  return (
    <ModuleScreen id="prints-problems" title="Print problems">
      <QueryGate queries={[record]} id="prints-problems">
        {record.data ? <Record record={record.data} /> : null}
      </QueryGate>
    </ModuleScreen>
  );
}

function Record({ record: { printed, ended, open, reasons, doubts } }: { record: PrintRecord }) {
  if (ended === 0 && open === 0) {
    return (
      <EmptyState
        title="Nothing to count yet"
        description="Once you have printed something, this shows how it went."
        testID="prints-problems-empty"
      />
    );
  }
  return (
    <>
      <Group>
        <ThemedText type="headline" testID="prints-problems-total">
          {ended === 0 ? 'No print has ended yet' : `${printed} of ${ended} came out`}
        </ThemedText>
        {open > 0 ? (
          <ThemedText type="footnote" themeColor="textSecondary" testID="prints-problems-open">
            {`${countLabel(open, 'more print')} without a result. Open one to say how it went.`}
          </ThemedText>
        ) : null}
      </Group>
      <Counts title="What went wrong" counts={reasons} idPrefix="prints-problems-reason" />
      <Counts title="When Hive did not know" counts={doubts} idPrefix="prints-problems-doubt" />
      <ThemedText type="footnote" themeColor="textSecondary">
        Archived prints count too, deleted ones do not.
      </ThemedText>
    </>
  );
}

function Counts({ title, counts, idPrefix }: { title: string; counts: Count[]; idPrefix: string }) {
  if (counts.length === 0) return null;
  return (
    <Group title={title}>
      {counts.map(({ name, label, count }) => (
        <KeyValueRow
          key={name}
          label={label}
          value={String(count)}
          testID={`${idPrefix}-${name}`}
        />
      ))}
    </Group>
  );
}
