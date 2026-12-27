import { cardFormats, fromScanner, scannerTypes } from './card-format';
import { photoCode } from './photo-code';

const receipt = 'https://suf.purs.gov.rs/v/?vl=A1b2';

describe('photoCode', () => {
  it('is null for a picture without a readable code', () => {
    expect(photoCode([])).toBeNull();
    expect(photoCode([{ type: 'qr', data: '' }])).toBeNull();
  });

  it("knows ML Kit's number of every card type, which Android gives instead of the name", () => {
    const numbers = Array.from({ length: 13 }, (_, bit) => 2 ** bit);
    const formats = numbers.map((type) => fromScanner(photoCode([{ type, data: '1' }])!.type));

    expect(new Set(formats)).toEqual(new Set(cardFormats));
    expect(photoCode([{ type: 256, data: '1' }])?.type).toBe('qr');
    expect(photoCode([{ type: 32, data: '1' }])?.type).toBe('ean13');
  });

  it('keeps the names iOS gives', () => {
    for (const type of scannerTypes) expect(photoCode([{ type, data: '1' }])?.type).toBe(type);
  });

  it('takes the code as it is, not the text Android makes for people', () => {
    expect(photoCode([{ type: 256, data: 'Home', raw: 'WIFI:S:Home;;' }])?.data).toBe(
      'WIFI:S:Home;;',
    );
  });

  it('prefers the link of a receipt, wherever it is in the picture', () => {
    const advert = { type: 256, data: 'https://shop.example/app' };
    expect(photoCode([advert, { type: 256, data: receipt }])?.data).toBe(receipt);
  });

  it("prefers a card's number over a web address or a type Hive cannot draw", () => {
    const number = { type: 32, data: '4006381333931' };
    const address = { type: 256, data: 'https://shop.example' };
    expect(photoCode([address, number])).toEqual({ type: 'ean13', data: '4006381333931' });
    expect(photoCode([{ type: 2048, data: 'PDF' }, number])?.type).toBe('ean13');
    // A program whose QR code is a link still works when it is the only code.
    expect(photoCode([address])?.data).toBe('https://shop.example');
  });
});
