import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { FormError } from '@/components/ui/form-error';
import { Field } from '@/components/ui/form-fields';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { newId } from '@/utils/ids';

import { type Player, useTakePhoto } from '../../../data/mystery-queries';
import { canTakePhoto, type PhotoSource } from '../../../data/photo';
import { booksErrorText } from '../../../domain/errors';
import { PLAYERS } from '../../../domain/mystery';

type Props = {
  players: readonly Player[];
  onAdd: (player: Player) => void;
  onChange: (players: readonly Player[]) => void;
};

/** Who plays: a photo and a name each, in the order they sit. */
export function People({ players, onAdd, onChange }: Props) {
  const take = useTakePhoto();
  const guard = useSubmitGuard();
  const add = (source: PhotoSource) =>
    guard((release) =>
      take.mutate(source, {
        onSuccess: (photo) => photo && onAdd({ id: newId(), name: '', photo }),
        onSettled: release,
      }),
    );
  const isFull = players.length >= PLAYERS.max;
  return (
    <Card
      title="Suspects"
      value={`${players.length} of ${PLAYERS.max}`}
      about={`${PLAYERS.min} to ${PLAYERS.max} people, in the order they sit.`}
      testID="books-mystery-people">
      {players.map((player, index) => (
        <View key={player.id} style={styles.person}>
          <Image
            source={{ uri: player.photo }}
            contentFit="cover"
            // The photo of a friend: it must not stay in the cache of pictures.
            cachePolicy="none"
            aria-label={`Photo of person ${index + 1}`}
            style={styles.photo}
          />
          <View style={styles.name}>
            <Field
              label={`Name of person ${index + 1}`}
              value={player.name}
              onChangeText={(name) =>
                onChange(players.map((one) => (one.id === player.id ? { ...one, name } : one)))
              }
              autoFocus
              autoCapitalize="words"
              autoCorrect={false}
              maxLength={20}
              placeholder="Name"
              testID={`books-mystery-name-${index + 1}`}
            />
            <TextButton
              label="Remove"
              onPress={() => onChange(players.filter(({ id }) => id !== player.id))}
              testID={`books-mystery-remove-${index + 1}`}
            />
          </View>
        </View>
      ))}
      {take.error ? (
        <FormError message={booksErrorText(take.error)} testID="books-mystery-photo-error" />
      ) : null}
      {isFull ? (
        <ThemedText type="footnote">That is everyone who fits in one case.</ThemedText>
      ) : (
        <View>
          {canTakePhoto ? (
            <TextButton
              label="Take a photo of the next person"
              onPress={() => add('camera')}
              testID="books-mystery-take"
            />
          ) : null}
          <TextButton
            label="Pick a photo"
            onPress={() => add('library')}
            testID="books-mystery-pick"
          />
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  photo: {
    width: Layout.books.cover.width,
    height: Layout.books.cover.height,
    borderRadius: Layout.books.cover.radius,
  },
  name: { flex: 1 },
});
