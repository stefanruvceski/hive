import * as SplashScreen from 'expo-splash-screen';
import { type ReactNode, useEffect } from 'react';

import { useAppSettings } from '@/hooks/use-app-settings';
import { setAppColorScheme, useAppearanceApplied } from '@/hooks/use-color-scheme';
import { setAppDateFormat } from '@/hooks/use-format-date';
import { defaultAppSettings } from '@/utils/app-settings';
import { setAppNumberFormat } from '@/utils/number-format';

type Props = {
  /** Off while something else the first screen needs is still being read. */
  ready?: boolean;
  children: ReactNode;
};

/**
 * Applies the saved appearance, date and number formats before the app shows, then keeps them in
 * sync with Settings. Nothing is mounted before they are applied, so the app never flashes in the
 * wrong scheme or writes a number the wrong way. If the read fails the defaults apply.
 */
export function AppearanceGate({ ready = true, children }: Props) {
  const { data, isPending } = useAppSettings();
  const applied = useAppearanceApplied();
  const { appearance, dateFormat, numberFormat } = data ?? defaultAppSettings;

  useEffect(() => {
    if (isPending) return;
    setAppDateFormat(dateFormat);
    setAppNumberFormat(numberFormat);
    // Last: it lets the app mount.
    setAppColorScheme(appearance);
  }, [isPending, appearance, dateFormat, numberFormat]);

  if (isPending || !applied || !ready) return null;
  return <Shown>{children}</Shown>;
}

/** Takes the splash away once its children are there to be seen. */
function Shown({ children }: { children: ReactNode }) {
  useEffect(() => void SplashScreen.hideAsync(), []);
  return children;
}
