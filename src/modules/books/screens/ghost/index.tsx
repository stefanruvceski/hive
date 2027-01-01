import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Field } from '@/components/ui/form-fields';
import { LoadingState } from '@/components/ui/loading-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { useTheme } from '@/hooks/use-theme';
import { countLabel } from '@/utils/plural';

import { canTakePhoto, forgetGhost, useDrawGhost, useSaveGhost } from '../../data/ghost-queries';
import { booksErrorText } from '../../domain/errors';

/** A trick: hand someone the reader full of fog, and page by page their own face comes out of it. */
export function BooksGhost() {
  const draw = useDrawGhost();
  const guard = useSubmitGuard();
  const stop = useRef<AbortController | null>(null);
  const [pages, setPages] = useState<readonly string[] | null>(null);
  // Here and not with the pages: another photo does not change what was typed.
  const [message, setMessage] = useState('');
  useEffect(
    () => () => {
      stop.current?.abort();
      forgetGhost();
    },
    [],
  );
  const take = (source: 'camera' | 'library') =>
    guard((release) => {
      const { signal } = (stop.current = new AbortController());
      draw.mutate(
        { source, signal },
        { onSuccess: (drawn) => drawn && setPages(drawn), onSettled: release },
      );
    });
  return (
    <ModuleScreen
      id="books-ghost"
      title="Ghost photo"
      error={draw.error ? booksErrorText(draw.error) : null}>
      {draw.isPending ? (
        <View style={styles.wait}>
          <LoadingState testID="books-ghost-drawing" />
          <ThemedText type="footnote" aria-live="polite">
            Letting the fog in…
          </ThemedText>
        </View>
      ) : (
        <>
          {pages ? (
            <Trick key={pages[0]} pages={pages} message={message} onMessage={setMessage} />
          ) : (
            <ThemedText>
              Take a photo of a friend and hand them the Picco. They see only fog. With every page a
              little more of it lifts, until they look at themselves.
            </ThemedText>
          )}
          {canTakePhoto ? <TakePhoto isFirst={!pages} onPress={() => take('camera')} /> : null}
          <TextButton
            label={pages ? 'Pick another photo' : 'Pick a photo'}
            onPress={() => take('library')}
            testID="books-ghost-pick"
          />
        </>
      )}
    </ModuleScreen>
  );
}

const TakePhoto = ({ isFirst, onPress }: { isFirst: boolean; onPress: () => void }) =>
  isFirst ? (
    <PrimaryButton label="Take a photo" onPress={onPress} testID="books-ghost-take" />
  ) : (
    <TextButton label="Take another photo" onPress={onPress} testID="books-ghost-take" />
  );

type TrickProps = {
  pages: readonly string[];
  message: string;
  onMessage: (message: string) => void;
};

/** The pages to try out, the last words, and the way to the reader. */
function Trick({ pages, message, onMessage }: TrickProps) {
  const theme = useTheme();
  const save = useSaveGhost();
  const guard = useSubmitGuard();
  const [page, setPage] = useState(0);
  const onSave = () =>
    guard((release) =>
      save.mutate(
        { pages, message },
        {
          onSuccess: (id) => router.replace({ pathname: '/books/send/[id]', params: { id } }),
          onError: release,
        },
      ),
    );
  return (
    <>
      <Pressable
        role="button"
        aria-label={`Turn the page. ${page + 1} of ${countLabel(pages.length, 'page')}`}
        onPress={() => setPage((page + 1) % pages.length)}
        testID="books-ghost-page"
        style={[styles.paper, { backgroundColor: theme.photoPaper }]}>
        {pages.map((uri, index) => (
          <Image
            key={uri}
            source={{ uri }}
            contentFit="contain"
            // The photo of a friend: it must not stay in the cache of pictures.
            cachePolicy="none"
            style={[styles.page, { opacity: index === page ? 1 : 0 }]}
          />
        ))}
      </Pressable>
      <ThemedText type="footnote" style={styles.hint}>
        {`Tap to turn the page: ${page + 1} of ${pages.length}`}
      </ThemedText>
      <Field
        label="Last words, after the face"
        value={message}
        onChangeText={onMessage}
        placeholder="I knew you would look"
        maxLength={80}
        error={save.error ? booksErrorText(save.error) : undefined}
        testID="books-ghost-message"
      />
      <PrimaryButton
        label={save.isPending ? 'Making the book…' : 'Put it on the Picco'}
        disabled={save.isPending}
        onPress={onSave}
        testID="books-ghost-save"
      />
    </>
  );
}

const styles = StyleSheet.create({
  wait: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.five },
  paper: {
    alignSelf: 'center',
    width: Layout.books.page.width,
    height: Layout.books.page.height,
    borderRadius: Layout.books.page.radius,
    overflow: 'hidden',
  },
  page: StyleSheet.absoluteFill,
  hint: { textAlign: 'center' },
});
