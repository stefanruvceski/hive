import { render, screen, userEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { OverflowMenu } from './overflow-menu';

const onSearch = jest.fn();

const renderMenu = () =>
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, bottom: 34, left: 0, right: 0 },
      }}>
      <OverflowMenu
        label="More"
        items={[
          { label: 'Search', onPress: onSearch, testID: 'menu-search' },
          { label: 'Delete', destructive: true, onPress: jest.fn(), testID: 'menu-delete' },
        ]}
        testID="menu"
      />
    </SafeAreaProvider>,
  );

beforeEach(() => jest.clearAllMocks());

describe('OverflowMenu', () => {
  it('opens on tap, runs the chosen action and closes', async () => {
    await renderMenu();
    const user = userEvent.setup();
    expect(screen.queryByTestId('menu-search')).not.toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'More' }));
    await user.press(screen.getByRole('menuitem', { name: 'Search' }));

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('menu-search')).not.toBeOnTheScreen();
  });

  it('closes on a tap beside it without doing anything', async () => {
    await renderMenu();
    const user = userEvent.setup();
    await user.press(screen.getByTestId('menu'));
    await user.press(screen.getByTestId('menu-close'));

    expect(onSearch).not.toHaveBeenCalled();
    expect(screen.queryByTestId('menu-delete')).not.toBeOnTheScreen();
  });
});
