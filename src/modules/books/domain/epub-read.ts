// What an EPUB says about itself: title, author, cover, and whether it is copy-protected. Only the few
// small files that say so are unpacked. Pure; tested in epub-read.test.ts.
import { BookError } from './problems';
import { decodeText } from './text-encoding';
import { childrenOf, find, parseXml, textOf, type XmlNode } from './xml';
import { type ByteSource, readEntry, readZip, resolveName, type ZipEntry } from './zip';

const SMALL_FILE = 8 * 1024 * 1024;

export type EpubInfo = { title: string; author: string; cover: ZipEntry | null };

/** These only scramble fonts; the text stays open. */
const fontScrambling = [
  'http://www.idpf.org/2008/embedding',
  'http://ns.adobe.com/pdf/enc#RC',
] as const;

export async function readEpub(source: ByteSource): Promise<EpubInfo> {
  const entries = await readZip(source);
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  const read = async (name: string): Promise<XmlNode | null> => {
    const entry = byName.get(name);
    return entry ? parseXml(decodeText(await readEntry(source, entry, SMALL_FILE))) : null;
  };

  const locked = ['META-INF/rights.xml', 'META-INF/license.lcpl', 'META-INF/sinf.xml'];
  if (locked.some((name) => byName.has(name))) throw new BookError('protected');
  const encryption = await read('META-INF/encryption.xml');
  if (encryption && hidesText(encryption)) throw new BookError('protected');

  const container = await read('META-INF/container.xml');
  const opfName = find(container ?? undefined, 'rootfile')?.attributes['full-path'];
  const opf = opfName ? await read(opfName) : null;
  if (!opfName || !opf) throw new BookError('damaged');

  const metadata = find(opf, 'metadata');
  return {
    title: textOf(childrenOf(metadata, 'title')[0]),
    author: childrenOf(metadata, 'creator').map(textOf).filter(Boolean).join(', '),
    cover: coverOf(opf, (href) => byName.get(resolveName(opfName, href)) ?? null),
  };
}

function hidesText(encryption: XmlNode): boolean {
  const methods: string[] = [];
  const walk = (node: XmlNode) => {
    if (node.name === 'encryptionmethod') methods.push(node.attributes['algorithm'] ?? '');
    for (const child of node.children) if (typeof child !== 'string') walk(child);
  };
  walk(encryption);
  return methods.some((method) => !(fontScrambling as readonly string[]).includes(method));
}

/** EPUB 3 marks the cover, EPUB 2 names it in `<meta name="cover">`, and the rest only call it so. */
function coverOf(opf: XmlNode, entryOf: (href: string) => ZipEntry | null): ZipEntry | null {
  const items = childrenOf(find(opf, 'manifest'), 'item').filter(({ attributes }) =>
    /^image\/(?:jpeg|jpg|png|gif|webp)$/i.test(attributes['media-type'] ?? ''),
  );
  const named = childrenOf(find(opf, 'metadata'), 'meta').find(
    ({ attributes }) => attributes['name'] === 'cover',
  )?.attributes['content'];
  const item =
    items.find(({ attributes }) => /\bcover-image\b/.test(attributes['properties'] ?? '')) ??
    items.find(({ attributes }) => named !== undefined && attributes['id'] === named) ??
    items.find(({ attributes }) => /cover/i.test(`${attributes['id']} ${attributes['href']}`));
  const href = item?.attributes['href'];
  return href ? entryOf(href) : null;
}
