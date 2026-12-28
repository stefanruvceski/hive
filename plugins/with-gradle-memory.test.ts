import { withMemory } from './with-gradle-memory';

test('replaces the memory of the template and leaves the other lines alone', () => {
  const other = { type: 'property', key: 'hermesEnabled', value: 'true' };
  const comment = { type: 'comment', value: 'org.gradle.jvmargs' };
  const template = { type: 'property', key: 'org.gradle.jvmargs', value: '-Xmx2048m' };

  expect(withMemory([comment, template, other], '-Xmx4g')).toEqual([
    comment,
    other,
    { ...template, value: '-Xmx4g' },
  ]);
});
