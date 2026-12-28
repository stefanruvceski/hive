import { act, fireEvent, screen } from '@testing-library/react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { getSharedPayloads } from 'expo-sharing';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { routeOfShare, sharedPhotos } from './shared-photos';

// The real router: a link to a route that is open already gives that screen new params instead of
// opening another one, and an unfinished sheet would get someone else's photos.

jest.mock('expo-sharing', () => ({ clearSharedPayloads: jest.fn(), getSharedPayloads: jest.fn() }));

/** Counts taps, so it shows whether it is still the same screen. */
function Sheet() {
  const { share } = useLocalSearchParams<{ share?: string }>();
  const [edits, setEdits] = useState(0);
  const photos = share ? sharedPhotos(share)?.join() : 'picked';
  return (
    <Pressable testID="sheet" onPress={() => setEdits(edits + 1)}>
      <Text testID="says">{`${photos}, ${edits} edits`}</Text>
    </Pressable>
  );
}

let openLink: (event: { url: string }) => void;

async function openHive(initialUrl: string) {
  // The router's own test setup replaces expo-linking with one that never hears of a link.
  Object.assign(jest.requireMock('expo-linking'), {
    addEventListener: (_: string, listener: typeof openLink) => {
      openLink = listener;
      return { remove: () => undefined };
    },
  });
  await renderRouter(
    {
      _layout: { unstable_settings: { anchor: 'index' }, default: () => <Stack /> },
      index: () => <Text>Home</Text>,
      'prints/edit': Sheet,
      'prints/shared/[share]': Sheet,
      '+native-intent': { redirectSystemPath: routeOfShare },
    },
    { initialUrl },
  );
}

const share = (...uris: string[]) => {
  jest
    .mocked(getSharedPayloads)
    .mockReturnValueOnce(uris.map((value) => ({ value, shareType: 'image' })));
  return act(async () => openLink({ url: 'hive://expo-sharing' }));
};
const edit = () => act(async () => fireEvent.press(screen.getByTestId('sheet')));
const back = () => act(async () => router.back());

beforeEach(() => {
  jest.mocked(getSharedPayloads).mockReset().mockReturnValue([]);
});

it('opens every share over the unfinished sheets, which stay as they were', async () => {
  await openHive('/');
  await act(async () => router.push('/prints/edit'));
  await edit();

  await share('content://1');
  expect(screen.getByTestId('says')).toHaveTextContent('content://1, 0 edits');
  await edit();
  await share('content://2');
  expect(screen.getByTestId('says')).toHaveTextContent('content://2, 0 edits');

  await back();
  expect(screen.getByTestId('says')).toHaveTextContent(/1 edits$/);
  await back();
  expect(screen.getByTestId('says')).toHaveTextContent('picked, 1 edits');
});

it('starts Hive on the shared photos, with Home under them', async () => {
  jest
    .mocked(getSharedPayloads)
    .mockReturnValueOnce([{ value: 'content://1', shareType: 'image' }]);
  await openHive('/');
  expect(screen.getByTestId('says')).toHaveTextContent('content://1, 0 edits');

  await back();
  expect(screen).toHavePathname('/');
});
