import { act, fireEvent, screen } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { useState } from 'react';
import { Alert, Pressable, Text } from 'react-native';

import { useConfirmDiscard } from './use-confirm-discard';

// The real router, not a mock of it: what a blocked navigation does is the router's own business,
// and it changed under us once (SDK 58: every form stayed open after Save and after Discard).

function Form() {
  const [name, setName] = useState('');
  const leave = useConfirmDiscard({ name });
  return (
    <>
      <Pressable testID="type" onPress={() => setName('Rent')} />
      <Pressable testID="save" onPress={() => leave(() => router.back())} />
      <Pressable testID="save-and-show" onPress={() => leave(() => router.replace('/list'))} />
    </>
  );
}

async function openForm() {
  await renderRouter(
    {
      _layout: () => <Stack />,
      index: () => <Text>Home</Text>,
      list: () => <Text>List</Text>,
      form: Form,
    },
    { initialUrl: '/' },
  );
  await act(async () => router.push('/form'));
  expect(screen).toHavePathname('/form');
}

const press = (id: string) => act(async () => fireEvent.press(screen.getByTestId(id)));
const back = () => act(async () => router.back());

beforeEach(() => {
  jest.spyOn(Alert, 'alert').mockReset();
});

it('closes a changed form after a save, without asking', async () => {
  await openForm();
  await press('type');
  await press('save');
  expect(screen).toHavePathname('/');
  expect(Alert.alert).not.toHaveBeenCalled();
});

it('gives way to another screen after a save, without asking', async () => {
  await openForm();
  await press('type');
  await press('save-and-show');
  expect(screen).toHavePathname('/list');
  expect(Alert.alert).not.toHaveBeenCalled();

  await back();
  expect(screen).toHavePathname('/');
});

it('keeps a changed form open on Back, and closes it on Discard', async () => {
  await openForm();
  await press('type');
  await back();
  expect(screen).toHavePathname('/form');
  expect(Alert.alert).toHaveBeenCalledTimes(1);

  const buttons = jest.mocked(Alert.alert).mock.calls[0]?.[2] ?? [];
  await act(async () => buttons.find((button) => button.text === 'Discard')?.onPress?.());
  expect(screen).toHavePathname('/');
  expect(Alert.alert).toHaveBeenCalledTimes(1);
});

it('asks again after Keep editing', async () => {
  await openForm();
  await press('type');
  await back();
  await back();
  expect(screen).toHavePathname('/form');
  expect(Alert.alert).toHaveBeenCalledTimes(2);
});

it('lets an untouched form go', async () => {
  await openForm();
  await back();
  expect(screen).toHavePathname('/');
  expect(Alert.alert).not.toHaveBeenCalled();
});
