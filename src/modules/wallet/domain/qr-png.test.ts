import { unzlibSync } from 'fflate';
import { create } from 'qrcode/lib/core/qrcode';

import { qrPng } from './qr-png';

const url = 'https://suf.purs.gov.rs/v/?vl=A1B2C3';

type Png = { width: number; height: number; colorType: number; depth: number; pixels: Uint8Array };

/** Reads the grayscale PNG back and checks every chunk's CRC. */
function decode(png: Uint8Array): Png {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let offset = 8;
  let header: Omit<Png, 'pixels'> | null = null;
  const idat: number[] = [];
  while (offset < png.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...png.subarray(offset + 4, offset + 8));
    const data = png.subarray(offset + 8, offset + 8 + length);
    expect(view.getUint32(offset + 8 + length)).toBe(
      crc(png.subarray(offset + 4, offset + 8 + length)),
    );
    if (type === 'IHDR') {
      const h = new DataView(data.buffer, data.byteOffset, data.byteLength);
      header = {
        width: h.getUint32(0),
        height: h.getUint32(4),
        depth: data[8] ?? -1,
        colorType: data[9] ?? -1,
      };
    }
    if (type === 'IDAT') idat.push(...data);
    offset += 12 + length;
  }
  if (!header) throw new Error('no IHDR');
  return { ...header, pixels: unzlibSync(Uint8Array.from(idat)) };
}

function crc(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

describe('qrPng', () => {
  it('starts with the PNG signature', () => {
    expect(Array.from(qrPng(url).subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  });

  it('is an 8-bit grayscale image of the code with its quiet zone, scaled', () => {
    const modules = create(url, { errorCorrectionLevel: 'M' }).modules.size;

    const png = decode(qrPng(url, { scale: 3, margin: 4 }));

    expect(png).toMatchObject({ colorType: 0, depth: 8 });
    expect(png.width).toBe((modules + 8) * 3);
    expect(png.height).toBe(png.width);
  });

  it('draws dark modules black and the rest white', () => {
    const qr = create(url, { errorCorrectionLevel: 'M' }).modules;
    const scale = 2;
    const margin = 1;
    const png = decode(qrPng(url, { scale, margin }));
    const stride = png.width + 1; // filter byte + one byte per pixel
    const pixel = (x: number, y: number) => png.pixels[y * stride + 1 + x];

    for (let row = 0; row < qr.size; row++) {
      for (let col = 0; col < qr.size; col++) {
        const x = (col + margin) * scale + 1;
        const y = (row + margin) * scale + 1;
        expect(pixel(x, y)).toBe(qr.data[row * qr.size + col] === 1 ? 0 : 255);
      }
    }
    expect(pixel(0, 0)).toBe(255); // quiet zone
  });

  it('refuses an empty text', () => {
    expect(() => qrPng('')).toThrow();
  });

  it('encodes a different text as a different image', () => {
    expect(qrPng(url)).not.toEqual(qrPng(`${url}X`));
  });
});
