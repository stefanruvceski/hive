// Turns any web page or old e-book into clean chapters: only the tags a small reader draws are kept,
// written out again from scratch, so nothing in the source (a script, a broken tag) comes along. Pure;
// tested in html-chapters.test.ts.
import type { Chapter } from '@/utils/epub-write';
import { escapeXml } from '@/utils/escape-xml';

import { decodeEntities, isNode, textOf, type XmlNode } from './xml';

const words = (text: string) => new Set(text.split(' '));
/** Kept as they are. */
const inline = words('em strong i b u s sub sup code small');
const block = words('p h1 h2 h3 h4 h5 h6 blockquote pre ul ol dl table figure');
/** Only inside a block. */
const inner = words('li dt dd thead tbody tr th td figcaption');
/** Left out with everything in them. */
const dropped = words(
  'script style head title noscript template svg math iframe object embed form button input select textarea audio video canvas',
);

/** The name of a picture in the new book, or null to leave it out. */
export type PictureNames = (attributes: XmlNode['attributes']) => string | null;

/** One tag over a long chapter costs a small reader seconds, so a chapter ends here at the latest. */
const LONGEST = 200_000;

function picture(node: XmlNode, pictures: PictureNames): string {
  const name = pictures(node.attributes);
  const alt = escapeXml(node.attributes['alt'] ?? '');
  return name ? `<img src="${escapeXml(name)}" alt="${alt}"/>` : '';
}

/** What is inside, as XHTML. */
function write(node: XmlNode, pictures: PictureNames): string {
  return node.children
    .map((child) => {
      if (!isNode(child)) return escapeXml(child);
      const { name } = child;
      if (dropped.has(name)) return '';
      if (name === 'br') return '<br/>';
      if (name === 'hr') return '';
      if (name === 'img' || name === 'image') return picture(child, pictures);
      const inside = write(child, pictures);
      return inline.has(name) || inner.has(name) || block.has(name)
        ? `<${name}>${inside}</${name}>`
        : inside;
    })
    .join('');
}

const hasBlock = (node: XmlNode): boolean =>
  node.children.some(
    (child) =>
      isNode(child) &&
      !dropped.has(child.name) &&
      (block.has(child.name) ||
        child.name === 'hr' ||
        child.name === 'pagebreak' ||
        (!inline.has(child.name) && hasBlock(child))),
  );

const isBlank = (html: string) =>
  !/<img/.test(html) && html.replace(/<[^>]+>|\s|\u00a0/g, '') === '';

/** Old Kindle books have no headings, only a line in bold. */
function boldTitle(firstBlock: string): string | null {
  const line = /^<p><(b|strong)>([^<]{1,80})<\/\1><\/p>$/.exec(firstBlock)?.[2]?.trim();
  return line ? decodeEntities(line) : null;
}

export function toChapters(root: XmlNode, pictures: PictureNames): Chapter[] {
  const chapters: Chapter[] = [];
  let title: string | null = null;
  let body: string[] = [];
  let size = 0;
  let onlyHeadings = true;
  /** Text and inline tags that stand on their own, until the next block. */
  let loose = '';

  const add = (html: string) => {
    body.push(html);
    size += html.length;
    onlyHeadings &&= /^<h\d>/.test(html);
  };
  const endLoose = () => {
    if (!isBlank(loose)) add(`<p>${loose.trim()}</p>`);
    loose = '';
  };
  const endChapter = () => {
    endLoose();
    if (body.length > 0) {
      chapters.push({ title: title ?? boldTitle(body[0] ?? ''), body: body.join('\n') });
    }
    title = null;
    body = [];
    size = 0;
    onlyHeadings = true;
  };

  const walk = (node: XmlNode) => {
    for (const child of node.children) {
      if (!isNode(child)) {
        loose += escapeXml(child);
        continue;
      }
      const { name } = child;
      if (dropped.has(name)) continue;
      if (name === 'pagebreak') {
        endChapter();
      } else if (name === 'hr') {
        endLoose();
        add('<hr/>');
      } else if (block.has(name)) {
        endLoose();
        const heading = /^h[1-6]$/.test(name) ? textOf(child) : '';
        // A heading starts a chapter, unless the one before is only a heading too ("Part 1", "Chapter 1").
        if (heading && (name === 'h1' || name === 'h2') && !onlyHeadings) endChapter();
        if (heading && !title) title = heading.slice(0, 200);
        const html = `<${name}>${write(child, pictures)}</${name}>`;
        if (!isBlank(html)) add(html);
        if (size > LONGEST) endChapter();
      } else if (!inline.has(name) && name !== 'br' && name !== 'img' && name !== 'image') {
        if (hasBlock(child)) {
          endLoose();
          walk(child);
          endLoose();
        } else {
          // A `div` with only text in it is a paragraph; a `span` or a link is part of one.
          const own = /^(?:div|section|article|main|center|body|address)$/.test(name);
          if (own) endLoose();
          loose += write(child, pictures);
          if (own) endLoose();
        }
      } else {
        loose += write({ name: '', attributes: {}, children: [child] }, pictures);
      }
    }
  };
  walk(root);
  endChapter();
  return chapters;
}
