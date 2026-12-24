import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Group, LinkRow } from '@/components/ui/form-fields';
import { LoadingState } from '@/components/ui/loading-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { shareText } from '@/components/ui/share-text';
import { useToday } from '@/hooks/use-today';
import { countLabel } from '@/utils/plural';

import { usePriceBook } from '../../data/price-queries';
import { slug } from '../../domain/price-chart';
import { formatAmount } from '../../domain/receipt-stats';
import { byShop, listText, type RunningLow, runningLow } from '../../domain/running-low';
import { WalletScreen } from '../components/wallet-screen';

const lastBought = ({ since }: RunningLow) =>
  since === 0 ? 'today' : `${countLabel(since, 'day')} ago`;

/** What is probably running out, by the shop where it was cheapest, ready to share as a list. */
export function WalletRunningLow() {
  const { data, error, isError, refetch } = usePriceBook();
  const today = useToday();
  const lists = data ? byShop(runningLow(data.products, today)) : [];
  return (
    <WalletScreen id="wallet-running-low" title="Running low">
      {data ? (
        lists.length === 0 ? (
          <EmptyState
            title="Nothing is due"
            description="Things you buy again and again show up here when it is about time, once they are on four receipts."
            testID="wallet-running-low-empty"
          />
        ) : (
          <>
            <ThemedText type="hint">
              Worked out from how often you buy them. Each is under its cheapest shop, with the last
              price there and when you last bought it.
            </ThemedText>
            {lists.map(({ shop, items }) => (
              <Group key={shop} title={shop}>
                {items.map((item) => (
                  <LinkRow
                    key={item.product.key}
                    title={item.product.name}
                    value={`${formatAmount(item.price)} · ${lastBought(item)}`}
                    onPress={() =>
                      router.push({
                        pathname: '/wallet/prices/[product]',
                        params: { product: item.product.key },
                      })
                    }
                    testID={`wallet-running-low-${slug(item.product.key)}`}
                  />
                ))}
              </Group>
            ))}
            <PrimaryButton
              label="Share the list"
              onPress={() => shareText(listText(lists))}
              testID="wallet-running-low-share"
            />
          </>
        )
      ) : isError ? (
        <ErrorState
          error={error}
          onRetry={() => void refetch()}
          testID="wallet-running-low-error"
        />
      ) : (
        <LoadingState testID="wallet-running-low-loading" />
      )}
    </WalletScreen>
  );
}
