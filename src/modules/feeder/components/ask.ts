import { Alert } from 'react-native';

/** A question with Cancel; resolves with whether the user went on. */
export const ask = (
  title: string,
  message: string,
  confirm: string,
  destructive = false,
): Promise<boolean> =>
  new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        {
          text: confirm,
          style: destructive ? 'destructive' : 'default',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
