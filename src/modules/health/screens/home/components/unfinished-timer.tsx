import { PrimaryButton } from '@/components/ui/primary-button';
import { countLabel } from '@/utils/plural';

import { Card } from '../../../components/card';
import { useUnfinishedTimers } from '../../../data/timer-queries';
import { openTimer } from '../../links';

/** The way back into a workout against the clock that the phone closed the app on. */
export function UnfinishedTimer() {
  const [newest] = useUnfinishedTimers();
  if (!newest) return null;
  return (
    <Card
      title={newest.workout.title}
      value="Not finished"
      about={`${countLabel(newest.sets, 'set')} done before the app was closed.`}
      testID="health-unfinished">
      <PrimaryButton
        label="Continue"
        onPress={() => openTimer(newest.workout.id)}
        testID="health-unfinished-open"
      />
    </Card>
  );
}
