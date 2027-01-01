// The file for a 3D printer: 3MF, which keeps the parts apart, so that a slicer can give each its own color.
// Millimetres. Pure; tested in model-file.test.ts.
import { strToU8, zipSync } from 'fflate';

import { escapeXml } from '@/utils/escape-xml';

import { joined } from './solid';
import type { Part } from './statue';

/** The same statue gives the same file, whenever it is made. */
const MADE = new Date(2026, 0, 1);
const HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n';
const CORE = 'http://schemas.microsoft.com/3dmanufacturing/core/2015/02';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const TYPES = `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`;
const LINKS = `${HEAD}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`;

const short = (value: number) => String(Math.round(value * 1000) / 1000);

function partXml({ name, solids }: Part, id: number): string {
  const { points, faces } = joined(solids);
  const lines = [`<object id="${id}" type="model" name="${escapeXml(name)}"><mesh><vertices>`];
  for (let i = 0; i < points.length; i += 3) {
    const [x = 0, y = 0, z = 0] = points.slice(i, i + 3);
    lines.push(`<vertex x="${short(x)}" y="${short(y)}" z="${short(z)}"/>`);
  }
  lines.push('</vertices><triangles>');
  for (let i = 0; i < faces.length; i += 3) {
    lines.push(`<triangle v1="${faces[i]}" v2="${faces[i + 1]}" v3="${faces[i + 2]}"/>`);
  }
  lines.push('</triangles></mesh></object>');
  return lines.join('');
}

/** One object with the name of the statue, made of its parts. */
export function modelFile(title: string, parts: readonly Part[]): Uint8Array {
  const whole = parts.length + 1;
  const model = [
    `${HEAD}<model unit="millimeter" xml:lang="en-US" xmlns="${CORE}"><metadata name="Title">${escapeXml(title)}</metadata><resources>`,
    ...parts.map((part, i) => partXml(part, i + 1)),
    `<object id="${whole}" type="model" name="${escapeXml(title)}"><components>`,
    ...parts.map((_, i) => `<component objectid="${i + 1}"/>`),
    `</components></object></resources><build><item objectid="${whole}"/></build></model>`,
  ].join('');
  return zipSync(
    {
      '[Content_Types].xml': strToU8(TYPES),
      '_rels/.rels': strToU8(LINKS),
      '3D/3dmodel.model': strToU8(model),
    },
    { level: 1, mtime: MADE },
  );
}
