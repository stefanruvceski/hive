import { useState } from 'react';

import { PasteAnswer } from '@/components/paste-answer';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { FormError } from '@/components/ui/form-error';
import { Field } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { shareText } from '@/components/ui/share-text';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { serviceMessage } from '@/lib/service-error';

import { useAskMystery, useHasClaude } from '../../../data/mystery-queries';
import type { MysteryCase } from '../../../domain/mystery';
import { mysteryMessage, readMystery } from '../../../domain/mystery-question';

type Props = { written: MysteryCase | null; onWritten: (mystery: MysteryCase | null) => void };

/** A case nobody has played yet: Claude writes it, here with a key or in its own app. */
export function NewCase({ written, onWritten }: Props) {
  const hasClaude = useHasClaude();
  const ask = useAskMystery();
  const guard = useSubmitGuard();
  const [wish, setWish] = useState('');
  const [answer, setAnswer] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const take = (text: string) => {
    setAnswer(text);
    const read = text.trim() === '' ? null : readMystery(text);
    setProblem(read && !read.ok ? read.message : null);
    onWritten(read?.ok ? read.case : null);
  };
  const byHand = hasClaude.data === false || hasClaude.isError;
  return (
    <>
      <Card
        title="What should it be about?"
        about="A place, an occasion, how silly it may get. Claude gets these words only, no names and no photos."
        testID="books-mystery-wish-card">
        <Field
          label="Your words"
          value={wish}
          onChangeText={setWish}
          multiline
          maxLength={500}
          placeholder="Camping by the river, the grill master is dead"
          testID="books-mystery-wish"
        />
        {hasClaude.data ? (
          <PrimaryButton
            label={ask.isPending ? 'Writing… it takes a minute' : 'Ask Claude'}
            disabled={ask.isPending}
            onPress={() =>
              guard((release) => ask.mutate(wish, { onSuccess: take, onSettled: release }))
            }
            testID="books-mystery-ask"
          />
        ) : null}
        {byHand ? (
          <PrimaryButton
            label="Send to Claude"
            onPress={() => shareText(mysteryMessage(wish))}
            testID="books-mystery-send"
          />
        ) : null}
        {ask.error ? (
          <FormError
            message={serviceMessage(ask.error, 'Claude')}
            testID="books-mystery-ask-error"
          />
        ) : null}
      </Card>
      {byHand ? (
        <>
          <PasteAnswer id="books-mystery" value={answer} onChange={take} />
          <ThemedText type="footnote">
            Don’t read the answer if you want to play: the clues are in it.
          </ThemedText>
        </>
      ) : null}
      {problem ? <FormError message={problem} testID="books-mystery-unread" /> : null}
      {written ? (
        <Card title={written.title} about={written.teaser} testID="books-mystery-written" />
      ) : null}
    </>
  );
}
