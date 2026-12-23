type Files = { readdirSync: (path: string, options: { recursive: true }) => string[] };
const { readdirSync } = jest.requireActual<Files>('fs');

// Metro goes through the extensions one by one and tries a platform only within each: with
// `foo.ts` next to `foo.android.tsx` it takes `foo.ts` on Android too, and says nothing.
it('a platform file and its default have the same extension', () => {
  const files = new Set(
    readdirSync('src', { recursive: true }).map((file) => file.replaceAll('\\', '/')),
  );
  const platform = [...files].filter((file) => /\.(android|ios)\.tsx?$/.test(file));
  expect(platform.length).toBeGreaterThan(0);
  const shadowed = platform.filter(
    (file) => !files.has(file.replace(/\.(android|ios)(\.tsx?)$/, '$2')),
  );
  expect(shadowed).toEqual([]);
});
