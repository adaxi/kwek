import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ApiError } from '@kwek/shared';

const MAX_BODY_BYTES = 10_000;

const STATUS: Record<ApiError, number> = {
  invalid: 400,
  'signed-out': 401,
  'wrong-credentials': 401,
  forbidden: 403,
  'not-found': 404,
  'username-taken': 409,
  'last-admin': 409,
  'desk-changed': 409,
  'link-invalid': 410,
  'too-many-attempts': 429,
};

/** Ends a request with an answer that the browser app understands. */
export class Refusal extends Error {
  readonly reason: ApiError;
  readonly retryAfterMs: number | undefined;

  constructor(reason: ApiError, retryAfterMs?: number) {
    super(reason);
    this.reason = reason;
    this.retryAfterMs = retryAfterMs;
  }
}

export function send(response: ServerResponse, status: number, body?: unknown): void {
  if (body === undefined) response.writeHead(status).end();
  else response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
}

export function sendRefusal(response: ServerResponse, refusal: Refusal): void {
  if (refusal.retryAfterMs !== undefined) {
    response.setHeader('Retry-After', Math.ceil(refusal.retryAfterMs / 1000));
  }
  send(response, STATUS[refusal.reason], { error: refusal.reason });
}

export type Body = Record<string, unknown>;

/** Reads a JSON object. No body at all counts as an empty object. */
export async function readBody(request: IncomingMessage, response: ServerResponse): Promise<Body> {
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    // Without destroyOnReturn, leaving the loop would also cut off our answer.
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      chunks.push(chunk as Buffer);
      size += (chunk as Buffer).length;
      if (size > MAX_BODY_BYTES) break;
    }
    if (size > MAX_BODY_BYTES) {
      // The rest is not read, so this connection cannot be used again.
      response.setHeader('Connection', 'close');
      throw new Refusal('invalid');
    }
    if (size === 0) return {};
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (typeof body === 'object' && body !== null && !Array.isArray(body)) return body as Body;
  } catch {
    // Not passed on: a JSON error quotes the text, which can hold a password.
  }
  throw new Refusal('invalid');
}

export function readCookie(request: IncomingMessage, name: string): string | null {
  for (const part of (request.headers.cookie ?? '').split(';')) {
    const [key, value] = part.trim().split('=');
    if (key === name && value) return value;
  }
  return null;
}
