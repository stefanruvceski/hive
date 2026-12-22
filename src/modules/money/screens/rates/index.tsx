import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassButton } from '@/components/ui/glass-button';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';
import { formatNumber } from '@/utils/amount';

import { useRates } from '../../data/queries';
import { latestRates, rateHistory, type RateRow } from '../../domain/rates';
import { Chips, Group } from '../components/fields';
import { Gate } from '../components/gate';
import { MoneyScreen } from '../components/money-screen';

/** Days of history shown at first, and added by "Show more". */
const pageSize = 20;
/** Decimals a rate is shown with; the NBS prints four. */
const shownDecimals = 4;

/**
 * Exchange rates: RSD per one unit, from the NBS or typed by hand. The rate on the entry's day is
 * what an entry stores, so changing a rate later never moves old totals.
 */
export function MoneyRates() {
  const rates = useRates();
  return (
    <MoneyScreen
      id="money-rates"
      title="Exchange rates"
      trailing={
        <GlassButton
          icon={{ ios: 'plus', android: 'add', web: 'add' }}
          label="Add rate"
          onPress={() => router.push('/money/rate')}
          testID="money-rates-add"
        />
      }>
      <Gate queries={[rates]} id="money-rates">
        <RateList rows={rates.data ?? []} />
      </Gate>
    </MoneyScreen>
  );
}

function RateList({ rows }: { rows: RateRow[] }) {
  const latest = latestRates(rows);
  const [picked, setPicked] = useState<string | null>(null);
  const [shown, setShown] = useState(pageSize);
  const currency = latest.some((row) => row.currency === picked)
    ? picked
    : (latest[0]?.currency ?? null);
  const history = currency ? rateHistory(rows, currency) : [];

  if (latest.length === 0) {
    return (
      <Group title="Latest">
        <ThemedText themeColor="textTertiary" testID="money-rates-empty">
          No rates yet. Add one with +, or type it when you add an entry in a foreign currency.
        </ThemedText>
      </Group>
    );
  }
  return (
    <>
      <Group title="Latest">
        {latest.map((row) => (
          <Rate
            key={row.currency}
            row={row}
            title={row.currency}
            testID={`money-rate-${row.currency}`}
          />
        ))}
      </Group>
      {history.length > 1 || latest.length > 1 ? (
        <Group title="History">
          {latest.length > 1 ? (
            <Chips
              options={latest.map((row) => ({ value: row.currency, label: row.currency }))}
              value={currency}
              onChange={(next) => {
                setPicked(next);
                setShown(pageSize);
              }}
              label="Currency"
              idPrefix="money-rates-history"
            />
          ) : null}
          {history.slice(0, shown).map((row) => (
            <Rate key={row.date} row={row} testID={`money-rate-${row.currency}-${row.date}`} />
          ))}
          {history.length > shown ? (
            <TextButton
              label="Show more"
              align="start"
              onPress={() => setShown(shown + pageSize)}
              testID="money-rates-more"
            />
          ) : null}
        </Group>
      ) : null}
    </>
  );
}

/** A rate and its day; a tap changes or deletes it. */
function Rate({ row, title, testID }: { row: RateRow; title?: string; testID: string }) {
  const formatDate = useFormatDate();
  const ripple = useRipple();
  const day = formatDate(row.date);
  const rate = `${formatNumber(row.rate, shownDecimals)} RSD`;
  const source = row.source === 'nbs' ? ' · NBS' : '';
  return (
    <Pressable
      role="button"
      aria-label={`${row.currency}, ${rate} on ${day}. Edit`}
      onPress={() =>
        router.push({
          pathname: '/money/rate',
          params: { currency: row.currency, date: row.date, rate: String(row.rate) },
        })
      }
      android_ripple={ripple}
      testID={testID}
      style={({ pressed }) => [styles.row, pressFade(pressed)]}>
      <ThemedText>{title ?? day}</ThemedText>
      <ThemedText themeColor="textTertiary" style={styles.value}>
        {title ? `${rate} · ${day}` : `${rate}${source}`}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    minHeight: Layout.minTouchAndroid,
    alignItems: 'center',
    columnGap: Spacing.three,
  },
  value: { flexShrink: 1 },
});
