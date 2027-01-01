// Every query key of Books comes from here (07 §1).
export const booksKeys = {
  all: ['books'] as const,
  items: () => [...booksKeys.all, 'items'] as const,
  sends: () => [...booksKeys.all, 'sends'] as const,
  sendsOf: (itemId: string) => [...booksKeys.sends(), itemId] as const,
  readers: () => [...booksKeys.all, 'readers'] as const,
  lastReader: () => [...booksKeys.all, 'last-reader'] as const,
  prefs: () => [...booksKeys.all, 'prefs'] as const,
  /** What BOOX says: never needed to read or to send over Wi-Fi. */
  account: () => [...booksKeys.all, 'account'] as const,
  devices: () => [...booksKeys.all, 'devices'] as const,
  /** The Picco the apps on it are connected through. */
  box: () => [...booksKeys.all, 'box'] as const,
  todos: () => [...booksKeys.all, 'todos'] as const,
  countdowns: () => [...booksKeys.all, 'countdowns'] as const,
  /** Only whether Claude can be asked from here. */
  claude: () => [...booksKeys.all, 'claude'] as const,
  /** A page of the photo booth to look at, one for every tap. */
  boothPage: (turn: number) => [...booksKeys.all, 'booth-page', turn] as const,
  /** A book on the lock screen, with the title and author it has now. */
  jacket: (item: object, look: string, turn: number) =>
    [...booksKeys.all, 'jacket', item, look, turn] as const,
  /** The photos Ključ is played with. */
  keyPool: () => [...booksKeys.all, 'key-pool'] as const,
  store: () => [...booksKeys.all, 'store'] as const,
  storeBooks: (search: { category: number } | { words: string }) =>
    [...booksKeys.store(), 'books', search] as const,
  storePictures: () => [...booksKeys.store(), 'pictures'] as const,
  catalogs: () => [...booksKeys.all, 'catalogs'] as const,
  catalog: (id: string, url: string | null) => [...booksKeys.all, 'catalog', id, url] as const,
};
