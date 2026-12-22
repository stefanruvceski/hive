import { render } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';

import { Icon } from './icon';

const mockSymbol = jest.fn();
jest.mock('expo-symbols', () => ({
  SymbolView: (props: object) => {
    mockSymbol(props);
    return null;
  },
}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 2, fontScale: 2 }),
}));

const name = { ios: 'gearshape', android: 'settings', web: 'settings' } as const;

afterEach(() => jest.restoreAllMocks());

describe('Icon', () => {
  it('keeps its size at large text on Android, where the glyph is text', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await render(<Icon name={name} size={20} testID="icon" />);

    // A 10 pt glyph doubled by the phone's text size is the 20 the box has room for.
    expect(mockSymbol).toHaveBeenLastCalledWith(expect.objectContaining({ size: 10 }));
    expect(StyleSheet.flatten(mockSymbol.mock.lastCall?.[0].style)).toMatchObject({
      width: 20,
      height: 20,
    });
  });

  it('leaves iOS symbols alone: they do not follow the text size', async () => {
    await render(<Icon name={name} size={20} testID="icon" />);
    expect(mockSymbol).toHaveBeenLastCalledWith(expect.objectContaining({ size: 20 }));
  });
});
