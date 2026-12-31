import { LoadingState } from '@/components/ui/loading-state';
import { TextButton } from '@/components/ui/text-button';

type Pages = {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  fetchNextPage: () => unknown;
};

/** Under a list that comes in pages: that more is on its way, or a way to ask again. */
export function MoreFooter({ pages, testID }: { pages: Pages; testID: string }) {
  if (pages.isFetchingNextPage) return <LoadingState testID={`${testID}-loading`} />;
  if (!pages.isFetchNextPageError) return null;
  return (
    <TextButton
      label="Could not load more. Try again"
      onPress={() => void pages.fetchNextPage()}
      testID={`${testID}-again`}
    />
  );
}

/** For `onEndReached`: asks for the next page once, and not again by itself after a failure. */
export const moreOf =
  ({ hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage }: Pages) =>
  () => {
    if (hasNextPage && !isFetchingNextPage && !isFetchNextPageError) void fetchNextPage();
  };
