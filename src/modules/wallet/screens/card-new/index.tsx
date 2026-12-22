import { useCreateCard } from '../../data/queries';
import { CardForm } from '../components/card-form';

/** Add a card: scan it with the camera or type the number, name it, pick a color and save. */
export function WalletCardNew() {
  const create = useCreateCard();
  return (
    <CardForm
      id="wallet-card-new"
      title="New card"
      isSaving={create.isPending}
      onSave={(draft, saving) => create.mutate(draft, saving)}
    />
  );
}
