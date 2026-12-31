// Turns the bytes of an old text file into letters. Books from the web are often in the Windows code
// pages of their time, and Hermes only knows UTF-8. Pure; tested in text-encoding.test.ts.

/** What the bytes 0x80–0xFF mean in each. */
const pages = {
  /** Central European: Serbian in Latin letters. */
  1250:
    '€�‚�„…†‡�‰Š‹ŚŤŽŹ�‘’“”•–—�™š›śťžź\u00a0ˇ˘Ł¤Ą¦§¨©Ş«¬\u00ad®Ż°±˛ł´µ¶·¸ąş»Ľ˝ľż' +
    'ŔÁÂĂÄĹĆÇČÉĘËĚÍÎĎĐŃŇÓÔŐÖ×ŘŮÚŰÜÝŢßŕáâăäĺćçčéęëěíîďđńňóôőö÷řůúűüýţ˙',
  /** Cyrillic. */
  1251:
    'ЂЃ‚ѓ„…†‡€‰Љ‹ЊЌЋЏђ‘’“”•–—�™љ›њќћџ\u00a0ЎўЈ¤Ґ¦§Ё©Є«¬\u00ad®Ї°±Ііґµ¶·ё№є»јЅѕї' +
    'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмнопрстуфхцчшщъыьэюя',
  /** Western European. */
  1252:
    '€�‚ƒ„…†‡ˆ‰Š‹Œ�Ž��‘’“”•–—˜™š›œ�žŸ\u00a0¡¢£¤¥¦§¨©ª«¬\u00ad®¯°±²³´µ¶·¸¹º»¼½¾¿' +
    'ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþÿ',
} as const;

export type CodePage = keyof typeof pages;

const CHUNK = 8192;

/** Joined in pieces: one call with a whole book of arguments is too much for the engine. */
function join(codes: Uint16Array): string {
  let text = '';
  for (let at = 0; at < codes.length; at += CHUNK) {
    text += String.fromCharCode(...codes.subarray(at, at + CHUNK));
  }
  return text;
}

export function decodePage(bytes: Uint8Array, page: CodePage): string {
  const upper = Uint16Array.from({ length: 128 }, (_, index) => pages[page].charCodeAt(index));
  const codes = new Uint16Array(bytes.length);
  bytes.forEach((byte, index) => {
    codes[index] = byte < 0x80 ? byte : (upper[byte - 0x80] ?? 0xfffd);
  });
  return join(codes);
}

function decodeUtf16(bytes: Uint8Array, bigEndian: boolean): string {
  const codes = new Uint16Array(bytes.length >> 1);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let index = 0; index < codes.length; index += 1) {
    codes[index] = view.getUint16(index * 2, !bigEndian);
  }
  return join(codes);
}

/** Whether every byte fits UTF-8. `end` may cut a letter in half: that one does not count. */
export function isUtf8(bytes: Uint8Array): boolean {
  let at = 0;
  while (at < bytes.length) {
    const lead = bytes[at] ?? 0;
    const more =
      lead < 0x80
        ? 0
        : lead >= 0xc2 && lead < 0xe0
          ? 1
          : lead >= 0xe0 && lead < 0xf0
            ? 2
            : lead >= 0xf0 && lead < 0xf5
              ? 3
              : -1;
    if (more < 0) return false;
    for (let step = 1; step <= more; step += 1) {
      if (at + step >= bytes.length) return true;
      if (((bytes[at + step] ?? 0) & 0xc0) !== 0x80) return false;
    }
    at += more + 1;
  }
  return true;
}

/** In Cyrillic text nearly every letter is over 0xC0; in Latin text only a few are. */
function looksCyrillic(bytes: Uint8Array): boolean {
  let high = 0;
  let latin = 0;
  for (const byte of bytes.subarray(0, 20_000)) {
    if (byte >= 0xc0) high += 1;
    else if ((byte | 0x20) >= 0x61 && (byte | 0x20) <= 0x7a) latin += 1;
  }
  return high > latin;
}

/** The encoding a document names itself: `encoding="windows-1251"`, `charset=utf-8`. */
function declared(bytes: Uint8Array): CodePage | null {
  const start = join(Uint16Array.from(bytes.subarray(0, 1024)));
  const name = /(?:encoding|charset)\s*=\s*["']?\s*(?:windows-|cp)(125[012])/i.exec(start)?.[1];
  return name ? (Number(name) as CodePage) : null;
}

/** The text in `bytes`, without the mark some editors put first. */
export function decodeText(bytes: Uint8Array): string {
  const [first, second, third] = bytes;
  if (first === 0xef && second === 0xbb && third === 0xbf) {
    return new TextDecoder().decode(bytes.subarray(3));
  }
  if (first === 0xff && second === 0xfe) return decodeUtf16(bytes.subarray(2), false);
  if (first === 0xfe && second === 0xff) return decodeUtf16(bytes.subarray(2), true);
  if (isUtf8(bytes)) return new TextDecoder().decode(bytes);
  return decodePage(bytes, declared(bytes) ?? (looksCyrillic(bytes) ? 1251 : 1250));
}
