import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Group } from '@/components/ui/form-fields';
import { GlassButton } from '@/components/ui/glass-button';
import { LoadingState } from '@/components/ui/loading-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';
import { unlock } from '@/hooks/use-app-lock';
import { useOpenApps } from '@/hooks/use-open-apps';
import { useToday } from '@/hooks/use-today';
import { hiveModules } from '@/modules/registry';
import { addDays, findPatterns, mondayOf, type WeekLine, weekName } from '@/utils/week-report';

import { type Picked, SendWeek } from './components/send-week';
import { useWeekReports, type WeekApp } from './use-week-reports';

const reporting = hiveModules.filter((app): app is WeekApp => app.weekReport !== undefined);

/** One week across apps: what each says about it, what goes together, and a talk with Claude. */
export function YourWeek() {
  const today = useToday();
  const [weeksBack, setWeeksBack] = useState(0);
  // Each week has its own note; which apps are sent is one choice for all of them.
  const [notes, setNotes] = useState<Readonly<Record<string, string>>>({});
  const [picked, setPicked] = useState<Picked>({});
  const monday = addDays(mondayOf(today), -7 * weeksBack);
  const { open, shut, ready } = useOpenApps(reporting);
  const apps = ready ? open : [];
  const results = useWeekReports(apps, monday, today);

  const failed = results.find((result) => result.isError && result.data === undefined);
  const loading = !ready || results.some((result) => result.isPending);
  const reports = apps.flatMap((app, index) => {
    const report = results[index]?.data;
    return report ? [{ app, report }] : [];
  });
  const parts = reports.filter(({ report }) => report.lines.length > 0);
  const patterns = findPatterns(reports.map(({ app, report }) => ({ app: app.id, report })));
  const names = shut.map((app) => app.title).join(' and ');

  return (
    <ModuleScreen id="week" title="Your week">
      <View style={styles.week}>
        <GlassButton
          icon={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
          label="Week before"
          onPress={() => setWeeksBack((count) => count + 1)}
          testID="week-previous"
        />
        <ThemedText type="section" role="heading" style={styles.name} testID="week-name">
          {weekName(monday)}
        </ThemedText>
        <GlassButton
          icon={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
          label="Week after"
          disabled={weeksBack === 0}
          onPress={() => setWeeksBack((count) => count - 1)}
          testID="week-next"
        />
      </View>
      {ready && shut.length > 0 ? (
        <TextButton
          label={`Unlock ${names} to see it here too`}
          align="start"
          onPress={() => void unlock(`See ${names} in your week`)}
          testID="week-unlock"
        />
      ) : null}
      {failed ? (
        <ErrorState
          error={failed.error}
          onRetry={() => void failed.refetch()}
          testID="week-error"
        />
      ) : null}
      {parts.map(({ app, report }) => (
        <Group key={app.id} title={app.title}>
          {report.lines.map((line) => (
            <Line
              key={line.id}
              line={line}
              running={weeksBack === 0}
              testID={`week-${app.id}-${line.id}`}
            />
          ))}
        </Group>
      ))}
      {patterns.length > 0 ? (
        <Group title="What goes together">
          {patterns.map(({ id, text }) => (
            <ThemedText key={id} style={styles.pattern} testID={`week-pattern-${id}`}>
              {text}
            </ThemedText>
          ))}
          <ThemedText type="footnote">
            From the last 8 weeks. It shows what comes together, not what causes what.
          </ThemedText>
        </Group>
      ) : null}
      {parts.length > 0 ? (
        <SendWeek
          week={weekName(monday)}
          open={weeksBack === 0}
          parts={parts}
          picked={picked}
          onPick={setPicked}
          note={notes[monday] ?? ''}
          onNote={(note) => setNotes((now) => ({ ...now, [monday]: note }))}
        />
      ) : loading ? (
        <LoadingState testID="week-loading" />
      ) : failed ? null : (
        <EmptyState
          title="Nothing this week"
          description="Habits you mark, workouts and money you write down show up here together."
          testID="week-empty"
        />
      )}
    </ModuleScreen>
  );
}

function Line({ line, running, testID }: { line: WeekLine; running: boolean; testID: string }) {
  return (
    <View style={styles.line} accessible testID={testID}>
      <ThemedText themeColor="textSecondary" type="footnote">
        {line.label}
      </ThemedText>
      <ThemedText>{line.value}</ThemedText>
      {line.before === undefined ? null : (
        <ThemedText type="footnote">{`${running ? 'Whole week before' : 'Week before'}: ${line.before}`}</ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  name: { flex: 1, textAlign: 'center' },
  line: { paddingVertical: Spacing.two },
  pattern: { paddingVertical: Spacing.two },
});
