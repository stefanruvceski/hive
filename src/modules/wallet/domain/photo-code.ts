// Which of the codes in a picture Wallet uses (pure).
import { fromScanner, isDrawable } from './card-format';
import { verificationUrl } from './fiscal-parse';

/** A code as the phone reads it from a picture. */
type Found = { type: string | number; data: string; raw?: string };

/** The same shape the live camera reports. */
export type PhotoCode = { type: string; data: string };

/**
 * For a picture, Android gives ML Kit's number of the type and not its name as the live camera
 * does, whatever expo-camera's types say (`BarCodeScannerResultSerializer.toBundle`, 58.0.15).
 */
const mlKitTypes: Readonly<Record<string, string>> = {
  1: 'code128',
  2: 'code39',
  4: 'code93',
  8: 'codabar',
  16: 'datamatrix',
  32: 'ean13',
  64: 'ean8',
  128: 'itf14',
  256: 'qr',
  512: 'upc_a',
  1024: 'upc_e',
  2048: 'pdf417',
  4096: 'aztec',
};

const isCardNumber = ({ type, data }: PhotoCode) => {
  const format = fromScanner(type);
  return format !== null && isDrawable(format) && !data.includes('://');
};

/**
 * The code to use, null when there is none. A picture can show several: a receipt's link comes
 * first, then a number Hive can draw, so a card's barcode wins over the shop's web address by it.
 */
export function photoCode(found: readonly Found[]): PhotoCode | null {
  const codes = found
    // `raw` is Android's code as it is; there `data` is the text made for people.
    .map(({ type, data, raw }) => ({ type: mlKitTypes[type] ?? String(type), data: raw ?? data }))
    .filter(({ data }) => data);
  return (
    codes.find(({ data }) => verificationUrl(data) !== null) ??
    codes.find(isCardNumber) ??
    codes[0] ??
    null
  );
}
