// The Markdown people write notes in: headings, paragraphs, lists, quotes, code, emphasis. Pure; tested
// in markdown.test.ts. The result goes through `toChapters`, which keeps only clean tags.
import { escapeXml } from '@/utils/escape-xml';

/**
 * Marks inside a line. Code first, so what is in it is left alone. Each reaches only so far: a mark that
 * is never closed would otherwise be looked for through the whole text, over and over.
 */
function inline(text: string): string {
  return text
    .split(/(`[^`\n]{1,500}`)/)
    .map((piece) => {
      if (/^`[^`]+`$/.test(piece)) return `<code>${escapeXml(piece.slice(1, -1))}</code>`;
      return escapeXml(piece)
        .replace(/!\[([^\]\n]{0,500})\]\([^)\n]{0,2000}\)/g, '$1')
        .replace(/\[([^\]\n]{1,500})\]\([^)\n]{0,2000}\)/g, '$1')
        .replace(/(\*\*|__)(?=\S)([^\n]{0,1000}?\S)\1/g, '<strong>$2</strong>')
        .replace(/(^|[^\w*])\*(?=\S)([^*\n]{0,1000}?\S)\*(?!\w)/g, '$1<em>$2</em>')
        .replace(/(^|[^\w_])_(?=\S)([^_\n]{0,1000}?\S)_(?!\w)/g, '$1<em>$2</em>');
    })
    .join('');
}

/** "## Title ##" says "Title". */
function headingText(line: string): string {
  const text = line.trim();
  let end = text.length;
  while (text[end - 1] === '#') end -= 1;
  return text.slice(0, end).trimEnd();
}

const LIST = /^\s{0,3}(?:([-*+])|\d{1,3}[.)])\s+(.*)$/;

export function markdownToHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let paragraph: string[] = [];
  let quote: string[] = [];
  const open: { list: { tag: 'ul' | 'ol'; items: string[] } | null } = { list: null };

  const end = () => {
    if (paragraph.length > 0) out.push(`<p>${inline(paragraph.join(' '))}</p>`);
    if (quote.length > 0) out.push(`<blockquote><p>${inline(quote.join(' '))}</p></blockquote>`);
    if (open.list) {
      const items = open.list.items.map((item) => `<li>${inline(item)}</li>`).join('');
      out.push(`<${open.list.tag}>${items}</${open.list.tag}>`);
    }
    paragraph = [];
    quote = [];
    open.list = null;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    const heading = /^\s{0,3}(#{1,6})\s+(.*)$/.exec(line);
    const item = LIST.exec(line);
    if (/^\s{0,3}```/.test(line)) {
      end();
      const code: string[] = [];
      for (
        index += 1;
        index < lines.length && !/^\s{0,3}```/.test(lines[index] ?? '');
        index += 1
      ) {
        code.push(lines[index] ?? '');
      }
      out.push(`<pre>${escapeXml(code.join('\n'))}</pre>`);
    } else if (line.trim() === '') {
      end();
    } else if (heading) {
      end();
      const level = heading[1]?.length ?? 1;
      out.push(`<h${level}>${inline(headingText(heading[2] ?? ''))}</h${level}>`);
    } else if (/^\s{0,3}(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/.test(line)) {
      end();
      out.push('<hr>');
    } else if (item) {
      const tag = item[1] ? 'ul' : 'ol';
      if (open.list?.tag !== tag) end();
      open.list ??= { tag, items: [] };
      open.list.items.push(item[2] ?? '');
    } else if (/^\s{0,3}>/.test(line)) {
      if (quote.length === 0) end();
      quote.push(line.replace(/^\s{0,3}>\s?/, ''));
    } else if (open.list) {
      // A line without a mark goes on with the last item.
      open.list.items.push(`${open.list.items.pop() ?? ''} ${line.trim()}`);
    } else {
      if (quote.length > 0) end();
      paragraph.push(line.trim());
    }
  }
  end();
  return out.join('\n');
}
