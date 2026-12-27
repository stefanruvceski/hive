import { type Href, router } from 'expo-router';
import type { ReactNode } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { serviceMessage } from '@/lib/service-error';

import { FeederBanners } from './feeder-banners';
import { type Feeder, useFeeder } from './use-feeder';
import { useMinute } from './use-minute';
import { useFeederAccount } from '../data/account-queries';
import type { LogRow } from '../data/log';
import { useFeederLog, useReadFeeder } from '../data/status-queries';

export type FeederView = { feeder: Feeder; log: readonly LogRow[]; now: Date };

type Props = {
  id: string;
  title: string;
  trailing?: ReactNode;
  scrolls?: boolean;
  /** Off where a banner would only be in the way (a form). */
  banners?: boolean;
  children: (view: FeederView) => ReactNode;
};

/**
 * The frame of the feeder's screens: asks the feeder while the user looks, and shows what is known
 * even when it does not answer. Without a connected feeder it only says how to connect one.
 */
export function FeederScreen({
  id,
  title,
  trailing,
  scrolls = true,
  banners = true,
  children,
}: Props) {
  const account = useFeederAccount();
  const connected = account.data === 'ready';
  const read = useReadFeeder(connected);
  const { feeder, queries } = useFeeder();
  const log = useFeederLog();
  const now = useMinute();

  const failed = [account, ...queries, log].find((query) => query.isError && !query.data);
  const frame = (children_: ReactNode, whole = false) => (
    <ModuleScreen
      id={id}
      title={title}
      trailing={whole ? undefined : trailing}
      scrolls={whole ? false : scrolls}>
      {children_}
    </ModuleScreen>
  );

  if (feeder && log.data) {
    return frame(
      <>
        {banners ? (
          <FeederBanners
            feeder={feeder}
            lastChange={log.data.find(({ kind }) => kind === 'plan') ?? null}
            readError={read.error}
            now={now}
          />
        ) : null}
        {children({ feeder, log: log.data, now })}
      </>,
    );
  }
  if (failed) {
    return frame(
      <ErrorState
        error={failed.error}
        onRetry={() => void failed.refetch()}
        testID={`${id}-failed`}
      />,
      true,
    );
  }
  if (account.data === 'out' || account.data === 'choose') {
    const href: Href = '/feeder/connect';
    return frame(
      <EmptyState
        title={account.data === 'out' ? 'Connect your feeder' : 'Choose your feeder'}
        description="See your Tuya pet feeder here, feed the cat and change its meals. You sign in with your own Tuya account."
        action={
          <PrimaryButton
            label={account.data === 'out' ? 'Connect' : 'Choose'}
            onPress={() => router.push(href)}
            testID="feeder-connect"
          />
        }
        testID="feeder-not-connected"
      />,
      true,
    );
  }
  if (connected && read.isError) {
    return frame(
      <EmptyState
        title="The feeder can’t be reached"
        description={serviceMessage(read.error, 'Tuya')}
        action={
          <PrimaryButton
            label="Try again"
            onPress={() => void read.refetch()}
            testID="feeder-read-again"
          />
        }
        testID="feeder-unreachable"
      />,
      true,
    );
  }
  return frame(<LoadingState testID={`${id}-loading`} />, true);
}
