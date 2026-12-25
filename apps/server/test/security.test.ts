import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { SystemStatus } from '@brainrot-lab/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { SecretBox } from '../src/lib/secrets';
import { createHarness, type Harness } from './support/harness';

let h: Harness | undefined;
afterEach(async () => {
  await h?.close();
  h = undefined;
});

describe('without a password', () => {
  it('blocks unknown host names and writes from other websites', async () => {
    h = await createHarness({ allowedHosts: ['studio.lan'] });
    const get = (host: string) => h?.app.inject({ url: '/api/projects', headers: { host } });
    expect((await get('localhost:3000'))?.statusCode).toBe(200);
    expect((await get('studio.lan'))?.statusCode).toBe(200);
    expect((await get('evil.example'))?.statusCode).toBe(401);

    expect((await h.app.inject({ url: '//', headers: { host: 'localhost' } })).statusCode).toBe(
      404,
    );

    const post = (headers: Record<string, string>) =>
      h?.app.inject({
        method: 'POST',
        url: '/api/projects',
        headers: { host: 'localhost', ...headers },
        payload: {},
      });
    expect((await post({ 'sec-fetch-site': 'cross-site' }))?.statusCode).toBe(401);
    expect((await post({ origin: 'http://evil.example' }))?.statusCode).toBe(401);
    expect((await post({ origin: 'http://localhost' }))?.statusCode).toBe(201);
  });
});

describe('with a password', () => {
  it('hides everything until the right password is entered', async () => {
    h = await createHarness({ password: 'open sesame' });
    const { app } = h;
    const headers = { host: 'studio.example' };
    expect((await app.inject({ url: '/api/projects', headers })).statusCode).toBe(401);
    expect((await app.inject({ url: '/api/renders/x/video', headers })).statusCode).toBe(401);
    const status = (await app.inject({ url: '/api/status', headers })).json<SystemStatus>();
    expect(status.auth).toEqual({ enabled: true, authenticated: false });

    const login = (password: string) =>
      app.inject({ method: 'POST', url: '/api/auth/login', headers, payload: { password } });
    expect((await login('wrong')).statusCode).toBe(401);
    const response = await login('open sesame');
    expect(response.statusCode).toBe(204);
    expect(response.headers['set-cookie']).toMatch(/HttpOnly.*SameSite=Strict/);
    const cookie = String(response.headers['set-cookie']).split(';')[0] ?? '';
    const open = (value: string) =>
      app.inject({ url: '/api/projects', headers: { ...headers, cookie: value } });
    expect((await open(cookie)).statusCode).toBe(200);
    expect((await open(cookie.replace(/=\d/, '=9'))).statusCode).toBe(401);
  });

  it('slows down guessing', async () => {
    h = await createHarness({ password: 'open sesame' });
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) {
      const response = await h.app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { password: 'x' },
      });
      codes.push(response.statusCode);
    }
    expect(codes.at(-1)).toBe(429);
  });
});

it('cannot decrypt with another key or after tampering', () => {
  const box = new SecretBox(Buffer.alloc(32, 1));
  const sealed = box.encrypt('hello');
  expect(box.decrypt(sealed)).toBe('hello');
  expect(new SecretBox(Buffer.alloc(32, 2)).decrypt(sealed)).toBeNull();
  expect(box.decrypt(`${sealed.slice(0, -2)}AA`)).toBeNull();
});

it('serves a web app that was rebuilt while the server runs', async () => {
  const webDir = await mkdtemp(path.join(os.tmpdir(), 'brainrot-lab-web-'));
  await writeFile(path.join(webDir, 'index.html'), 'page');
  h = await createHarness({ webDir });
  await writeFile(path.join(webDir, 'new.js'), 'script');
  const get = (url: string) => h?.app.inject({ url, headers: { host: 'localhost' } });
  expect((await get('/new.js'))?.body).toBe('script');
  expect((await get('/settings/ai'))?.body).toBe('page');
  expect((await get('/old.js'))?.statusCode).toBe(404);
  expect((await get('/api/nope'))?.statusCode).toBe(404);
  await rm(webDir, { recursive: true });
});
