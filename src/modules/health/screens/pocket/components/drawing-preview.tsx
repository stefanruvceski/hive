import { ThemedText } from '@/components/themed-text';
import { ErrorState } from '@/components/ui/error-state';

import { PaperPicture } from '../../../components/paper-picture';
import { usePocketDrawing } from '../../../data/pocket-queries';

type Props = { figure: string | null; kg: number; name: string };

/** The page of one exercise as it will be on the reader: where it starts and where it ends. */
export function DrawingPreview({ figure, kg, name }: Props) {
  const { data, isError, error, refetch } = usePocketDrawing(figure, kg);
  if (isError) {
    return (
      <ErrorState
        error={error}
        onRetry={() => void refetch()}
        testID="health-pocket-drawing-error"
      />
    );
  }
  if (figure === null || data === null) {
    return <ThemedText type="hint">There is no drawing for this one, only the sets.</ThemedText>;
  }
  return (
    <PaperPicture
      uri={data}
      alt={`${name}, where it starts and where it ends`}
      testID="health-pocket-preview"
    />
  );
}
