import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Group, LinkRow } from '@/components/ui/form-fields';
import { GlassButton } from '@/components/ui/glass-button';
import { PrimaryButton } from '@/components/ui/primary-button';

import { NextMealCard } from './components/next-meal-card';
import { TodayCard } from './components/today-card';
import { FeedSheet } from '../../components/feed-sheet';
import { FeederScreen, type FeederView } from '../../components/feeder-screen';
import { InfoRow } from '../../components/info-row';
import { readTime } from '../../domain/home-summary';
import { portionsLabel } from '../../domain/meals';

type Props = {
  /** Opens the feed sheet with this amount filled in. Nothing is fed before the button there. */
  feed?: number | null;
  /** Asks whether to skip the next meal. Nothing is skipped before the answer. */
  skip?: boolean;
  /** The question from the link was answered. */
  onAsked?: () => void;
};

const nothing = () => undefined;

/** The feeder's entry screen: how it is, what comes next, and Feed. */
export function FeederHome({ feed = null, skip = false, onAsked = nothing }: Props) {
  return (
    <FeederScreen
      id="feeder"
      title="Feeder"
      trailing={
        <GlassButton
          icon={{ ios: 'gearshape', android: 'settings', web: 'settings' }}
          label="Feeder settings"
          onPress={() => router.push('/feeder/settings')}
          testID="feeder-settings"
        />
      }>
      {(view) => <Content view={view} feed={feed} skip={skip} onAsked={onAsked} />}
    </FeederScreen>
  );
}

const activities: Record<string, string> = { standby: 'Idle', feeding: 'Feeding…' };

function Content({ view, feed, skip, onAsked }: Required<Props> & { view: FeederView }) {
  const { status, plan } = view.feeder;
  const [feeding, setFeeding] = useState(false);
  return (
    <>
      <Group title={status.name}>
        <InfoRow
          label="Feeder"
          value={status.online ? 'Online' : 'Offline'}
          testID="feeder-online"
        />
        <InfoRow
          label="Doing"
          value={activities[status.activity ?? ''] ?? 'Unknown'}
          testID="feeder-activity"
        />
        <InfoRow
          label="Last feeding"
          value={status.report === null ? 'Not reported' : portionsLabel(status.report)}
          testID="feeder-report"
        />
        <InfoRow
          label="Last by hand"
          value={status.lastManual === null ? 'Unknown' : portionsLabel(status.lastManual)}
          testID="feeder-last-manual"
        />
        <ThemedText type="footnote" testID="feeder-read-at">
          {`Last updated ${readTime(status.readAt, view.now)}`}
        </ThemedText>
      </Group>
      <PrimaryButton label="Feed" onPress={() => setFeeding(true)} testID="feeder-feed" />
      {plan ? (
        <>
          <NextMealCard view={view} plan={plan} skip={skip} onAsked={onAsked} />
          <TodayCard view={view} plan={plan} />
        </>
      ) : (
        <View style={styles.unread}>
          <ThemedText type="hint" testID="feeder-no-plan">
            Hive can’t read this feeder’s schedule, so it doesn’t show or change it. The feeder
            still follows it.
          </ThemedText>
        </View>
      )}
      <Group>
        {plan ? (
          <LinkRow
            title="Schedule"
            onPress={() => router.push('/feeder/schedule')}
            testID="feeder-schedule-link"
          />
        ) : null}
        <LinkRow
          title="History"
          onPress={() => router.push('/feeder/history')}
          testID="feeder-history-link"
        />
      </Group>
      <FeedSheet
        view={view}
        visible={feeding || feed !== null}
        asked={feed}
        onClose={() => {
          setFeeding(false);
          if (feed !== null) onAsked();
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({ unread: { flexShrink: 1 } });
