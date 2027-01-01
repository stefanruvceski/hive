// What the code on the Picco says: who carries the letters between it and this phone, the word that lets
// us in there, and the key only the two of them have. Pure; tested in picco-invitation.test.ts.

export type PiccoBox = {
  /** `https://…`, without a slash at its end. */
  server: string;
  word: string;
  /** 32 bytes in base64. */
  key: string;
};

const CODE = /^hive-picco 1 (https:\/\/[^\s/]+) ([\w-]{32,128}) ([A-Za-z0-9+/]{43}=)$/u;

/** Null for any other code. */
export function readInvitation(text: string): PiccoBox | null {
  const [, server, word, key] = CODE.exec(text.trim()) ?? [];
  return server && word && key ? { server, word, key } : null;
}
