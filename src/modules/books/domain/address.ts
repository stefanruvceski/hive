/** "192.168.1.20", spaces forgiven; null for anything else. The native part checks that it is local. */
export function parseAddress(text: string): string | null {
  const host = /^\d{1,3}(?:\.\d{1,3}){3}$/.exec(text.trim())?.[0];
  return host && host.split('.').every((part) => Number(part) <= 255) ? host : null;
}

/** A web address to send as an article; null when it is not one. */
export function parsePage(text: string): string | null {
  const typed = text.trim();
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(typed) ? typed : `https://${typed}`);
    const isWeb = url.protocol === 'https:' || url.protocol === 'http:';
    return isWeb && url.hostname.includes('.') && !url.username ? url.toString() : null;
  } catch {
    return null;
  }
}
