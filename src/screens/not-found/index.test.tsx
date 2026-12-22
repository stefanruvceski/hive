import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';

import { NotFound } from './index';

jest.mock('expo-router', () => ({ router: { back: jest.fn(), replace: jest.fn() } }));

it('names the problem and leads Home without leaving itself behind', async () => {
  await render(<NotFound />);

  expect(screen.getByRole('heading', { name: 'Page not found' })).toBeOnTheScreen();
  await userEvent.setup().press(screen.getByRole('button', { name: 'Go to Home' }));
  expect(router.replace).toHaveBeenCalledWith('/');
});
