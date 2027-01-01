import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { Chips } from '@/components/ui/form-fields';
import { LoadingState } from '@/components/ui/loading-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { useMaking } from '../../components/use-making';
import { forgetBooth, useBoothPage, useMakeBooth } from '../../data/booth-queries';
import { ROUNDS, SHOTS } from '../../domain/booth';
import { booksErrorText, isCanceled } from '../../domain/errors';

const choices = Array.from({ length: ROUNDS.max - ROUNDS.min + 1 }, (_, index) => {
  const value = String(ROUNDS.min + index);
  return { value, label: value };
});

/** A photo booth: the Picco under the phone's camera tells the people in front of it what to do. */
export function BooksBooth() {
  const theme = useTheme();
  const [rounds, setRounds] = useState(String(ROUNDS.min));
  const [turn, setTurn] = useState(0);
  const page = useBoothPage(turn);
  const { mutate, error } = useMakeBooth();
  const { making, make, cancel } = useMaking(mutate);
  useEffect(() => forgetBooth, []);
  const problem = error && !isCanceled(error) ? error : page.error;
  return (
    <ModuleScreen
      id="books-booth"
      title="Photo booth"
      error={problem ? booksErrorText(problem) : null}>
      <ThemedText>
        The Picco sits on the back of your phone, under the camera. Your friends read it and pose,
        and you shoot with the camera app. Turn the page after every photo: four shots a round, then
        a page to breathe. The fourth shot is the serious one.
      </ThemedText>
      <Pressable
        role="button"
        aria-label="Show another page"
        onPress={() => setTurn(turn + 1)}
        testID="books-booth-page"
        style={[styles.paper, { backgroundColor: theme.photoPaper }]}>
        {page.data ? (
          <Image
            source={{ uri: page.data }}
            contentFit="contain"
            // The file goes with the screen.
            cachePolicy="none"
            style={styles.page}
            testID="books-booth-picture"
          />
        ) : null}
      </Pressable>
      <ThemedText type="footnote" style={styles.centered}>
        Tap for another page. Every book draws its own.
      </ThemedText>
      <Card title="Rounds" testID="books-booth-rounds-card">
        <Chips
          options={choices}
          value={rounds}
          onChange={setRounds}
          idPrefix="books-booth-rounds"
          label="Rounds"
          disabled={making !== null}
          maxRows={1}
        />
        <ThemedText type="hint" testID="books-booth-count">
          {`${Number(rounds) * SHOTS} photos. Afterwards share the four of a round to Hive: Prints puts them on one sheet.`}
        </ThemedText>
      </Card>
      {making === null ? (
        <PrimaryButton
          label="Put it on the Picco"
          onPress={() => make({ rounds: Number(rounds) })}
          testID="books-booth-make"
        />
      ) : (
        <View style={styles.wait}>
          <LoadingState testID="books-booth-making" />
          <ThemedText type="footnote">{`Making the book… ${Math.round(making * 100)} %`}</ThemedText>
          <TextButton label="Cancel" onPress={cancel} testID="books-booth-cancel" />
        </View>
      )}
    </ModuleScreen>
  );
}

const styles = StyleSheet.create({
  paper: {
    alignSelf: 'center',
    width: Layout.books.page.width,
    height: Layout.books.page.height,
    borderRadius: Layout.books.page.radius,
    overflow: 'hidden',
  },
  page: StyleSheet.absoluteFill,
  wait: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.three },
  centered: { textAlign: 'center' },
});
