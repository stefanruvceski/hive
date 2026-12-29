import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Group } from '@/components/ui/form-fields';
import { KeyValueRow } from '@/components/ui/key-value-row';
import { TextButton } from '@/components/ui/text-button';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';
import { goBack } from '@/utils/navigation';

import { PrintAgain } from './print-again';
import { OutcomeSheet } from '../../../components/outcome-sheet';
import { useListActions } from '../../../components/use-list-actions';
import { type PrintDetails, useSharePrint } from '../../../data/queries';
import { finishText, isGoing } from '../../../domain/job-text';
import { keptUntil } from '../../../domain/kept';
import { doubtLine, problemLine, settledLine, statusLabel } from '../../../domain/outcome';
import { pageFor, papers, visibleOf } from '../../../domain/papers';
import { localStamp, tookText } from '../../../domain/when';

/** The picture never takes more of the screen than this. */
const PICTURE_SHARE = 0.45;

type Props = {
  print: PrintDetails;
  onError: (error: string | null) => void;
};

export function Details({ print, onError }: Props) {
  const window = useWindowDimensions();
  const formatDate = useFormatDate();
  const share = useSharePrint();
  const { archive, putBack, remove } = useListActions();
  const [editing, setEditing] = useState(false);
  const { id, status, picture, printer, archivedAt } = print;
  const problem = problemLine(print);
  const doubt = doubtLine(print);
  const settled = settledLine(print);
  // When the user said how it ended, Hive had not seen the end itself.
  const took = settled ? null : tookText(print);
  const when = (moment: string | number) => formatDate(localStamp(moment));

  const rows: [label: string, value: string, name: string][] = [
    ['Paper', papers[print.paper].label, 'paper'],
    ['Edge', finishText[print.finish], 'finish'],
    ['Photos', String(print.photos), 'photos'],
    ['Copies', String(print.copies), 'copies-printed'],
    ['Printer', printer?.name ?? 'Removed', 'printer'],
    ['Sent', when(print.createdAt), 'sent'],
    ...(took ? ([['Took', took, 'took']] as [string, string, string][]) : []),
  ];

  return (
    <>
      {picture ? (
        <Image
          source={{ uri: picture }}
          contentFit="contain"
          style={{ height: pictureHeight(print, window) }}
          accessibilityLabel="The printed sheet"
          testID="prints-job-picture"
        />
      ) : null}
      <View>
        <ThemedText type="headline" aria-live="polite" testID="prints-job-status">
          {statusLabel(print)}
        </ThemedText>
        {problem ? (
          <ThemedText themeColor="danger" testID="prints-job-problem">
            {problem}
          </ThemedText>
        ) : null}
        {doubt ? (
          <ThemedText type="footnote" themeColor="textSecondary" testID="prints-job-doubt">
            {status === 'unknown' ? `${doubt} Look at the printer and say how it went.` : doubt}
          </ThemedText>
        ) : null}
        {settled ? (
          <ThemedText type="footnote" themeColor="textSecondary" testID="prints-job-settled">
            {settled}
          </ThemedText>
        ) : null}
        {/* While the photo is going out there is nothing to say yet. */}
        {status === 'sending' ? null : (
          <TextButton
            label="Edit status"
            align="start"
            onPress={() => setEditing(true)}
            testID="prints-job-edit-status"
          />
        )}
        <ThemedText type="footnote" themeColor="textSecondary" testID="prints-job-kept">
          {picture
            ? `The picture stays on this phone until ${formatDate(localStamp(keptUntil(print.createdAt)).slice(0, 10))}.`
            : 'The picture of this print is not on this phone, so it cannot be printed again.'}
        </ThemedText>
      </View>
      <OutcomeSheet print={print} open={editing} onClose={() => setEditing(false)} />
      {picture ? <PrintAgain print={print} onError={onError} /> : null}
      <View style={styles.actions}>
        {picture ? (
          <TextButton
            label="Share"
            onPress={() => {
              onError(null);
              share.mutate(id, {
                onError: () => onError('The picture could not be shared. Try again.'),
              });
            }}
            disabled={share.isPending}
            testID="prints-job-share"
          />
        ) : null}
        {isGoing(print) ? null : (
          <>
            <TextButton
              label={archivedAt ? 'Put back' : 'Archive'}
              onPress={() => (archivedAt ? putBack : archive)([id], goBack)}
              testID="prints-job-archive"
            />
            <TextButton
              label="Delete"
              destructive
              onPress={() => remove([id], goBack)}
              testID="prints-job-delete"
            />
          </>
        )}
      </View>
      <Group title="Details">
        {rows.map(([label, value, name]) => (
          <KeyValueRow key={name} label={label} value={value} testID={`prints-job-${name}`} />
        ))}
      </Group>
    </>
  );
}

/** As high as the sheet is at the width of the screen, so a wide one leaves no gap. */
function pictureHeight(
  { paper, finish, sideways }: PrintDetails,
  window: { width: number; height: number },
): number {
  const page = visibleOf(pageFor(paper, finish));
  const shape = sideways ? page.height / page.width : page.width / page.height;
  const width = Math.min(window.width, MaxContentWidth) - 2 * Layout.screenMargin;
  return Math.min(width / shape, window.height * PICTURE_SHARE);
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three },
});
