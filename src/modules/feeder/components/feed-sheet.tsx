import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { FormError } from '@/components/ui/form-error';
import { Chips } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { serviceMessage } from '@/lib/service-error';
import { toIsoDate } from '@/utils/format-date';

import { Amount } from './amount';
import { ask } from './ask';
import type { FeederView } from './feeder-screen';
import { type Fed, type FeedPhase, useFeedNow, useWatchFeeding } from '../data/feed-queries';
import { byHandSince } from '../domain/history';
import { countdown, mealsOn, nextMeal, portionsLabel, portionsOf, timeOf } from '../domain/meals';
import { sizeNames } from '../domain/settings';

const sizeLabels = { snack: 'Snack', normal: 'Normal', large: 'Large' } as const;
const HOUR_MS = 60 * 60_000;

/** What can be said for sure about a feeding. */
function outcome(fed: Fed, phase: FeedPhase): { title: string; text: string } {
  if (phase === 'reported') {
    return {
      title: `The feeder reports ${portionsLabel(fed.portions)}`,
      text: 'It can’t tell whether the cat ate.',
    };
  }
  if (phase === 'feeding') return { title: 'Feeding…', text: 'The feeder is working.' };
  if (phase === 'finished') {
    return { title: 'The feeder ran', text: `You asked for ${portionsLabel(fed.portions)}.` };
  }
  return fed.state === 'sent'
    ? { title: 'Sent to the feeder', text: `You asked for ${portionsLabel(fed.portions)}.` }
    : {
        title: 'Hive doesn’t know whether the feeder got this',
        text: 'Check the bowl before you try again.',
      };
}

type Props = {
  view: FeederView;
  visible: boolean;
  /** From Search or a link; only fills the amount in. */
  asked: number | null;
  onClose: () => void;
};

/** Feeding by hand: an amount, what the day comes to, and one button. */
export function FeedSheet({ view, visible, asked, onClose }: Props) {
  return (
    <BottomSheet visible={visible} onClose={onClose} id="feeder-feed">
      {/* Mounted with the sheet, so every opening starts anew. */}
      {visible ? (
        <FeedForm key={asked ?? 'own'} view={view} asked={asked} onClose={onClose} />
      ) : null}
    </BottomSheet>
  );
}

function FeedForm({ view, asked, onClose }: Omit<Props, 'visible'>) {
  const { feeder, log, now } = view;
  const { status, settings, plan, order } = feeder;
  const max = status.maxPortions;
  const [portions, setPortions] = useState(() => Math.min(max, Math.max(1, asked ?? 1)));
  const feed = useFeedNow();
  const guard = useSubmitGuard();
  const watch = useWatchFeeding(feed.data ?? null);

  if (feed.data) {
    const { title, text } = outcome(feed.data, watch.data ?? 'waiting');
    return (
      <>
        <ThemedText type="headline" role="alert" testID="feeder-feed-result">
          {title}
        </ThemedText>
        <ThemedText type="hint">{text}</ThemedText>
        <PrimaryButton label="Close" onPress={onClose} testID="feeder-feed-close" />
      </>
    );
  }

  const today = toIsoDate(now);
  const planned = plan ? portionsOf(mealsOn(plan, today, order)) : 0;
  const byHand = byHandSince(log, today);
  const next = plan && nextMeal(plan, now, order);
  const soon = next && next.at.getTime() - now.getTime() <= HOUR_MS ? next : null;
  const sizes = sizeNames.flatMap((name) => {
    const size = settings.sizes[name];
    return size !== null && size <= max ? [{ name, size }] : [];
  });
  const why = status.signIn
    ? 'Sign in to Tuya again first.'
    : status.online
      ? null
      : 'The feeder is offline, so it can’t be asked to feed.';

  const send = () =>
    guard((release) => {
      const run = async () => {
        const total = planned + byHand + portions;
        const limit = settings.dailyLimit;
        if (limit !== null && total > limit) {
          const text = `With this, today comes to ${portionsLabel(total)}. Your limit is ${limit}.`;
          if (!(await ask('More than your daily limit', text, 'Feed anyway'))) return false;
        }
        await feed.mutateAsync(portions);
        return true;
      };
      // Once it is on its way this form sends nothing more, however late a second tap comes. A
      // failure is shown on the sheet, and only the user tries again.
      run().then(
        (sent) => (sent ? undefined : release()),
        () => release(),
      );
    });

  return (
    <>
      <ThemedText type="headline" role="heading">
        Feed now
      </ThemedText>
      {sizes.length > 0 ? (
        <Chips
          label="Size"
          options={sizes.map(({ name, size }) => ({
            value: name,
            label: `${sizeLabels[name]} · ${size}`,
          }))}
          value={sizes.find(({ size }) => size === portions)?.name ?? null}
          onChange={(name) => setPortions(settings.sizes[name] ?? 1)}
          idPrefix="feeder-size"
        />
      ) : null}
      <Amount
        label="Portions"
        value={portions}
        max={max}
        onChange={setPortions}
        testID="feeder-feed-portions"
      />
      <ThemedText type="hint" testID="feeder-feed-today">
        {`Today: ${portionsLabel(planned)} in the schedule, ${byHand} by hand so far.`}
      </ThemedText>
      {soon ? (
        <ThemedText type="hint" testID="feeder-feed-soon">
          {`The ${timeOf(soon.meal)} meal comes ${countdown(soon.at, now)}: ${portionsLabel(soon.meal.portions)}.`}
        </ThemedText>
      ) : null}
      {why ? (
        <ThemedText type="hint" testID="feeder-feed-why">
          {why}
        </ThemedText>
      ) : null}
      {feed.isError ? (
        <FormError message={serviceMessage(feed.error, 'Tuya')} testID="feeder-feed-error" />
      ) : null}
      <PrimaryButton
        label={feed.isPending ? 'Sending…' : `Feed ${portionsLabel(portions)}`}
        disabled={why !== null || feed.isPending}
        onPress={send}
        testID="feeder-feed-send"
      />
      <TextButton label="Cancel" onPress={onClose} testID="feeder-feed-cancel" />
    </>
  );
}
