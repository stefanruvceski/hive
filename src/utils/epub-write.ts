// Makes an EPUB, one piece at a time: each chapter and picture leaves for storage as soon as it is
// added, so a long comic never has to fit in memory. Pure; tested in Books' domain/epub-write.test.ts,
// which reads the result back.
import { strToU8, Zip, ZipDeflate, ZipPassThrough } from 'fflate';

import { escapeXml } from './escape-xml';

export type Chapter = {
  /** For the table of contents; null leaves it out of there. */
  title: string | null;
  /** XHTML, as `toChapters` and the converters make it: already escaped. */
  body: string;
};

export const pictureTypes = {
  jpg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
} as const;
export type PictureType = keyof typeof pictureTypes;

export type EpubAbout = { id: string; title: string; author: string; language?: string };

/** The same book gives the same file, whenever it is made. */
const MADE = new Date(2026, 0, 1);

const css = `body{margin:0}p{margin:0 0 .5em}h1,h2,h3{margin:1em 0 .5em;page-break-after:avoid}
blockquote{margin:.5em 1em}pre{white-space:pre-wrap}img{max-width:100%;max-height:100%}
.page{text-align:center;margin:0}
.frame{text-align:center;margin:0;page-break-after:always}`;

const page = (title: string, body: string) =>
  `<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>${escapeXml(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>${body}</body></html>`;

/** A language as EPUB names them; "und" is its word for "not known". */
const languageOf = (language = '') =>
  /^[a-z]{2,3}(?:-[a-z\d]{2,8})*$/i.test(language) ? language : 'und';

export class EpubWriter {
  private readonly zip: Zip;
  private readonly chapters: { file: string; title: string | null }[] = [];
  private readonly pictures: { file: string; type: PictureType }[] = [];
  private cover: string | null = null;

  constructor(write: (bytes: Uint8Array) => void) {
    this.zip = new Zip((error, bytes) => {
      if (error) throw error;
      write(bytes);
    });
    // First and not packed: that is how a reader recognises the format.
    this.add('mimetype', strToU8('application/epub+zip'), false);
  }

  private add(name: string, bytes: Uint8Array, pack = true) {
    const file = pack ? new ZipDeflate(name, { level: 6 }) : new ZipPassThrough(name);
    file.mtime = MADE;
    this.zip.add(file);
    file.push(bytes, true);
  }

  private addText(name: string, text: string) {
    this.add(name, strToU8(text));
  }

  /** Gives the name to use in `<img src>`. */
  addPicture(bytes: Uint8Array, type: PictureType, isCover = false): string {
    const file = `p${this.pictures.length + 1}.${type}`;
    // Pictures are packed already.
    this.add(`OEBPS/${file}`, bytes, false);
    this.pictures.push({ file, type });
    if (isCover) this.cover = file;
    return file;
  }

  /**
   * Full pages one after the other in one chapter, so a reader turns them as fast as it can. A picture
   * has to be taller than half the screen: then even a reader that ignores the style puts each on a page
   * of its own. With a `title` the chapter stands in the table of contents.
   */
  addFrames(pictures: readonly string[], title: string | null = null) {
    const body = pictures
      .map((name) => `<p class="frame"><img src="${name}" alt=""/></p>`)
      .join('');
    this.addChapter({ title, body });
  }

  addChapter({ title, body }: Chapter) {
    const number = this.chapters.length + 1;
    const file = `c${number}.xhtml`;
    // A page must have some title, also one that is in no table of contents.
    this.addText(`OEBPS/${file}`, page(title ?? String(number), body));
    this.chapters.push({ file, title });
  }

  get isEmpty(): boolean {
    return this.chapters.length === 0;
  }

  /** Writes what ties it together. Nothing can be added after. */
  finish(about: EpubAbout) {
    const title = escapeXml(about.title);
    const named = this.chapters.flatMap(({ file, title: name }) => (name ? [{ file, name }] : []));
    const first = this.chapters[0];
    const contents = named.length > 0 || !first ? named : [{ file: first.file, name: about.title }];

    this.addText('META-INF/container.xml', CONTAINER);
    this.addText('OEBPS/style.css', css);
    this.addText(
      'OEBPS/nav.xhtml',
      page(
        about.title,
        `<nav epub:type="toc"><ol>${contents
          .map(({ file, name }) => `<li><a href="${file}">${escapeXml(name)}</a></li>`)
          .join('')}</ol></nav>`,
      ),
    );
    this.addText(
      'OEBPS/toc.ncx',
      `<?xml version="1.0" encoding="utf-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${escapeXml(about.id)}"/></head><docTitle><text>${title}</text></docTitle><navMap>${contents
        .map(
          ({ file, name }, index) =>
            `<navPoint id="n${index + 1}" playOrder="${index + 1}"><navLabel><text>${escapeXml(name)}</text></navLabel><content src="${file}"/></navPoint>`,
        )
        .join('')}</navMap></ncx>`,
    );
    this.addText('OEBPS/book.opf', this.opf(about, title));
    this.zip.end();
  }

  private opf(about: EpubAbout, title: string): string {
    const items = [
      '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
      '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>',
      '<item id="css" href="style.css" media-type="text/css"/>',
      ...this.chapters.map(
        ({ file }, index) =>
          `<item id="c${index + 1}" href="${file}" media-type="application/xhtml+xml"/>`,
      ),
      ...this.pictures.map(
        ({ file, type }, index) =>
          `<item id="p${index + 1}" href="${file}" media-type="${pictureTypes[type]}"${file === this.cover ? ' properties="cover-image"' : ''}/>`,
      ),
    ];
    const cover = this.pictures.findIndex(({ file }) => file === this.cover);
    return `<?xml version="1.0" encoding="utf-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">${escapeXml(about.id)}</dc:identifier><dc:title>${title}</dc:title>${about.author ? `<dc:creator>${escapeXml(about.author)}</dc:creator>` : ''}<dc:language>${languageOf(about.language)}</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta>${cover < 0 ? '' : `<meta name="cover" content="p${cover + 1}"/>`}</metadata><manifest>${items.join('')}</manifest><spine toc="ncx">${this.chapters
      .map((_, index) => `<itemref idref="c${index + 1}"/>`)
      .join('')}</spine></package>`;
  }
}

const CONTAINER =
  '<?xml version="1.0" encoding="utf-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>';
