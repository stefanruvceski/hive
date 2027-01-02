import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { remote } from '@/lib/api';
import { onPiccoBoxChange } from '@/lib/picco-box';

import { BooksReader } from './index';
import { renderScreen } from '../render';

const WORD = '0123456789abcdef0123456789abcdef';
const CODE = `hive-picco 1 https://box.example ${WORD} ${'A'.repeat(42)}w=`;

const mockSecrets = new Map<string, string>();
jest.mock('@/lib/secrets', () => ({
  readSecret: async (name: string) => mockSecrets.get(name) ?? null,
  writeSecret: async (name: string, value: string | null) => {
    if (value) mockSecrets.set(name, value);
    else mockSecrets.delete(name);
  },
}));
jest.mock('@/lib/api', () => ({
  ...jest.requireActual<typeof import('@/lib/api')>('@/lib/api'),
  remote: jest.fn(),
}));
jest.mock('expo-crypto', () => ({}));

let mockScan: (code: string) => void;
jest.mock('@/components/code-scanner', () => ({
  CodeScanner: ({ onScanned }: { onScanned: (code: string) => void }) => {
    mockScan = onScanned;
    return null;
  },
}));

const show = () =>
  renderScreen(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false, gcTime: Infinity },
            mutations: { gcTime: Infinity },
          },
        })
      }>
      <BooksReader />
    </QueryClientProvider>,
  );

async function scan(code: string) {
  await userEvent.setup().press(await screen.findByTestId('books-reader-scan'));
  await act(async () => mockScan(code));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSecrets.clear();
  jest.mocked(remote).mockResolvedValue({ status: 204, text: '' });
});

it('connects with the code on the Picco, and tells Health', async () => {
  const told = jest.fn();
  const stop = onPiccoBoxChange(told);
  await show();
  expect(await screen.findByTestId('books-reader-status')).toHaveTextContent(/not connected yet/);
  await scan(CODE);
  await waitFor(() =>
    expect(screen.getByTestId('books-reader-status')).toHaveTextContent('Your Picco is connected.'),
  );
  expect(mockSecrets.get('picco.box')).toBe(CODE);
  expect(screen.getByText(/It goes through box\.example/)).toBeOnTheScreen();
  expect(told).toHaveBeenCalledTimes(1);
  stop();
});

it('says so when it is another code', async () => {
  await show();
  await scan('https://example.com');
  expect(await screen.findByText(/isn’t the code from the Picco/)).toBeOnTheScreen();
  expect(remote).not.toHaveBeenCalled();
  expect(mockSecrets.size).toBe(0);
});

it('keeps nothing when the server does not let the phone in', async () => {
  jest.mocked(remote).mockResolvedValue({ status: 401, text: '' });
  await show();
  await scan(CODE);
  expect(await screen.findByText(/Scan the code again/)).toBeOnTheScreen();
  expect(mockSecrets.size).toBe(0);
});

it('forgets the Picco after a question', async () => {
  mockSecrets.set('picco.box', CODE);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await show();
  await userEvent.setup().press(await screen.findByTestId('books-reader-forget'));
  expect(mockSecrets.size).toBe(1);
  await act(async () => alert.mock.calls[0]?.[2]?.[1]?.onPress?.());
  await waitFor(() =>
    expect(screen.getByTestId('books-reader-status')).toHaveTextContent(/not connected yet/),
  );
  expect(mockSecrets.size).toBe(0);
});
