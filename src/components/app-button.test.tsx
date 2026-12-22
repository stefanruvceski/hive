import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { useState } from 'react';
import { BackHandler, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppButton, type AppMenu, type QuickAction } from './app-button';
import { AppMenuLayer } from './app-menu-layer';

jest.mock('@/lib/haptics', () => ({ liftHaptic: jest.fn() }));

const action: QuickAction = {
  id: 'money-entry',
  label: 'New entry',
  icon: { ios: 'plus', android: 'add', web: 'add' },
  href: '/money/entry',
};
const on = { open: jest.fn(), quick: jest.fn(), customize: jest.fn() };

function Host() {
  const [menu, setMenu] = useState<AppMenu | null>(null);
  const [close] = useState(() => () => setMenu(null));
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, bottom: 34, left: 0, right: 0 },
      }}>
      <View>
        <AppButton
          title="Money"
          onOpen={on.open}
          quickActions={[action]}
          onQuickAction={on.quick}
          onCustomize={on.customize}
          onMenu={setMenu}
          testID="tile">
          <Text>Money</Text>
        </AppButton>
        <AppMenuLayer menu={menu} onClose={close} />
      </View>
    </SafeAreaProvider>
  );
}

beforeEach(() => jest.clearAllMocks());

describe('AppButton', () => {
  it('opens the app on a tap and its shortcuts on a long press', async () => {
    await render(<Host />);
    const user = userEvent.setup();
    const tile = screen.getByRole('button', { name: 'Open Money' });

    await user.press(tile);
    expect(on.open).toHaveBeenCalledTimes(1);

    await user.longPress(tile);
    expect(on.open).toHaveBeenCalledTimes(1);
    await user.press(screen.getByRole('menuitem', { name: 'New entry' }));
    expect(on.quick).toHaveBeenCalledWith(action);
    expect(screen.queryByTestId('app-menu-menu')).not.toBeOnTheScreen();

    await user.longPress(tile);
    await user.press(screen.getByRole('menuitem', { name: 'Customize Home' }));
    expect(on.customize).toHaveBeenCalledTimes(1);
  });

  it('gives a screen reader the same shortcuts as actions', async () => {
    await render(<Host />);
    const tile = screen.getByTestId('tile');
    expect(tile.props.accessibilityActions).toEqual([
      { name: 'money-entry', label: 'New entry' },
      { name: 'customize-home', label: 'Customize Home' },
    ]);

    await fireEvent(tile, 'accessibilityAction', { nativeEvent: { actionName: 'money-entry' } });
    expect(on.quick).toHaveBeenCalledWith(action);
    await fireEvent(tile, 'accessibilityAction', { nativeEvent: { actionName: 'customize-home' } });
    expect(on.customize).toHaveBeenCalledTimes(1);
  });

  it('closes with Android’s back button instead of leaving the screen', async () => {
    let back: Parameters<typeof BackHandler.addEventListener>[1] = () => false;
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      back = handler;
      return { remove: jest.fn() };
    });
    await render(<Host />);
    await userEvent.setup().longPress(screen.getByTestId('tile'));
    expect(screen.getByTestId('app-menu-menu')).toBeOnTheScreen();

    expect(back({} as never)).toBe(true);
    await screen.findByTestId('tile');
    expect(screen.queryByTestId('app-menu-menu')).not.toBeOnTheScreen();
  });
});
