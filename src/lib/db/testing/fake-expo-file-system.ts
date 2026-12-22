// Jest only, never bundled: the slice of expo-file-system that src/lib/db uses, over the databases
// of ./node-expo-sqlite.ts and a map of other files:
//
//   jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));

import { testDatabases } from './node-expo-sqlite';

/** Files that are not databases: their text by path. */
export const testFiles = new Map<string, string>();

const pathOf = (...parts: (string | { uri: string })[]) =>
  parts
    .map((part) => (typeof part === 'string' ? part : part.uri))
    .join('/')
    .replace(/^file:\/\//, '')
    .replace(/(.)\/+$/, '$1');

export class File {
  private path: string;
  constructor(...parts: (string | { uri: string })[]) {
    this.path = pathOf(...parts);
  }
  get uri() {
    return `file://${this.path}`;
  }
  get name() {
    return this.path.split('/').at(-1) ?? '';
  }
  get exists() {
    return testDatabases.has(this.path) || testFiles.has(this.path);
  }
  get size() {
    return testDatabases.has(this.path) ? 4096 : (testFiles.get(this.path)?.length ?? 0);
  }
  delete() {
    if (!this.exists) throw new Error(`${this.path} does not exist`);
    testDatabases.delete(this.path);
    testFiles.delete(this.path);
  }
  rename(name: string) {
    const next = [...this.path.split('/').slice(0, -1), name].join('/');
    const db = testDatabases.get(this.path);
    if (!db) throw new Error(`${this.path} is not a database`);
    testDatabases.delete(this.path);
    testDatabases.set(next, db);
    this.path = next;
  }
}

export class Directory {
  private readonly path: string;
  constructor(...parts: (string | { uri: string })[]) {
    this.path = pathOf(...parts);
  }
  get uri() {
    return `file://${this.path}`;
  }
  get exists() {
    return true;
  }
  create() {}
  list() {
    return [...testDatabases.keys(), ...testFiles.keys()]
      .filter((path) => path.split('/').slice(0, -1).join('/') === this.path)
      .map((path) => new File(path));
  }
}

export const Paths = { cache: new Directory('/data/cache') };
