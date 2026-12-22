import { render, screen } from '@testing-library/react-native';
import { useWindowDimensions } from 'react-native';

import { ListRow } from './rows';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));

const show = (fontScale: number) => {
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale });
  return render(<ListRow title="A long name" value="1.234,56 EUR" testID="row" />);
};

it('never cuts a name or an amount off', async () => {
  await show(1);
  expect(screen.getByText('A long name').props.numberOfLines).toBeUndefined();
  expect(screen.getByText('1.234,56 EUR').props.numberOfLines).toBeUndefined();
});

it('keeps the amount on the right with normal text', async () => {
  await show(1);
  expect(screen.getByText('1.234,56 EUR')).toHaveStyle({ textAlign: 'right' });
});

it('puts the amount under the name with large text', async () => {
  await show(2);
  expect(screen.getByText('1.234,56 EUR')).not.toHaveStyle({ textAlign: 'right' });
});
