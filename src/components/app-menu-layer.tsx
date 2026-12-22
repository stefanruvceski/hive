import { useEffect } from 'react';
import { BackHandler } from 'react-native';

import type { AppMenu } from '@/components/app-button';
import { MenuPanel } from '@/components/ui/menu-panel';

/**
 * Draws an open app menu over the screen it is the last child of. A plain layer, not a `Modal`: its
 * entries open and close native modals (Customize, the group folder), which iOS refuses while
 * another one is on its way out.
 */
export function AppMenuLayer({ menu, onClose }: { menu: AppMenu | null; onClose: () => void }) {
  const open = menu !== null;
  useEffect(() => {
    if (!open) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [open, onClose]);

  if (!menu) return null;
  return (
    <MenuPanel
      title={menu.title}
      items={menu.items}
      anchor={menu.anchor}
      onClose={onClose}
      testID="app-menu"
    />
  );
}
