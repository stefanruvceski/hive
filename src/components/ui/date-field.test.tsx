import { act, render, screen } from '@testing-library/react-native';

import { setAppDateFormat } from '@/hooks/use-format-date';

import { DateField } from './date-field';

afterEach(async () => act(async () => setAppDateFormat('eu')));

describe('DateField', () => {
  it('shows and announces the day in the format chosen in Settings, under its label', async () => {
    await render(<DateField label="Starts" value="2026-11-04" onChange={jest.fn()} testID="day" />);

    expect(screen.getByText('Starts', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Starts, 04.11.2026' })).toBeOnTheScreen();

    await act(async () => setAppDateFormat('us'));
    expect(screen.getByTestId('day')).toHaveTextContent('11/04/2026');
  });
});
