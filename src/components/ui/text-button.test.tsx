import { render, screen, userEvent } from '@testing-library/react-native';

import { Colors } from '@/constants/theme';

import { TextButton } from './text-button';

describe('TextButton', () => {
  it('is written in the readable teal and calls back', async () => {
    const onPress = jest.fn();
    await render(<TextButton label="Clear" onPress={onPress} testID="clear" />);

    expect(screen.getByText('Clear')).toHaveStyle({ color: Colors.light.accentText });
    await userEvent.setup().press(screen.getByRole('button', { name: 'Clear' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is red when it removes something, and inert when disabled', async () => {
    const onPress = jest.fn();
    await render(
      <TextButton label="Delete" destructive disabled onPress={onPress} testID="delete" />,
    );

    expect(screen.getByText('Delete')).toHaveStyle({ color: Colors.light.danger });
    await userEvent.setup().press(screen.getByTestId('delete'));
    expect(onPress).not.toHaveBeenCalled();
  });
});
