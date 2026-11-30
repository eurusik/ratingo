import { type IncomingMessage, type ServerResponse } from 'node:http';

import { type StaticAsset } from './static-assets';

export const HTTP_STATUS = {
  OK: 200,
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_ERROR: 500,
  UNAVAILABLE: 503,
} as const;

export type HttpStatus = (typeof HTTP_STATUS)[keyof typeof HTTP_STATUS];

export const CACHE = {
  NEVER: 'no-store',
  FOREVER: 'public, max-age=31536000, immutable',
} as const;

type CacheControl = (typeof CACHE)[keyof typeof CACHE];

const SECURITY_HEADERS = {
  'x-frame-options': 'DENY',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'content-security-policy':
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};

const GZIP = 'gzip';

export const sendJson = (response: ServerResponse, status: HttpStatus, body: object): void => {
  if (response.headersSent || response.destroyed) return;
  response.writeHead(status, {
    ...SECURITY_HEADERS,
    'content-type': 'application/json; charset=utf-8',
    'cache-control': CACHE.NEVER,
  });
  response.end(JSON.stringify(body));
};

const acceptsGzip = (request: IncomingMessage): boolean =>
  String(request.headers['accept-encoding'] ?? '').includes(GZIP);

export const sendAsset = (
  request: IncomingMessage,
  response: ServerResponse,
  asset: StaticAsset,
  cacheControl: CacheControl,
): void => {
  const compressed = acceptsGzip(request);
  response.writeHead(HTTP_STATUS.OK, {
    ...SECURITY_HEADERS,
    'content-type': asset.contentType,
    'cache-control': cacheControl,
    vary: 'accept-encoding',
    ...(compressed ? { 'content-encoding': GZIP } : {}),
  });
  response.end(compressed ? asset.gzipped : asset.body);
};
