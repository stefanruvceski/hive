import { render, screen, userEvent } from '@testing-library/react-native';

import { Chips, Field, LinkRow, MultiChips } from './form-fields';

const options = [
  { value: 'a', label: 'Ana' },
  { value: 'b', label: 'Bo', disabled: true },
] as const;

describe('Field', () => {
  it('keeps its label in sight once something is typed', async () => {
    await render(
      <Field label="Amount" value="12" onChangeText={jest.fn()} placeholder="0" testID="amount" />,
    );

    // The visible label is hidden from screen readers, which get it from the input itself.
    expect(screen.getByText('Amount', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getAllByLabelText('Amount')).toHaveLength(1);
  });

  it('says what is wrong under the input', async () => {
    await render(<Field label="Amount" value="" error="Enter an amount." testID="amount" />);

    expect(screen.getByTestId('amount-error')).toHaveTextContent('Enter an amount.');
  });
});

describe('Chips', () => {
  it('names the group and does not choose an option that is off', async () => {
    const onChange = jest.fn();
    await render(
      <Chips options={options} value="a" onChange={onChange} idPrefix="who" label="Paid by" />,
    );
    const user = userEvent.setup();

    expect(screen.getByLabelText('Paid by')).toBeOnTheScreen();
    await user.press(screen.getByTestId('who-b'));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'Bo' })).toBeDisabled();
    await user.press(screen.getByTestId('who-a'));
    expect(onChange).toHaveBeenCalledWith('a');
  });

  it('can be turned off as a whole', async () => {
    const onToggle = jest.fn();
    await render(
      <MultiChips options={options} value={['a']} onToggle={onToggle} idPrefix="who" disabled />,
    );
    await userEvent.setup().press(screen.getByTestId('who-a'));
    expect(onToggle).not.toHaveBeenCalled();
  });
});

describe('LinkRow', () => {
  it('reads its value to a screen reader', async () => {
    await render(<LinkRow title="Currency" value="RSD" onPress={jest.fn()} testID="currency" />);
    expect(screen.getByRole('button', { name: 'Currency, RSD' })).toBeOnTheScreen();
  });
});
