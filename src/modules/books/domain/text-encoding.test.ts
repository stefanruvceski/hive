import { decodePage, decodeText, isUtf8 } from './text-encoding';

const bytes = (...values: number[]) => Uint8Array.from(values);

it('takes UTF-8 as it is, with or without a mark', () => {
  const text = 'Čiča Žika 📚';
  expect(decodeText(new TextEncoder().encode(text))).toBe(text);
  expect(decodeText(bytes(0xef, 0xbb, 0xbf, 0x61))).toBe('a');
});

it('reads UTF-16 both ways round', () => {
  expect(decodeText(bytes(0xff, 0xfe, 0x0d, 0x01, 0x61, 0x00))).toBe('ča');
  expect(decodeText(bytes(0xfe, 0xff, 0x01, 0x0d, 0x00, 0x61))).toBe('ča');
});

it('tells old Latin and Cyrillic Serbian apart', () => {
  // "Šta čeka đak" in windows-1250, "Шта чека ђак" in windows-1251.
  const latin = bytes(0x8a, 0x74, 0x61, 0x20, 0xe8, 0x65, 0x6b, 0x61, 0x20, 0xf0, 0x61, 0x6b);
  const cyrillic = bytes(0xd8, 0xf2, 0xe0, 0x20, 0xf7, 0xe5, 0xea, 0xe0, 0x20, 0x90, 0xe0, 0xea);
  expect(decodeText(latin)).toBe('Šta čeka đak');
  expect(decodeText(cyrillic)).toBe('Шта чека ђак');
});

it('believes a file that names its encoding', () => {
  const start = [...'<?xml encoding="windows-1252"?>'].map((letter) => letter.charCodeAt(0));
  expect(decodeText(bytes(...start, 0xe9, 0x20)).endsWith('é ')).toBe(true);
});

it('handles a text longer than one call can take', () => {
  const long = new Uint8Array(100_000).fill(0xe8);
  expect(decodePage(long, 1250)).toBe('č'.repeat(100_000));
});

it.each([
  [bytes(0xc4, 0x8d), true],
  [bytes(0x61, 0xc4), true],
  [bytes(0xc4, 0x61), false],
  [bytes(0xff), false],
  [bytes(0xc0, 0x80), false],
])('%p is UTF-8: %p', (value, expected) => {
  expect(isUtf8(value)).toBe(expected);
});
