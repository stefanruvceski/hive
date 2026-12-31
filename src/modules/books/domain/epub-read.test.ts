import { readEpub } from './epub-read';
import { epubOf, sourceOf, zipOf } from './testing/bytes';

const about =
  '<metadata><dc:title>Seobe</dc:title><dc:creator>Miloš Crnjanski</dc:creator><dc:creator>B. B.</dc:creator>';
const image = (id: string, href: string, more = '') =>
  `<item id="${id}" href="${href}" media-type="image/jpeg" ${more}/>`;

it.each([
  [
    'EPUB 3',
    `${about}</metadata><manifest>${image('a', 'x.jpg')}${image('b', 'img/c.jpg', 'properties="cover-image"')}</manifest>`,
  ],
  [
    'EPUB 2',
    `${about}<meta name="cover" content="b"/></metadata><manifest>${image('a', 'x.jpg')}${image('b', 'img/c.jpg')}</manifest>`,
  ],
  [
    'only its name',
    `${about}</metadata><manifest>${image('a', 'x.jpg')}${image('MyCover', 'img/c.jpg')}</manifest>`,
  ],
])('finds the title, the authors and the cover (%s)', async (_name, opf) => {
  const file = epubOf(opf, { 'OPS/img/c.jpg': 'jpg', 'OPS/x.jpg': 'x' });
  await expect(readEpub(sourceOf(file))).resolves.toMatchObject({
    title: 'Seobe',
    author: 'Miloš Crnjanski, B. B.',
    cover: { name: 'OPS/img/c.jpg' },
  });
});

it('does without a cover and a title', async () => {
  await expect(readEpub(sourceOf(epubOf('<metadata/><manifest/>')))).resolves.toEqual({
    title: '',
    author: '',
    cover: null,
  });
});

it.each([
  ['Adobe', { 'META-INF/rights.xml': '<rights/>' }],
  ['LCP', { 'META-INF/license.lcpl': '{}' }],
  [
    'any other',
    {
      'META-INF/encryption.xml':
        '<encryption><EncryptedData><EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/></EncryptedData></encryption>',
    },
  ],
])('says that a book is copy-protected (%s)', async (_name, more) => {
  await expect(readEpub(sourceOf(epubOf(about, more)))).rejects.toMatchObject({
    problem: 'protected',
  });
});

it('does not take scrambled fonts for copy protection', async () => {
  const file = epubOf(`${about}</metadata>`, {
    'META-INF/encryption.xml':
      '<encryption><EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/></encryption>',
  });
  await expect(readEpub(sourceOf(file))).resolves.toMatchObject({ title: 'Seobe' });
});

it('says that a book without its description is damaged', async () => {
  const file = zipOf({ 'META-INF/container.xml': '<container/>' });
  await expect(readEpub(sourceOf(file))).rejects.toMatchObject({ problem: 'damaged' });
});
