// Internet Printing Protocol messages, as bytes (RFC 8010 encoding, RFC 8011 names). Pure: nothing
// here opens a connection. What a certain printer needs is the caller's business.

/** The bytes are not an IPP answer, or it ends too early. */
export class IppFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IppFormatError';
  }
}

const operations = {
  'print-job': 0x0002,
  'validate-job': 0x0004,
  'cancel-job': 0x0008,
  'get-job-attributes': 0x0009,
  'get-jobs': 0x000a,
  'get-printer-attributes': 0x000b,
} as const;
export type IppOperation = keyof typeof operations;

const Tag = {
  operationGroup: 0x01,
  jobGroup: 0x02,
  end: 0x03,
  /** Everything below is a delimiter (a group starts), everything from here on a value. */
  firstValue: 0x10,
  integer: 0x21,
  boolean: 0x22,
  enum: 0x23,
  resolution: 0x32,
  range: 0x33,
  beginCollection: 0x34,
  endCollection: 0x37,
  /** Everything from here on is text of some kind. */
  firstText: 0x40,
  name: 0x42,
  keyword: 0x44,
  uri: 0x45,
  charset: 0x47,
  language: 0x48,
  mimeType: 0x49,
  memberName: 0x4a,
} as const;

/** One attribute, encoded. Made by `keyword()`, `integer()`… below. */
export type IppAttribute = { name: string; values: { tag: number; bytes: Uint8Array }[] };

/** `null`: a kind of value nobody here reads (a date, an octet string), or "no value". */
export type IppValue =
  | number
  | boolean
  | string
  | { lower: number; upper: number }
  | { x: number; y: number }
  | IppAttributes
  | null;
export type IppAttributes = { [name: string]: IppValue[] };

export type IppRequest = {
  operation: IppOperation;
  requestId: number;
  operationAttributes: readonly IppAttribute[];
  jobAttributes?: readonly IppAttribute[];
  /** The file to print. */
  document?: Uint8Array;
};

export type IppResponse = {
  /** Below 0x0100: it worked. */
  status: number;
  requestId: number;
  /** Of every group together, for an answer about one thing. In a list of jobs the last one wins. */
  attributes: IppAttributes;
  /** One for each job in the answer, in the printer's order. */
  jobs: IppAttributes[];
};

const int32 = (value: number) => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setInt32(0, value);
  return bytes;
};
const uint16 = (value: number) => Uint8Array.of(value >> 8, value & 0xff);
const utf8 = (text: string) => new TextEncoder().encode(text);
const nothing = new Uint8Array(0);

const textual =
  (tag: number) =>
  (name: string, ...values: string[]): IppAttribute => ({
    name,
    values: values.map((value) => ({ tag, bytes: utf8(value) })),
  });

export const nameText = textual(Tag.name);
export const keyword = textual(Tag.keyword);
export const uri = textual(Tag.uri);
export const charset = textual(Tag.charset);
export const language = textual(Tag.language);
export const mimeType = textual(Tag.mimeType);
export const integer = (name: string, value: number): IppAttribute => ({
  name,
  values: [{ tag: Tag.integer, bytes: int32(value) }],
});

/** A value made of named values, e.g. `media-col`. */
export const collection = (name: string, members: readonly IppAttribute[]): IppAttribute => ({
  name,
  values: [
    { tag: Tag.beginCollection, bytes: nothing },
    ...members.flatMap((member) => [
      { tag: Tag.memberName, bytes: utf8(member.name) },
      ...member.values,
    ]),
    { tag: Tag.endCollection, bytes: nothing },
  ],
});

