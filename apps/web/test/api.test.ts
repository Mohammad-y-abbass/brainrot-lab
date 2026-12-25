import { describe, expect, it, vi } from 'vitest';
import { ApiError, api, errorMessage, onUnauthorized } from '@/lib/api';

function respond(status: number, body: string): void {
  vi.stubGlobal('fetch', async () => new Response(body, { status }));
}
const failure = () =>
  api.projects.list().then(
    () => null,
    (error: unknown) => error,
  );

describe('API errors', () => {
  it('carries the code, message and fields the server sent', async () => {
    const fields = { title: 'Too long' };
    respond(400, JSON.stringify({ error: { code: 'validation', message: 'Check it', fields } }));
    const error = await failure();
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'validation', message: 'Check it', status: 400, fields });
  });

  it('treats a proxy without a server behind it as offline', async () => {
    respond(502, '<html>Bad gateway</html>');
    expect(await failure()).toMatchObject({ code: 'network' });
  });

  it('copes with an unexpected body', async () => {
    respond(500, 'oops');
    expect(await failure()).toMatchObject({ code: 'internal', status: 500 });
  });

  it('explains a lost connection', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    expect(errorMessage(await failure())).toMatch(/can’t reach the Brainrot Lab server/i);
  });

  it('announces an ended session', async () => {
    const listener = vi.fn();
    const stop = onUnauthorized(listener);
    respond(401, JSON.stringify({ error: { code: 'unauthorized', message: 'Sign in' } }));
    await failure();
    stop();
    await failure();
    expect(listener).toHaveBeenCalledOnce();
  });
});
