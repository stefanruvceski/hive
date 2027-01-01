import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { LoadingState } from '@/components/ui/loading-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Layout } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { useTheme } from '@/hooks/use-theme';

import { Gone } from '../../components/gone';
import { useLastSeen } from '../../components/use-last-seen';
import {
  forgetJackets,
  type JacketPlan,
  useJacket,
  useMakeJacket,
} from '../../data/jacket-queries';
import { type BookItem, useBookItem } from '../../data/shelf-queries';
import { booksErrorText } from '../../domain/errors';

const TITLE = 'Cover on the lock screen';
const looks = [
  { value: 'book', label: 'Its cover' },
  { value: 'made', label: 'Drawn by Hive' },
] as const;

/** The book that is being read, on the back of the phone for everyone to see. */
export function BooksJacket({ id }: { id: string }) {
  const query = useBookItem(id);
  const item = useLastSeen(query.data);
  return item ? <Jacket item={item} /> : <Gone id="books-jacket" title={TITLE} query={query} />;
}

function Jacket({ item }: { item: BookItem }) {
  const theme = useTheme();
  const [look, setLook] = useState<JacketPlan['look']>(item.coverUri ? 'book' : 'made');
  const [turn, setTurn] = useState(0);
  const plan = { item, look, turn };
  const jacket = useJacket(plan);
  const make = useMakeJacket();
  const guard = useSubmitGuard();
  useEffect(() => forgetJackets, []);
  const problem = make.error ?? jacket.error;
  const isMade = jacket.data?.isMade ?? look === 'made';
  const send = () =>
    guard((release) =>
      make.mutate(plan, {
        onSuccess: (made) => router.push({ pathname: '/books/send/[id]', params: { id: made } }),
        onSettled: release,
      }),
    );
  return (
    <ModuleScreen id="books-jacket" title={TITLE} error={problem ? booksErrorText(problem) : null}>
      <ThemedText>
        A paper book shows what you are reading. While the Picco sleeps on the back of your phone,
        this does too.
      </ThemedText>
      {item.coverUri ? (
        <SegmentedControl
          label="Cover"
          options={looks}
          value={look}
          onChange={setLook}
          testID="books-jacket-look"
        />
      ) : null}
      <Pressable
        role="button"
        aria-label={isMade ? 'Draw another one' : `Cover of ${item.title}`}
        disabled={!isMade}
        onPress={() => setTurn(turn + 1)}
        testID="books-jacket-page"
        style={[styles.paper, { backgroundColor: theme.photoPaper }]}>
        {jacket.data ? (
          <Image
            source={{ uri: jacket.data.uri }}
            contentFit="contain"
            // The file goes with the screen.
            cachePolicy="none"
            style={styles.picture}
            testID="books-jacket-picture"
          />
        ) : (
          <LoadingState testID="books-jacket-loading" />
        )}
      </Pressable>
      <ThemedText type="footnote" style={styles.centered} testID="books-jacket-hint">
        {isMade ? 'Tap for another drawing.' : 'Black and white, as the lock screen shows it.'}
      </ThemedText>
      <PrimaryButton
        label="Put it on the Picco"
        disabled={make.isPending}
        onPress={send}
        testID="books-jacket-make"
      />
      <ThemedText type="footnote">
        It goes on your shelf as a picture. Once it is on the Picco, choose it there as the picture
        for the lock screen.
      </ThemedText>
    </ModuleScreen>
  );
}

const styles = StyleSheet.create({
  paper: {
    alignSelf: 'center',
    justifyContent: 'center',
    width: Layout.books.page.width,
    aspectRatio: Layout.books.wallpaper.aspectRatio,
    borderRadius: Layout.books.page.radius,
    overflow: 'hidden',
  },
  picture: StyleSheet.absoluteFill,
  centered: { textAlign: 'center' },
});
