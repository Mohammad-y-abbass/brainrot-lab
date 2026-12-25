import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { bearer, HttpClient } from '../../src/ai/http/client';
import { AppError } from '../../src/lib/errors';
import { KEY, mockServer } from './mock-server';

const anything = z.unknown();

function client(baseUrl: string, apiKey = KEY) {
  const connection = { type: 'test', name: 'Acme', baseUrl, apiKey, model: null };
  return new HttpClient({ connection, baseUrl, authorize: bearer });
}

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => expect.unreachable('should have failed'),
    (error: unknown) => error as AppError,
  );

describe('HttpClient', () => {
  it('retries busy servers and returns the eventual answer', async () => {
    const { url, requests } = await mockServer({
      'GET /x': (_, count) =>
        count < 3 ? { status: 503, headers: { 'retry-after': '0' } } : { body: { ok: 1 } },
    });
    await expect(client(url).json('/x', anything)).resolves.toEqual({ ok: 1 });
    expect(requests).toHaveLength(3);
  });

  it('waits as long as Retry-After asks', async () => {
    const { url } = await mockServer({
      'GET /x': (_, count) =>
        count === 1 ? { status: 429, headers: { 'retry-after': '1' } } : { body: 1 },
    });
    const started = performance.now();
    await client(url).json('/x', anything);
    expect(performance.now() - started).toBeGreaterThan(950);
  });

  it('gives up at once when the wait is long, the account is empty or the request is wrong', async () => {
    const { url, requests } = await mockServer({
      'GET /later': { status: 429, headers: { 'retry-after': '3600' } },
      'GET /empty': { status: 429, body: { error: { message: 'insufficient_quota' } } },
      'GET /wrong': { status: 400, body: { detail: [{ msg: 'text is too long' }] } },
    });
    expect(await failure(client(url).json('/later', anything))).toMatchObject({
      code: 'rate_limited',
    });
    expect((await failure(client(url).json('/empty', anything))).message).toMatch(/quota/);
    expect((await failure(client(url).json('/wrong', anything))).message).toMatch(
      /Acme couldn't process the request \(400\): text is too long/,
    );
    expect(requests).toHaveLength(3);
  });

  it.each([
    [401, { error: 'nope' }, 'Acme rejected the API key. Check it in Settings.'],
    [400, { error: { message: 'API key not valid.' } }, 'Acme rejected the API key.'],
    [402, { message: 'Insufficient balance' }, 'out of credit: Insufficient balance'],
    [403, { message: 'Region blocked' }, 'refused access: Region blocked'],
    [404, '<html>nope</html>', 'has nothing at http://127.0.0.1'],
    [302, '', 'redirects to another address'],
  ])('explains status %i', async (status, body, message) => {
    const { url } = await mockServer({ 'GET /x': { status, body } });
    const error = await failure(client(url).json('/x', anything));
    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe('provider');
    expect(error.message).toContain(message);
  });

  it('says when a service is out of reach', async () => {
    const error = await failure(client('http://127.0.0.1:9/v1').json('/x', anything));
    expect(error.message).toBe(
      "Acme isn't reachable at 127.0.0.1:9. Check the internet connection.",
    );
  });

  it('never shows the key, even when the provider echoes it', async () => {
    const { url } = await mockServer({
      'GET /x': { status: 400, body: { error: { message: `bad token ${KEY}` } } },
    });
    const error = await failure(client(url).json('/x', anything));
    expect(error.message).toContain('bad token •••');
    expect(JSON.stringify(error, Object.getOwnPropertyNames(error))).not.toContain(KEY);
  });

  it('rejects a mangled key before fetch can quote it', async () => {
    const error = await failure(client('http://127.0.0.1:9', 'sk-“quoted”').json('/x', anything));
    expect(error.code).toBe('not_configured');
    expect(error.message).not.toContain('quoted');
  });

  it('rethrows the abort reason, during a request and between retries', async () => {
    const { url, requests } = await mockServer({
      'GET /slow': () => new Promise(() => {}),
      'GET /busy': { status: 503, headers: { 'retry-after': '10' } },
    });
    for (const path of ['/slow', '/busy']) {
      const reason = new Error('cancelled by the user');
      const controller = new AbortController();
      setTimeout(() => controller.abort(reason), 100);
      const { signal } = controller;
      expect(await failure(client(url).json(path, anything, { signal }))).toBe(reason);
    }
    expect(requests).toHaveLength(2);
  });

  it('times out', async () => {
    const { url } = await mockServer({ 'GET /slow': () => new Promise(() => {}) });
    const error = await failure(client(url).json('/slow', anything, { timeoutMs: 50 }));
    expect(error.message).toBe('Acme took too long to answer. Try again.');
  });

  it('refuses replies that are too large or not JSON', async () => {
    const { url } = await mockServer({
      'GET /huge': { body: Buffer.alloc(17 * 1024 ** 2, 32) },
      'GET /html': { body: '<html>' },
    });
    expect((await failure(client(url).json('/huge', anything))).message).toMatch(/more data/);
    expect((await failure(client(url).json('/html', anything))).message).toMatch(/understand/);
  });
});
