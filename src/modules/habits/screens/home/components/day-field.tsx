import { useState } from 'react';
import { View } from 'react-native';

import { DateField } from '@/components/ui/date-field';
import { Chips } from '@/components/ui/form-fields';

import { addDays } from '../../../domain/schedule';

type Choice = 'today' | 'tomorrow' | 'other';

const options = [
  { value: 'today', label: 'Today' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'other', label: 'Another day' },
] as const;

type Props = {
  /** The day the to-do is for (`YYYY-MM-DD`). */
  value: string;
  today: string;
  onChange: (date: string) => void;
  /** The choices are `${testID}-today`, `-tomorrow` and `-other`; the calendar `${testID}-date`. */
  testID: string;
};

/** The day of a to-do: one tap for today and tomorrow, the calendar for the rest. */
export function DayField({ value, today, onChange, testID }: Props) {
  const tomorrow = addDays(today, 1);
  // "Another day" stays open while its calendar still shows today or tomorrow.
  const [other, setOther] = useState(value !== today && value !== tomorrow);
  const choice: Choice = other ? 'other' : value === tomorrow ? 'tomorrow' : 'today';

  return (
    <View>
      <Chips
        label="Day"
        options={options}
        value={choice}
        onChange={(next: Choice) => {
          setOther(next === 'other');
          if (next === 'today') onChange(today);
          if (next === 'tomorrow') onChange(tomorrow);
          // The next day after the two offered; the calendar changes it.
          if (next === 'other' && !other) onChange(addDays(today, 2));
        }}
        idPrefix={testID}
      />
      {other && (
        <DateField value={value} onChange={onChange} label="Day" testID={`${testID}-date`} />
      )}
    </View>
  );
}
