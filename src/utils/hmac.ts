// HMAC (RFC 2104) over any hash with a 64-byte block: MD5, SHA-1, SHA-256. The phone's own crypto
// has the hashes but no HMAC, so the caller brings the hash. Pure; tested with RFC 2202 and RFC 4231.

export type Hash = (bytes: Uint8Array) => Promise<Uint8Array>;

const BLOCK = 64;

const bytesOf = (text: string) => new TextEncoder().encode(text);

export async function hmac(key: string, message: string, hash: Hash): Promise<Uint8Array> {
  const raw = bytesOf(key);
  const short = raw.length > BLOCK ? await hash(raw) : raw;
  const padded = new Uint8Array(BLOCK);
  padded.set(short);
  const join = (pad: number, rest: Uint8Array) => {
    const all = new Uint8Array(BLOCK + rest.length);
    padded.forEach((byte, index) => {
      all[index] = byte ^ pad;
    });
    all.set(rest, BLOCK);
    return all;
  };
  return hash(join(0x5c, await hash(join(0x36, bytesOf(message)))));
}
