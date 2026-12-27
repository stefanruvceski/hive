// OAuth 1.0a request signing (RFC 5849), for the one service that still wants it. Pure except for
// the hash, which the caller brings.

import { type Hash, hmac } from '@/utils/hmac';

export type OAuthKeys = {
  consumerKey: string;
  consumerSecret: string;
  token?: string;
  tokenSecret?: string;
};

/** RFC 3986: encodeURIComponent leaves five characters it should not. */
export const percent = (text: string): string =>
  encodeURIComponent(text).replace(
    /[!'()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );

const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

/** The `Authorization` header for a request; query and form fields are part of what is signed. */
export async function oauthHeader(
  request: { method: string; url: string; form?: Record<string, string> },
  keys: OAuthKeys,
  stamp: { nonce: string; seconds: number },
  sha1: Hash,
): Promise<string> {
  const oauth: Record<string, string> = {
    oauth_consumer_key: keys.consumerKey,
    oauth_nonce: stamp.nonce,
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(stamp.seconds),
    oauth_version: '1.0',
    ...(keys.token ? { oauth_token: keys.token } : {}),
  };
  const [address = '', query = ''] = request.url.split('?');
  const fields = query
    .split('&')
    .filter(Boolean)
    .map((field) => {
      const [name = '', value = ''] = field.split('=');
      return [decodeURIComponent(name), decodeURIComponent(value)] as const;
    });
  const params = [...Object.entries(oauth), ...Object.entries(request.form ?? {}), ...fields]
    .map(([name, value]) => `${percent(name)}=${percent(value)}`)
    .sort()
    .join('&');
  const base = [request.method, address, params].map(percent).join('&');
  const key = `${percent(keys.consumerSecret)}&${percent(keys.tokenSecret ?? '')}`;
  oauth['oauth_signature'] = base64(await hmac(key, base, sha1));
  const parts = Object.entries(oauth).map(([name, value]) => `${name}="${percent(value)}"`);
  return `OAuth ${parts.join(', ')}`;
}
