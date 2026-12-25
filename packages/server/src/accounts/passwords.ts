import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// One hash uses 128 * N * r bytes = 32 MB, so two at once fit easily in the 256 MB container.
const N = 2 ** 15;
const R = 8;
const P = 3;
const KEY_BYTES = 32;
const MAX_RUNNING = 2;
const MAX_WAITING = 50;

/** Too many passwords are waiting to be checked. */
export class BusyError extends Error {}

let running = 0;
const waiting: (() => void)[] = [];

async function derive(password: string, salt: Buffer, n: number, r: number, p: number) {
  if (running >= MAX_RUNNING) {
    if (waiting.length >= MAX_WAITING) throw new BusyError();
    // The one that finishes hands over its place, so `running` stays the same.
    await new Promise<void>((resolve) => waiting.push(resolve));
  } else {
    running++;
  }
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      // The same letters can be encoded in several ways, depending on the keyboard.
      const options = { N: n, r, p, maxmem: 256 * n * r };
      scrypt(password.normalize('NFC'), salt, KEY_BYTES, options, (error, key) =>
        error ? reject(error) : resolve(key),
      );
    });
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

const encode = (salt: Buffer, key: Buffer) =>
  ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return encode(salt, await derive(password, salt, N, R, P));
}

/** Matches no password. Checking it makes an unknown username cost the same time (AC-1). */
const NOBODY = encode(randomBytes(16), randomBytes(KEY_BYTES));

export async function verifyPassword(password: string, stored = NOBODY): Promise<boolean> {
  const [, n, r, p, salt = '', key = ''] = stored.split('$');
  const actual = await derive(
    password,
    Buffer.from(salt, 'base64'),
    Number(n),
    Number(r),
    Number(p),
  );
  return timingSafeEqual(actual, Buffer.from(key, 'base64'));
}
