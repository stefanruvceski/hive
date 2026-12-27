import { render, screen } from '@testing-library/react-native';

import { SetsCard } from './sets-card';
import { exercise, session, testData } from '../../../domain/test-data';

const mockWidth = jest.fn(() => 360);
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth(), height: 780, scale: 3, fontScale: 1 }),
}));

const swing = exercise('kb-swing', [[16, 10]]);
const card = (row = swing, data = testData()) => (
  <SetsCard
    session={session('2026-12-22', [row])}
    exercise={row}
    data={data}
    onTick={jest.fn()}
    onEdit={jest.fn()}
  />
);
const parentOf = (testID: string) => screen.getByTestId(testID).parent;

describe('SetsCard', () => {
  // Side by side, 34 + 34 dp of buttons leave 29 dp: "10 reps" was drawn at about 8.
  it('puts weight and reps one above the other on a narrow phone', async () => {
    await render(card());
    expect(parentOf('health-set-0-kg')?.parent).toHaveStyle({ flexDirection: 'column' });
  });

  it('does not go on from the light bells of a lighter week', async () => {
    const data = testData({
      sessions: [
        session('2026-12-08', [exercise('kb-swing', [[24, 10]])]),
        session('2026-12-15', [exercise('kb-swing', [[16, 10]])]),
      ],
      deloadWeeks: new Set(['2026-12-14']),
    });
    await render(card(swing, data));
    expect(screen.getByTestId('health-hint')).toHaveTextContent(/^Last time 24 kg/);
  });

  it('keeps them side by side where they fit, and reps alone on any phone', async () => {
    mockWidth.mockReturnValue(411);
    await render(card());
    expect(parentOf('health-set-0-kg')?.parent).toHaveStyle({ flexDirection: 'row' });
    mockWidth.mockReturnValue(360);
    await screen.rerender(card({ ...swing, weights: 0 }));
    expect(parentOf('health-set-0-reps')?.parent).toHaveStyle({ flexDirection: 'row' });
  });
});
