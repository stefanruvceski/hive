import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/form-fields';
import { ANSWER_MAX_LENGTH } from '@/utils/claude-answer';

type Props = {
  /** The screen's id; the field is `<id>-answer`. */
  id: string;
  value: string;
  onChange: (answer: string) => void;
};

/** Where the answer from the Claude app is pasted. The screen reads it and shows what it changes. */
export function PasteAnswer({ id, value, onChange }: Props) {
  return (
    <Card
      title="Claude’s answer"
      about="Copy the whole answer in the Claude app and paste it here."
      testID={`${id}-answer-card`}>
      <Field
        label="Answer"
        value={value}
        onChangeText={onChange}
        multiline
        maxLength={ANSWER_MAX_LENGTH}
        placeholder="Paste it here"
        testID={`${id}-answer`}
      />
    </Card>
  );
}
