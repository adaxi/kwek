import { afterEach, expect, test, vi } from 'vitest';
import { errorText } from '../src/app/messages.ts';
import { Api, ApiFailure } from '../src/net/api.ts';

const answer = (status: number, body?: string | object, headers: Record<string, string> = {}) => {
  const fake = vi.fn<typeof fetch>(() =>
    Promise.resolve(
      new Response(typeof body === 'string' || !body ? body : JSON.stringify(body), {
        status,
        headers,
      }),
    ),
  );
  vi.stubGlobal('fetch', fake);
  return fake;
};
const failure = async (promise: Promise<unknown>) => {
  const error: unknown = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiFailure);
  return error as ApiFailure;
};

afterEach(() => vi.unstubAllGlobals());

test('sends JSON and returns the answer', async () => {
  const me = { id: '1', username: 'an', displayName: 'An', avatar: 0, role: 'member' };
  const fake = answer(200, me);
  expect(await new Api().signIn('an', 'secret')).toEqual(me);
  const [url, init] = fake.mock.calls[0]!;
  expect(url).toBe('/api/sign-in');
  expect(init).toMatchObject({ method: 'POST', body: '{"username":"an","password":"secret"}' });
});

test('an empty answer is fine', async () => {
  answer(204);
  await expect(new Api().signOut()).resolves.toBeUndefined();
});

test('ids cannot change the address', async () => {
  const fake = answer(204);
  await new Api().deleteAccount('../me?x');
  expect(fake.mock.calls[0]![0]).toBe('/api/admin/accounts/..%2Fme%3Fx');
});

test('gives the code and the waiting time (AC-1)', async () => {
  answer(429, { error: 'too-many-attempts' }, { 'Retry-After': '240' });
  const error = await failure(new Api().signIn('an', 'wrong'));
  expect(error).toMatchObject({ code: 'too-many-attempts', retryAfter: 240 });
  expect(errorText(error)).toContain('4 minutes');
});

test('tells the app that the session ended', async () => {
  answer(401, { error: 'signed-out' });
  const api = new Api();
  const signedOut = vi.fn();
  api.onSignedOut.on(signedOut);
  expect((await failure(api.accounts())).code).toBe('signed-out');
  expect(signedOut).toHaveBeenCalledOnce();

  answer(401, { error: 'wrong-credentials' });
  await failure(api.changePassword('a', 'b'));
  expect(signedOut).toHaveBeenCalledOnce();
});

test('recognises answers that are not from Kwek', async () => {
  answer(502, '<html>Bad gateway</html>');
  expect((await failure(new Api().me())).code).toBe('unreachable');
  answer(200, '<html>Hotel wifi</html>');
  expect((await failure(new Api().me())).code).toBe('unexpected');
  answer(400, { error: 'toString' });
  expect((await failure(new Api().me())).code).toBe('unexpected');
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
  expect((await failure(new Api().me())).code).toBe('unreachable');
});