function join(parts: readonly Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

/** Only the first value carries the name; the others are "more of the same". */
const encodeAttribute = ({ name, values }: IppAttribute): Uint8Array[] =>
  values.flatMap(({ tag, bytes }, index) => {
    const label = index === 0 ? utf8(name) : nothing;
    return [Uint8Array.of(tag), uint16(label.length), label, uint16(bytes.length), bytes];
  });

/** Version 1.1, which every IPP printer speaks. */
export function encodeRequest(request: IppRequest): Uint8Array {
  const { operationAttributes, jobAttributes = [], document = nothing } = request;
  return join([
    Uint8Array.of(1, 1),
    uint16(operations[request.operation]),
    int32(request.requestId),
    Uint8Array.of(Tag.operationGroup),
    ...operationAttributes.flatMap(encodeAttribute),
    ...(jobAttributes.length > 0 ? [Uint8Array.of(Tag.jobGroup)] : []),
    ...jobAttributes.flatMap(encodeAttribute),
    Uint8Array.of(Tag.end),
    document,
  ]);
}

type RawValue = { tag: number; name: string; bytes: Uint8Array };

/** Reads forward and never past the end: the answer comes from another device. */
class Reader {
  private at = 0;
  private readonly view: DataView;

  constructor(private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  private take(length: number): number {
    const start = this.at;
    if (start + length > this.bytes.length) throw new IppFormatError('The answer ends too early');
    this.at += length;
    return start;
  }

  uint8 = () => this.view.getUint8(this.take(1));
  uint16 = () => this.view.getUint16(this.take(2));
  uint32 = () => this.view.getUint32(this.take(4));

  private counted(): Uint8Array {
    const length = this.uint16();
    const start = this.take(length);
    return this.bytes.subarray(start, start + length);
  }

  /** What follows a value's tag. */
  value(tag: number): RawValue {
    return { tag, name: new TextDecoder().decode(this.counted()), bytes: this.counted() };
  }
}

function plainValue({ tag, bytes }: RawValue): IppValue {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sized = (length: number) => {
    if (bytes.length !== length) throw new IppFormatError('A value has the wrong size');
    return view;
  };
  if (tag >= Tag.firstText) return new TextDecoder().decode(bytes);
  if (tag === Tag.integer || tag === Tag.enum) return sized(4).getInt32(0);
  if (tag === Tag.boolean) return sized(1).getUint8(0) === 1;
  if (tag === Tag.range) return { lower: sized(8).getInt32(0), upper: view.getInt32(4) };
  if (tag === Tag.resolution) return { x: sized(9).getInt32(0), y: view.getInt32(4) };
  return null;
}

/** Real answers go two deep (`media-col` → `media-size`). */
const MAX_DEPTH = 8;

function collectionValue(reader: Reader, depth: number): IppAttributes {
  if (depth > MAX_DEPTH) throw new IppFormatError('Collections are nested too deep');
  const members: IppAttributes = {};
  let current: IppValue[] | undefined;
  for (;;) {
    const tag = reader.uint8();
    if (tag < Tag.firstValue) throw new IppFormatError('A collection never ends');
    const raw = reader.value(tag);
    if (tag === Tag.endCollection) return members;
    if (tag === Tag.memberName) {
      current = members[new TextDecoder().decode(raw.bytes)] = [];
      continue;
    }
    if (!current) throw new IppFormatError('A value comes before its name');
    current.push(
      tag === Tag.beginCollection ? collectionValue(reader, depth + 1) : plainValue(raw),
    );
  }
}

/** Reads a printer's answer; `IppFormatError` when the bytes are anything else. */
export function decodeResponse(bytes: Uint8Array): IppResponse {
  const reader = new Reader(bytes);
  const major = reader.uint8();
  reader.uint8();
  if (major !== 1 && major !== 2) throw new IppFormatError('This is not an IPP answer');
  const status = reader.uint16();
  const requestId = reader.uint32();
  const attributes: IppAttributes = {};
  const jobs: IppAttributes[] = [];
  let job: IppAttributes | undefined;
  let current: IppValue[] | undefined;
  for (;;) {
    const tag = reader.uint8();
    if (tag === Tag.end) return { status, requestId, attributes, jobs };
    if (tag < Tag.firstValue) {
      current = undefined;
      job = tag === Tag.jobGroup ? {} : undefined;
      if (job) jobs.push(job);
      continue;
    }
    const raw = reader.value(tag);
    if (raw.name !== '') {
      current = attributes[raw.name] = [];
      if (job) job[raw.name] = current;
    }
    if (!current) throw new IppFormatError('A value comes before its name');
    current.push(tag === Tag.beginCollection ? collectionValue(reader, 1) : plainValue(raw));
  }
}
