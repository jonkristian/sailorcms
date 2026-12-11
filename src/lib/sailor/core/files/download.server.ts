// Downloading a file from a URL to store it: the WordPress importer's media
// and the MCP `upload_file` tool. Capped in size and time, and for URLs a
// model chose, kept off the server's own network.

import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export interface DownloadOptions {
  /** Refuse bodies larger than this, in bytes. */
  maxBytes: number;
  /** Refuse hosts that resolve to loopback, private or link-local addresses. */
  publicOnly?: boolean;
  timeoutMs?: number;
  headers?: Record<string, string>;
}

const MAX_REDIRECTS = 5;

/** Whether an IP address is loopback, private, link-local, or otherwise not on the public internet. */
export function isPrivateAddress(address: string): boolean {
  const mapped = address.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateAddress(mapped[1]);
  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    );
  }
  const v6 = address.toLowerCase();
  return (
    v6 === '::' ||
    v6 === '::1' ||
    v6.startsWith('fc') ||
    v6.startsWith('fd') ||
    /^fe[89ab]/.test(v6)
  );
}

async function assertPublicHost(url: URL): Promise<void> {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) {
    throw new Error(`${url.hostname} is not a public address`);
  }
}

function fileName(url: URL, disposition: string | null): string {
  const quoted = disposition?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)?.[1];
  const fromPath = url.pathname.split('/').filter(Boolean).pop();
  const raw = quoted ?? fromPath ?? 'download';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** Read a response body, refusing it once it passes `maxBytes`. */
async function readCapped(response: Response, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const declared = Number(response.headers.get('content-length'));
  if (declared > maxBytes) throw new Error(`The file is larger than ${maxBytes} bytes`);
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error(`The file is larger than ${maxBytes} bytes`);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** Download `href` as a File named from the response or the URL. Throws with the reason on failure. */
export async function downloadFile(href: string, options: DownloadOptions): Promise<File> {
  const { maxBytes, publicOnly = false, timeoutMs = 30_000, headers } = options;
  const signal = AbortSignal.timeout(timeoutMs);
  let url = new URL(href);

  for (let hops = 0; ; hops++) {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error('Only http and https URLs can be downloaded');
    }
    if (publicOnly) await assertPublicHost(url);
    // Redirects are followed by hand so each hop's host is checked too
    const response = await fetch(url, { headers, signal, redirect: 'manual' });
    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      if (hops >= MAX_REDIRECTS) throw new Error('Too many redirects');
      url = new URL(location, url);
      continue;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bytes = await readCapped(response, maxBytes);
    const type = response.headers.get('content-type')?.split(';')[0].trim() ?? '';
    return new File([bytes], fileName(url, response.headers.get('content-disposition')), {
      type
    });
  }
}
