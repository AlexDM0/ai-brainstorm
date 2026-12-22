const LOOPBACK_NAMES = ['localhost', '127.0.0.1', '[::1]'];

const JSON_CONTENT_TYPE = 'application/json';

/** Where a request says it comes from and what it brings; a header that is absent is null. */
export interface RequestOrigins {
  method:      string;
  host:        string | null;
  origin:      string | null;
  contentType: string | null;
}

export type RequestRefusal = 'foreignHost' | 'foreignOrigin' | 'notJson';

/**
 * Null when the request comes from the board page or a local tool. A page from elsewhere can send a POST without asking the
 * browser first, but not one with a JSON content type.
 */
export function requestRefusalFor({ method, host, origin, contentType }: RequestOrigins, port: number): RequestRefusal | null {
  const addresses = LOOPBACK_NAMES.map((name) => new URL(`http://${name}:${port}`));

  if (!addresses.some((address) => address.host === host?.toLowerCase())) return 'foreignHost';

  if (origin !== null && !addresses.some((address) => address.origin === origin)) return 'foreignOrigin';

  if (method === 'POST' && contentType?.split(';')[0]?.trim().toLowerCase() !== JSON_CONTENT_TYPE) return 'notJson';

  return null;
}
