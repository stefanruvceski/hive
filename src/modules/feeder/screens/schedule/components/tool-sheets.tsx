import { type ReactNode, useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Chips, MultiChips } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { parseTime } from '@/utils/time';

import { Amount } from '../../../components/amount';
import { PlanPreview } from '../../../components/plan-preview';
import { TimeField } from '../../../components/time-field';
import type { Wish } from '../../../components/use-apply-plan';
import { type DayOrder, longWeekdayNames, weekdayNames } from '../../../domain/day-order';
import { minutesOf, type RawMeal } from '../../../domain/meal-plan';
import { mostInADay, portionsLabel } from '../../../domain/meals';
import { changeFood, copyDay, shiftAll, spreadEvenly } from '../../../domain/plan-edits';

export type Tool = 'move' | 'food' | 'spread' | 'copy';

type ToolProps = {
  plan: readonly RawMeal[];
  order: DayOrder | null;
  maxPortions: number;
  /** Closes the sheet and sends it. */
  onSave: (wish: Pick<Wish, 'next' | 'note'>) => void;
  onClose: () => void;
};

/** A tool that changes the whole schedule; every one shows the result before it is sent. */
export function ToolSheet({ tool, ...props }: ToolProps & { tool: Tool | null }) {
  return (
    <BottomSheet visible={tool !== null} onClose={props.onClose} id="feeder-tool">
      {tool === 'move' ? <MoveAll {...props} /> : null}
      {tool === 'food' ? <MoreFood {...props} /> : null}
      {tool === 'spread' ? <Spread {...props} /> : null}
      {tool === 'copy' ? <CopyDay {...props} /> : null}
    </BottomSheet>
  );
}

type FrameProps = ToolProps & {
  title: string;
  /** Null: it can't be done, and `why` says so. */
  next: readonly RawMeal[] | null;
  why: string;
  note: string;
  /** Nothing is different yet. */
  same?: boolean;
  children: ReactNode;
};

function Frame({
  title,
  next,
  why,
  note,
  same = false,
  order,
  onSave,
  onClose,
  children,
}: FrameProps) {
  return (
    <>
      <ThemedText type="headline" role="heading">
        {title}
      </ThemedText>
      {children}
      {next ? (
        <PlanPreview plan={next} order={order} testID="feeder-tool-preview" />
      ) : (
        <ThemedText type="hint" role="alert" testID="feeder-tool-why">
          {why}
        </ThemedText>
      )}
      <PrimaryButton
        label="Save"
        disabled={next === null || same}
        onPress={() => next && onSave({ next, note })}
        testID="feeder-tool-save"
      />
      <TextButton label="Cancel" onPress={onClose} testID="feeder-tool-cancel" />
    </>
  );
}

const shifts = ['-60', '-30', '-15', '15', '30', '60'] as const;
const shiftLabel = (minutes: number) =>
  `${Math.abs(minutes)} min ${minutes < 0 ? 'earlier' : 'later'}`;

function MoveAll(props: ToolProps) {
  const [shift, setShift] = useState<(typeof shifts)[number]>('15');
  return (
    <Frame
      {...props}
      title="Move all meals"
      next={shiftAll(props.plan, Number(shift))}
      why="A meal would move past midnight."
      note={`All meals ${shiftLabel(Number(shift))}`}>
      <Chips
        label="Move by"
        options={shifts.map((value) => ({ value, label: shiftLabel(Number(value)) }))}
        value={shift}
        onChange={setShift}
        idPrefix="feeder-shift"
      />
    </Frame>
  );
}

/** How far "more or less food" goes at once. */
const FOOD_RANGE = 20;

function MoreFood(props: ToolProps) {
  const { plan, maxPortions } = props;
  const now = mostInADay(plan);
  const [wanted, setWanted] = useState(now);
  const change = wanted - now;
  return (
    <Frame
      {...props}
      title="More or less food"
      next={changeFood(plan, change, maxPortions)}
      why="The meals can’t be changed like this. Change them one by one."
      note={`${portionsLabel(Math.abs(change))} a day ${change < 0 ? 'less' : 'more'}`}
      same={change === 0}>
      <Amount
        label="Portions a day"
        value={wanted}
        max={now + FOOD_RANGE}
        onChange={setWanted}
        testID="feeder-food"
      />
    </Frame>
  );
}

const MOST_MEALS = 8;

function Spread(props: ToolProps) {
  const { plan, maxPortions } = props;
  const [portions, setPortions] = useState(Math.max(1, mostInADay(plan)));
  const [meals, setMeals] = useState(Math.min(MOST_MEALS, Math.max(1, plan.length)));
  const [from, setFrom] = useState('07:00');
  const [to, setTo] = useState('19:00');
  const minutes = (time: string) =>
    minutesOf({ hour: 0, minute: 0, ...parseTime(time) } as RawMeal);
  return (
    <Frame
      {...props}
      title="Spread evenly"
      next={spreadEvenly({ portions, meals, from: minutes(from), to: minutes(to) }, maxPortions)}
      why="This doesn’t fit: each meal needs at least a portion, and the last one comes after the first."
      note={`${portionsLabel(portions)} spread over ${meals} meals`}>
      <ThemedText type="hint">This replaces every meal in the schedule.</ThemedText>
      <Amount
        label="Portions a day"
        value={portions}
        max={maxPortions * MOST_MEALS}
        onChange={setPortions}
        testID="feeder-spread-portions"
      />
      <Amount
        label="Meals"
        value={meals}
        max={MOST_MEALS}
        onChange={setMeals}
        testID="feeder-spread-meals"
      />
      <TimeField label="First meal" value={from} onChange={setFrom} testID="feeder-spread-from" />
      <TimeField label="Last meal" value={to} onChange={setTo} testID="feeder-spread-to" />
    </Frame>
  );
}

const weekdays = weekdayNames.map((label, index) => ({ value: String(index), label }));

function CopyDay(props: ToolProps) {
  const [from, setFrom] = useState('0');
  const [to, setTo] = useState<string[]>([]);
  if (!props.order) return null;
  const targets = to.filter((day) => day !== from).map(Number);
  return (
    <Frame
      {...props}
      title="Copy a day"
      next={copyDay(props.plan, Number(from), targets, props.order)}
      why=""
      note={`Copied ${longWeekdayNames[Number(from)]} to ${targets.map((day) => weekdayNames[day]).join(', ')}`}
      same={targets.length === 0}>
      <Chips
        label="Copy"
        options={weekdays}
        value={from}
        onChange={setFrom}
        idPrefix="feeder-copy-from"
      />
      <ThemedText type="hint">to</ThemedText>
      <MultiChips
        label="To"
        options={weekdays.map((day) => ({ ...day, disabled: day.value === from }))}
        value={to.filter((day) => day !== from)}
        onToggle={(day) =>
          setTo((days) => (days.includes(day) ? days.filter((d) => d !== day) : [...days, day]))
        }
        idPrefix="feeder-copy-to"
      />
    </Frame>
  );
}
