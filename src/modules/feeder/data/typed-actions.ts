import { router } from 'expo-router';

import { noActions, type TypedAction } from '@/utils/typed-action';

import { useFeederStatus } from './status-queries';
import { portionsLabel } from '../domain/meals';
import { readTypedFeed } from '../domain/typed-feed';

/**
 * "feed 2" in Search. Unlike other apps' actions it saves nothing by itself: food can't be undone,
 * so it only opens the feed sheet with the amount filled in.
 */
export function useFeederTypedActions(text: string): readonly TypedAction[] {
  const status = useFeederStatus().data;
  const portions = readTypedFeed(text);
  if (portions === null || !status || portions > status.maxPortions) return noActions;
  return [
    {
      id: 'feeder-feed',
      title: `Feed ${portionsLabel(portions)}…`,
      detail: 'Asks before it feeds',
      run: () => router.push({ pathname: '/feeder', params: { feed: String(portions) } }),
    },
  ];
}
