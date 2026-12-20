import { useRef } from 'react';

/**
 * Stops a second quick tap on Save from submitting twice (review lesson L-006): `isPending`
 * disables the button only after a re-render. `run(submit)` calls `submit(release)` once until
 * `release()` is called — on error, so the user can try again; after a success the form is on its
 * way out and stays locked.
 */
export function useSubmitGuard() {
  const busy = useRef(false);
  return (submit: (release: () => void) => void) => {
    if (busy.current) return;
    busy.current = true;
    submit(() => {
      busy.current = false;
    });
  };
}
