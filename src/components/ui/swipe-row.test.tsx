import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { Text, View } from 'react-native';

import type { SwipeSide } from '@/utils/swipe';

import { SwipeRow } from './swipe-row';

// The swipe itself is a gesture Jest cannot perform: its release rules are tested in
// utils/swipe.test.ts and the whole flow by Maestro. Here: what the open row offers.
const onOpenChange = jest.fn();
const onEdit = jest.fn();
const onArchive = jest.fn();

const renderRow = (open: SwipeSide | null) =>
  render(
    <SwipeRow
      open={open}
      onOpenChange={onOpenChange}
      onEdit={onEdit}
      onArchive={onArchive}
      enabled
      name="Run"
      testID="swipe">
      <Text>Run</Text>
    </SwipeRow>,
  );

beforeEach(() => jest.clearAllMocks());

describe('SwipeRow', () => {
  it('hides its buttons from screen readers while closed', async () => {
    await renderRow(null);
    expect(screen.queryByTestId('swipe-archive')).toBeNull();
    expect(screen.queryByTestId('swipe-close')).toBeNull();
  });

  it('shows only Archive when opened towards the trailing edge', async () => {
    await renderRow('trailing');
    const user = userEvent.setup();

    expect(screen.queryByRole('button', { name: 'Edit Run' })).not.toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Archive Run' }));

    expect(onArchive).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(null);
  });

  it('shows Edit when opened towards the leading edge', async () => {
    await renderRow('leading');
    const user = userEvent.setup();

    await user.press(screen.getByTestId('swipe-edit'));

    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(null);
  });

  it('closes when the open row is tapped', async () => {
    await renderRow('trailing');
    const user = userEvent.setup();

    await user.press(screen.getByTestId('swipe-close'));

    expect(onOpenChange).toHaveBeenCalledWith(null);
    expect(onArchive).not.toHaveBeenCalled();
  });
});

describe('SwipeRow for a screen reader, which cannot swipe', () => {
  const renderPlain = (row: React.ComponentProps<typeof SwipeRow>['children']) =>
    render(
      <SwipeRow
        open={null}
        onOpenChange={onOpenChange}
        onEdit={onEdit}
        onArchive={onArchive}
        editLabel="Restore"
        archiveLabel="Delete"
        enabled
        name="Run"
        testID="swipe">
        {row}
      </SwipeRow>,
    );
  const act = (actionName: string) =>
    fireEvent(screen.getByTestId('row'), 'accessibilityAction', { nativeEvent: { actionName } });

  it('offers both actions on the row itself', async () => {
    await renderPlain(
      <View testID="row">
        <Text>Run</Text>
      </View>,
    );
    const row = screen.getByTestId('row');
    expect(row.props.accessible).toBe(true);
    expect(row.props.accessibilityActions).toEqual([
      { name: 'edit', label: 'Restore' },
      { name: 'archive', label: 'Delete' },
    ]);

    await act('edit');
    expect(onEdit).toHaveBeenCalledTimes(1);
    await act('archive');
    expect(onArchive).toHaveBeenCalledTimes(1);
  });

  it('hands the actions to a row that places them itself', async () => {
    await renderPlain((actions) => <Text testID="row" {...actions} />);
    await act('archive');
    expect(onArchive).toHaveBeenCalledTimes(1);
  });

  it('leaves a row that brings its own actions alone', async () => {
    await renderPlain(<View testID="row" accessibilityActions={[{ name: 'moveUp' }]} />);
    expect(screen.getByTestId('row').props.accessibilityActions).toEqual([{ name: 'moveUp' }]);
  });
});
