import { render, screen, userEvent } from '@testing-library/react-native';

import { Layout } from '@/constants/theme';

import { GlassButton } from './glass-button';

describe('GlassButton', () => {
  it('is a 44 pt button named by its label', async () => {
    const onPress = jest.fn();
    await render(
      <GlassButton
        icon={{ ios: 'gearshape', android: 'settings', web: 'settings' }}
        label="Settings"
        onPress={onPress}
        testID="open-settings"
      />,
    );

    const button = screen.getByRole('button', { name: 'Settings' });
    expect(button).toHaveStyle({ width: Layout.minTouch, height: Layout.minTouch });

    await userEvent.setup().press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('GlassButton when disabled', () => {
  it('dims the glyph, never the glass around it', async () => {
    await render(
      <GlassButton
        icon={{ ios: 'checkmark', android: 'check', web: 'check' }}
        label="Save"
        disabled
        testID="save"
      />,
    );
    expect(screen.getByTestId('save')).not.toHaveStyle({ opacity: 0.4 });
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });
});
