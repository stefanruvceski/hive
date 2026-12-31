import { useRef, useState } from 'react';

import { showSnackbar } from '@/components/ui/snackbar';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { goBack } from '@/utils/navigation';

import { useSendOverWifi, useSendThroughCloud } from '../../data/send-queries';
import type { BookItem } from '../../data/shelf-queries';
import { booksErrorText, isCanceled } from '../../domain/errors';

export type SendState =
  | { status: 'idle' }
  /** `sent` is null while the file is made ready. */
  | { status: 'sending'; sent: number | null }
  | { status: 'failed'; text: string };

type Send = {
  state: SendState;
  overWifi: (host: string) => void;
  throughCloud: () => void;
  cancel: () => void;
};

/** Sends one item, one way at a time, and closes the screen when it is done. */
export function useSend(item: BookItem): Send {
  const wifi = useSendOverWifi();
  const cloud = useSendThroughCloud();
  const guard = useSubmitGuard();
  const stop = useRef<AbortController | null>(null);
  const [state, setState] = useState<SendState>({ status: 'idle' });

  const run = (start: (going: Parameters<typeof cloud.mutate>) => void, done: string) =>
    guard((release) => {
      const controller = new AbortController();
      stop.current = controller;
      setState({ status: 'sending', sent: null });
      const onProgress = (sent: number) => setState({ status: 'sending', sent });
      start([
        { item, signal: controller.signal, onProgress },
        {
          onSuccess: () => {
            showSnackbar({ message: done });
            goBack();
          },
          onError: (error) => {
            release();
            const stopped = controller.signal.aborted || isCanceled(error);
            setState(
              stopped ? { status: 'idle' } : { status: 'failed', text: booksErrorText(error) },
            );
          },
        },
      ]);
    });

  return {
    state,
    overWifi: (host) =>
      run(
        ([input, options]) => wifi.mutate({ ...input, host }, options),
        `${item.title} is on the Picco.`,
      ),
    throughCloud: () =>
      run(
        ([input, options]) => cloud.mutate(input, options),
        'Sent. On the Picco, open Transfer and then Cloud.',
      ),
    cancel: () => stop.current?.abort(),
  };
}
