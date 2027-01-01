import { escapeXml } from './escape-xml';

it('writes text that can stand in XML', () => {
  expect(escapeXml('a<b> & "c"\u0000\u0007')).toBe('a&lt;b&gt; &amp; &quot;c&quot;');
});
