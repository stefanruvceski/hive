import { render, screen } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';

import { Colors } from '@/constants/theme';

import { BottomSheet } from './bottom-sheet';

const sheet = () =>
  render(
    <BottomSheet visible id="thing" onClose={jest.fn()}>
      <Text>Inside</Text>
    </BottomSheet>,
  );

describe('BottomSheet', () => {
  afterEach(() => jest.restoreAllMocks());

  it('hides the screen behind it on Android, where the glass has no blur', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await sheet();
    expect(screen.getByText('Inside')).toBeOnTheScreen();
    expect(screen.getByTestId('thing-sheet')).toHaveStyle({
      backgroundColor: Colors.light.background,
    });
  });

  it('stays glass on iOS', async () => {
    await sheet();
    expect(screen.getByTestId('thing-sheet')).not.toHaveStyle({
      backgroundColor: Colors.light.background,
    });
  });
});
