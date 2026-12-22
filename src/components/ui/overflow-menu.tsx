import { type ComponentRef, useRef, useState } from 'react';
import { Modal, View } from 'react-native';

import { GlassButton } from '@/components/ui/glass-button';
import { type MenuAnchor, type MenuItem, MenuPanel } from '@/components/ui/menu-panel';

export type OverflowMenuItem = MenuItem;

type Props = {
  /** Accessible name of the button ("More actions"). */
  label: string;
  items: readonly OverflowMenuItem[];
  testID: string;
};

/**
 * The round "more" button of a header and its menu, for actions that would crowd the row. Drawn
 * rather than `@expo/ui`'s native menu: that one gives its items no test ids, so neither Jest nor
 * Maestro could press them, and it would sit in its own native host inside the glass header.
 */
export function OverflowMenu({ label, items, testID }: Props) {
  const button = useRef<ComponentRef<typeof View>>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);

  const show = () => {
    button.current?.measureInWindow((x, y, width, height) => setAnchor({ x, y, width, height }));
    setOpen(true);
  };

  return (
    <View ref={button} collapsable={false}>
      <GlassButton
        icon={{ ios: 'ellipsis', android: 'more_vert', web: 'more_vert' }}
        label={label}
        onPress={show}
        testID={testID}
      />
      <Modal
        visible={open}
        transparent
        animationType="none"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setOpen(false)}>
        <MenuPanel items={items} anchor={anchor} onClose={() => setOpen(false)} testID={testID} />
      </Modal>
    </View>
  );
}
