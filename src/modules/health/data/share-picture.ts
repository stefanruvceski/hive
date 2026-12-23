// Turns the drawn card into a PNG file and opens the share sheet.
import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

type Drawing = {
  toDataURL: (done: (base64: string) => void, options?: { width: number; height: number }) => void;
};

/** Pixels of the finished picture: 4 by 5, what social apps show largest. */
export const pictureSize = { width: 1080, height: 1350 } as const;

const TIMEOUT_MS = 10_000;

const base64Of = (drawing: Drawing) =>
  new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The picture took too long.')), TIMEOUT_MS);
    drawing.toDataURL((base64) => {
      clearTimeout(timer);
      resolve(base64);
    }, pictureSize);
  });

export async function sharePicture(drawing: Drawing | null, name: string): Promise<void> {
  if (!drawing) throw new Error('There is no picture.');
  const base64 = await base64Of(drawing);
  const bytes = Uint8Array.from(atob(base64.replace(/\s/g, '')), (char) => char.charCodeAt(0));
  const file = new File(Paths.cache, `${name}.png`);
  file.create({ overwrite: true });
  await file.write(bytes);
  await shareAsync(file.uri, { mimeType: 'image/png', UTI: 'public.png' });
}
