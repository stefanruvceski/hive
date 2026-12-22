import { ThemedText } from '@/components/themed-text';
import { TextButton } from '@/components/ui/text-button';
import { useFormatDate } from '@/hooks/use-format-date';
import {
  baseCurrency,
  formatExact,
  formatNumber,
  numberToField,
  parseAmount,
  parseRate,
  tryRsdMinor,
} from '@/utils/amount';

import { chargedRate, type SuggestedRate } from '../../domain/rates';
import { Field } from '../components/fields';

/**
 * Where the entry's rate comes from: null follows the suggestion for the currency and day, `saved`
 * is what the entry was saved with, `typed` is the user's, `charged` is worked out from the dinars
 * the bank took.
 */
export type RateChoice =
  | null
  | { by: 'saved'; rate: number }
  | { by: 'typed'; text: string }
  | { by: 'charged'; text: string };

/** The rate a choice stands for; null while there is none, or it is half typed. */
export function rateOf(
  choice: RateChoice,
  amountMinor: number | null,
  suggestion: SuggestedRate | null,
): number | null {
  if (choice === null) return suggestion?.rate ?? null;
  if (choice.by === 'saved') return choice.rate;
  if (choice.by === 'typed') return parseRate(choice.text);
  const charged = parseAmount(choice.text);
  return amountMinor === null || charged === null ? null : chargedRate(amountMinor, charged);
}

/** Decimals a rate is shown with; the NBS prints four. */
const shownDecimals = 4;
const rateToField = (rate: number) => numberToField(Number(rate.toFixed(shownDecimals)));

type Props = {
  currency: string;
  date: string;
  amountMinor: number | null;
  choice: RateChoice;
  onChoice: (choice: RateChoice) => void;
  suggestion: SuggestedRate | null;
  nbs: { failure: string | null; isFetching: boolean; retry?: () => void };
};

/**
 * The exchange rate of a foreign entry: always there and always editable, filled in from the best
 * rate known, or worked out from what the bank really charged.
 */
export function RateFields({
  currency,
  date,
  amountMinor,
  choice,
  onChoice,
  suggestion,
  nbs,
}: Props) {
  const formatDate = useFormatDate();
  const rate = rateOf(choice, amountMinor, suggestion);
  const rateText = choice?.by === 'typed' ? choice.text : rate === null ? '' : rateToField(rate);
  const rsd = amountMinor !== null && rate !== null ? tryRsdMinor(amountMinor, rate) : null;
  const following = choice === null && suggestion !== null;
  const shown = rate === null ? '' : formatNumber(rate, shownDecimals);
  const origin = following && suggestion.from === 'nbs' ? ' (NBS middle rate)' : '';
  // Not the day's own rate: the user has to know, and more so when it is old.
  const older = following && suggestion.from === 'known' ? suggestion : null;

  const status =
    rsd !== null
      ? `= ${formatExact(rsd)} at ${shown}${origin}`
      : rate !== null
        ? `1 ${currency} = ${shown} ${baseCurrency}${origin}`
        : nbs.isFetching
          ? 'Getting the NBS rate…'
          : choice !== null
            ? 'Enter the rate as RSD per one unit.'
            : `Could not get the NBS rate${nbs.failure ? `: ${nbs.failure}` : ''}. Enter one.`;

  return (
    <>
      <Field
        label={`Rate, RSD per 1 ${currency}`}
        value={rateText}
        onChangeText={(text) => onChoice({ by: 'typed', text })}
        // Left empty, it goes back to the suggestion; not while typing, or it could not be cleared.
        onEndEditing={() => {
          if (choice?.by === 'typed' && choice.text.trim() === '') onChoice(null);
        }}
        placeholder={`RSD per 1 ${currency}`}
        keyboardType="decimal-pad"
        selectTextOnFocus
        testID="money-entry-rate"
      />
      <ThemedText type="footnote" themeColor="textTertiary" testID="money-entry-rsd">
        {status}
      </ThemedText>
      {older ? (
        <ThemedText
          type="footnote"
          themeColor={older.stale ? 'danger' : 'textTertiary'}
          testID="money-entry-rate-note">
          {`Rate from ${formatDate(older.date)}${older.stale ? `, more than a week before ${formatDate(date)}. Check it.` : '.'}${nbs.failure ? ` The NBS rate could not be had: ${nbs.failure}.` : ''}`}
        </ThemedText>
      ) : null}
      {nbs.failure && !nbs.isFetching && (older || rate === null) ? (
        <TextButton
          label="Try again"
          align="start"
          onPress={() => nbs.retry?.()}
          testID="money-entry-rate-retry"
        />
      ) : null}
      <Field
        label="Or what the bank charged you, in RSD"
        value={choice?.by === 'charged' ? choice.text : ''}
        onChangeText={(text) => onChoice(text === '' ? null : { by: 'charged', text })}
        placeholder="Optional"
        keyboardType="decimal-pad"
        selectTextOnFocus
        testID="money-entry-charged"
      />
    </>
  );
}
