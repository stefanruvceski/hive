import { Card } from '../../../../components/card';
import { CoachText } from '../../../../components/coach-text';
import { useCoachNotes } from '../../../../data/health-queries';
import type { CoachKind } from '../../../../domain/coach';
import type { HealthData } from '../../../../domain/health-data';
import { openCoach } from '../../../links';

type Props = { data: HealthData; today: string; kind: CoachKind; date: string };

/** The coach's last word on the day or the week, or the way to ask for one. */
export function CoachCard({ kind, date }: Props) {
  const notes = useCoachNotes().data;
  if (!notes) return null;
  const note = notes.find((entry) => entry.kind === kind && entry.date === date);
  const title = kind === 'day' ? 'Morning check-in' : 'Coach on this week';
  return (
    <Card
      title={title}
      value={note ? undefined : 'Ask'}
      about={
        note
          ? undefined
          : kind === 'day'
            ? 'Yesterday reviewed, and advice for today.'
            : 'What went well, what to change, what next week needs.'
      }
      onPress={() => openCoach(kind, date)}
      testID={`health-coach-${kind}`}>
      {note ? <CoachText text={note.text} /> : null}
    </Card>
  );
}
