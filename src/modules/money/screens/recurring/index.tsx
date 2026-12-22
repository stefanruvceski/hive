import { router } from 'expo-router';

import { EmptyState } from '@/components/ui/empty-state';
import { GlassButton } from '@/components/ui/glass-button';
import { useToday } from '@/hooks/use-today';

import { RuleRow } from './components/rule-row';
import { UpcomingRow } from './components/upcoming-row';
import { useCategories } from '../../data/queries';
import { useRecurring } from '../../data/recurring-queries';
import { addDays } from '../../domain/dates';
import { ownerName } from '../../domain/labels';
import { upcoming } from '../../domain/recurring';
import { Group } from '../components/fields';
import { Gate } from '../components/gate';
import { MoneyScreen } from '../components/money-screen';
import { useMoneyView } from '../components/use-money-view';

/** How far ahead "Coming up" looks. */
const daysAhead = 30;

/** Rules that create entries by themselves: salary, rent, subscriptions. */
export function MoneyRecurring() {
  const today = useToday();
  const rules = useRecurring();
  const categories = useCategories();
  const scope = useMoneyView();
  const names = new Map((categories.data ?? []).map((c) => [c.id, `${c.emoji} ${c.name}`]));
  const businesses = new Map(scope.businesses.map((b) => [b.id, b.name]));
  const list = rules.data ?? [];
  const soon = upcoming(list, today, addDays(today, daysAhead));
  return (
    <MoneyScreen
      id="money-recurring"
      title="Recurring"
      trailing={
        <GlassButton
          icon={{ ios: 'plus', android: 'add', web: 'add' }}
          label="Add recurring entry"
          onPress={() => router.push('/money/rule')}
          testID="money-recurring-add"
        />
      }>
      <Gate queries={[rules, categories, ...scope.queries]} id="money-recurring">
        {list.length === 0 ? (
          <EmptyState
            title="No recurring entries"
            description="Add your salary or rent once and it appears every time it is due."
            testID="money-recurring-empty"
          />
        ) : (
          <>
            <Group title="Rules">
              {list.map((rule) => (
                <RuleRow
                  key={rule.id}
                  rule={rule}
                  name={names.get(rule.categoryId) ?? 'Rule'}
                  owner={ownerName(rule, { businesses })}
                  today={today}
                />
              ))}
            </Group>
            {soon.length > 0 ? (
              <Group title={`Coming up in ${daysAhead} days`}>
                {soon.map(({ rule, date }) => (
                  <UpcomingRow
                    key={`${rule.id}-${date}`}
                    rule={rule}
                    date={date}
                    name={names.get(rule.categoryId) ?? 'Rule'}
                  />
                ))}
              </Group>
            ) : null}
          </>
        )}
      </Gate>
    </MoneyScreen>
  );
}
