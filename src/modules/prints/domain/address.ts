import type { PrinterAddress } from '@/lib/local-printer';

const IPP_PORT = 631;

/** "192.168.1.20" or "192.168.1.20:631"; null for anything else. The native part checks it is local. */
export function parseAddress(text: string): PrinterAddress | null {
  const match = /^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?$/.exec(text.trim());
  const host = match?.[1];
  if (!host || host.split('.').some((part) => Number(part) > 255)) return null;
  const port = Number(match[2] ?? IPP_PORT);
  return port >= 1 && port <= 65535 ? { host, port } : null;
}
