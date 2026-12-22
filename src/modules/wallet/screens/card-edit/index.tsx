import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';

import { useCard, useUpdateCard } from '../../data/queries';
import { trueFormat } from '../../domain/barcodes';
import { isCardFormat } from '../../domain/card-format';
import { CardForm } from '../components/card-form';
import { WalletScreen } from '../components/wallet-screen';

/** Correct a saved card: its number, barcode type, name, color or note. */
export function WalletCardEdit({ id }: { id: string }) {
  const { data, error, isError, refetch } = useCard(id);
  const update = useUpdateCard();

  if (data) {
    const saved = isCardFormat(data.format) ? data.format : 'CODE_128';
    return (
      <CardForm
        id="wallet-card-edit"
        title="Edit card"
        card={{ ...data, format: trueFormat(data.number, saved) }}
        isSaving={update.isPending}
        onSave={(draft, saving) => update.mutate({ id, ...draft }, saving)}
      />
    );
  }
  return (
    <WalletScreen id="wallet-card-edit" title="Edit card">
      {isError ? (
        <ErrorState error={error} onRetry={() => void refetch()} testID="wallet-card-edit-error" />
      ) : data === null ? (
        <EmptyState title="Card not found" testID="wallet-card-edit-missing" />
      ) : (
        <LoadingState testID="wallet-card-edit-loading" />
      )}
    </WalletScreen>
  );
}
