import { render, screen, userEvent } from '@testing-library/react-native';

import { ReceiptImport } from './receipt-import';
import { useReceiptSync } from '../../data/receipt-import';

jest.mock('../../data/receipt-import');

const importNow = jest.fn();
const sync = (state: object) =>
  jest
    .mocked(useReceiptSync)
    .mockReturnValue({ waiting: 0, importNow, importing: false, ...state });

it('says that receipts could not be added, and tries again', async () => {
  sync({ failed: true });
  await render(<ReceiptImport />);
  expect(screen.getByTestId('money-import-failed')).toBeOnTheScreen();
  await userEvent.setup().press(screen.getByTestId('money-import-retry'));
  expect(importNow).toHaveBeenCalled();
});

it('shows that a first import is running (C9)', async () => {
  sync({ waiting: 400, importing: true });
  await render(<ReceiptImport />);
  expect(screen.getByTestId('money-importing')).toBeOnTheScreen();
});
