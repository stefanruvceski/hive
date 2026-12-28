import { renderHook } from '@testing-library/react-native';

import { showSnackbar } from '@/components/ui/snackbar';

import { useAcceptAnswer } from './use-accept-answer';

jest.mock('@/components/ui/snackbar', () => ({ showSnackbar: jest.fn() }));

type Callbacks = { onSuccess: (before: string) => void; onError: () => void };

beforeEach(() => jest.clearAllMocks());

const setUp = async () => {
  const { result } = await renderHook(() => useAcceptAnswer());
  const save = jest.fn<void, [Callbacks]>();
  const undo = jest.fn();
  const onSaved = jest.fn();
  const accept = () =>
    result.current({ save, undo, onSaved, done: 'Saved.', failed: 'Not saved.' });
  return { accept, save, undo, onSaved, answer: (at: number) => save.mock.calls[at]?.[0] };
};

describe('useAcceptAnswer', () => {
  it('saves once however quickly it is tapped, and Undo gets what was there before', async () => {
    const { accept, save, undo, onSaved, answer } = await setUp();
    accept();
    accept();
    expect(save).toHaveBeenCalledTimes(1);
    expect(showSnackbar).not.toHaveBeenCalled();

    answer(0)?.onSuccess('before');
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(onSaved).toHaveBeenCalledWith('before');
    accept();
    expect(save).toHaveBeenCalledTimes(1);

    const shown = jest.mocked(showSnackbar).mock.lastCall?.[0];
    expect(shown).toMatchObject({ message: 'Saved.', actionLabel: 'Undo' });
    expect(undo).not.toHaveBeenCalled();
    shown?.onAction?.();
    expect(undo).toHaveBeenCalledWith('before');
  });

  it('says that nothing was saved, stays, and can be tried again', async () => {
    const { accept, save, onSaved, answer } = await setUp();
    accept();
    answer(0)?.onError();
    expect(showSnackbar).toHaveBeenCalledWith({ message: 'Not saved.', tone: 'error' });
    expect(onSaved).not.toHaveBeenCalled();

    accept();
    expect(save).toHaveBeenCalledTimes(2);
  });
});
