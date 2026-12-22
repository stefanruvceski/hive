import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ModuleScreen } from './module-screen';

const renderScreen = (error?: string | null) =>
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, bottom: 34, left: 0, right: 0 },
      }}>
      <ModuleScreen id="split" title="Expense" error={error}>
        <Text>Body</Text>
      </ModuleScreen>
    </SafeAreaProvider>,
  );

describe('ModuleScreen', () => {
  it('shows why a save failed above the scrolling body', async () => {
    await renderScreen('Could not save.');
    expect(screen.getByTestId('split-error')).toHaveTextContent('Could not save.');
    expect(screen.getByTestId('split-content')).not.toContainElement(
      screen.getByTestId('split-error'),
    );
  });

  it('shows nothing there otherwise', async () => {
    await renderScreen(null);
    expect(screen.queryByTestId('split-error')).not.toBeOnTheScreen();
  });
});
