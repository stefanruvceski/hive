import {
  charset,
  collection,
  decodeResponse,
  encodeRequest,
  integer,
  IppFormatError,
  keyword,
  language,
  mimeType,
  uri,
} from './message';
import { cp1500PrinterAnswer } from './testing/cp1500-answer';

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
const bytesOf = (text: string) =>
  Uint8Array.from(text.replace(/\s/g, '').match(/../g) ?? [], (b) => parseInt(b, 16));

describe('encodeRequest', () => {
  it('writes the header, the groups and the document (RFC 8010)', () => {
    const request = encodeRequest({
      operation: 'print-job',
      requestId: 7,
      operationAttributes: [charset('attributes-charset', 'utf-8')],
      jobAttributes: [integer('copies', 2)],
      document: Uint8Array.of(0xff, 0xd8),
    });

    expect(hex(request)).toBe(
      [
        '0101' + '0002' + '00000007', // version 1.1, Print-Job, request 7
        '01' + '47' + '0012' + hex(new TextEncoder().encode('attributes-charset')),
        '0005' + hex(new TextEncoder().encode('utf-8')),
        '02' + '21' + '0006' + hex(new TextEncoder().encode('copies')) + '0004' + '00000002',
        '03' + 'ffd8',
      ].join(''),
    );
  });

  it('leaves the job group out when there is nothing in it', () => {
    const request = encodeRequest({
      operation: 'get-printer-attributes',
      requestId: 1,
      operationAttributes: [],
    });

    expect(hex(request)).toBe('0101000b00000001' + '01' + '03');
  });

  it('repeats a value without its name, and closes a collection', () => {
    const several = encodeRequest({
      operation: 'get-printer-attributes',
      requestId: 1,
      operationAttributes: [keyword('a', 'x', 'y')],
    });
    const nested = encodeRequest({
      operation: 'validate-job',
      requestId: 1,
      operationAttributes: [],
      jobAttributes: [collection('m', [integer('t', 0)])],
    });

    expect(hex(several)).toContain('44' + '000161' + '000178' + '44' + '0000' + '000179');
    expect(hex(nested)).toContain(
      '34' +
        '00016d' +
        '0000' +
        '4a' +
        '0000' +
        '000174' +
        '21' +
        '0000' +
        '000400000000' +
        '37' +
        '0000' +
        '0000',
    );
  });

  it('counts the bytes of a value, not its characters', () => {
    const request = encodeRequest({
      operation: 'print-job',
      requestId: 1,
      operationAttributes: [uri('n', 'ž')],
    });

    expect(hex(request)).toContain('00016e' + '0002' + 'c5be');
  });
});

describe('decodeResponse', () => {
  it('reads what a real CP1500 says about itself', () => {
    const answer = decodeResponse(cp1500PrinterAnswer());

    expect(answer).toMatchObject({ status: 0, requestId: 1 });
    expect(answer.attributes).toMatchObject({
      'printer-state': [3],
      'printer-state-reasons': ['none'],
      'printer-is-accepting-jobs': [true],
      'media-ready': ['jpn_hagaki_100x148mm'],
      'copies-supported': [{ lower: 1, upper: 99 }],
      'printer-resolution-default': [{ x: 300, y: 300 }],
      'document-format-supported': [
        'image/urf',
        'application/octet-stream',
        'image/jpeg',
        'image/pwg-raster',
      ],
    });
    // Two papers, each with a collection in it: the printer's white border, then borderless.
    expect(answer.attributes['media-col-ready']).toMatchObject([
      {
        'media-size': [{ 'x-dimension': [10000], 'y-dimension': [14800] }],
        'media-top-margin': [370],
      },
      {
        'media-size': [{ 'x-dimension': [10000], 'y-dimension': [14800] }],
        'media-top-margin': [0],
      },
    ]);
  });

  it('reads back what encodeRequest wrote', () => {
    const { attributes } = decodeResponse(
      encodeRequest({
        operation: 'print-job',
        requestId: 1,
        operationAttributes: [language('l', 'en'), mimeType('f', 'image/jpeg')],
        jobAttributes: [collection('m', [integer('t', -5)])],
      }),
    );

    expect(attributes).toEqual({ l: ['en'], f: ['image/jpeg'], m: [{ t: [-5] }] });
  });

  it('keeps the jobs of a list apart', () => {
    const text = (name: string, value: string) =>
      '42' + `000${name.length}${hex(new TextEncoder().encode(name))}0001` + value;
    const { jobs, attributes } = decodeResponse(
      bytesOf(
        `0101 0000 00000001 01 ${text('c', '75')} 02 ${text('n', '61')} 02 ${text('n', '62')} 03`,
      ),
    );

    expect(jobs).toEqual([{ n: ['a'] }, { n: ['b'] }]);
    expect(attributes).toMatchObject({ c: ['u'] });
    expect(decodeResponse(cp1500PrinterAnswer()).jobs).toEqual([]);
  });

  it.each([
    ['nothing', ''],
    ['a header alone', '0101 0000 00000001'],
    ['a value that ends early', '0101 0000 00000001 04 44 0001 61 0009 78'],
    ['a number of the wrong size', '0101 0000 00000001 04 21 0001 61 0001 05 03'],
    ['a collection that never ends', '0101 0000 00000001 04 34 0001 61 0000 03'],
    ['a value before any name', '0101 0000 00000001 04 44 0000 0001 78 03'],
  ])('refuses %s', (_, bytes) => {
    expect(() => decodeResponse(bytesOf(bytes))).toThrow(IppFormatError);
  });

  it('refuses a web page and collections nested without end', () => {
    const page = new TextEncoder().encode('<html><body>401 Unauthorized</body></html>');
    const deep = bytesOf(
      '0101 0000 00000001 04 34 0001 61 0000' + '4a 0000 0001 62 34 0000 0000'.repeat(500),
    );

    expect(() => decodeResponse(page)).toThrow(IppFormatError);
    expect(() => decodeResponse(deep)).toThrow(IppFormatError);
  });
});
