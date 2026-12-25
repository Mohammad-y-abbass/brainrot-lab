import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import type { Mock } from './mock';

/**
 * A stand-in for the server, for working on the interface alone: `VITE_MOCK=1 pnpm dev`.
 * Switch situations from the browser console:
 *   fetch('/api/mock/scenario/empty')   first run, nothing set up
 *   fetch('/api/mock/scenario/full')    a library in use
 *   fetch('/api/mock/scenario/locked')  asks for a password ("demo")
 *   fetch('/api/mock/scenario/down')    the server does not answer
 *   fetch('/api/mock/scenario/failing') every change is refused
 */
export function mockApi(): Plugin {
  return {
    name: 'brainrot-lab-mock-api',
    async configureServer(server) {
      // Loaded through Vite, because Node alone cannot resolve the shared package's sources.
      const module = (await server.ssrLoadModule('/dev/mock.ts')) as typeof import('./mock');
      const mock = new module.Mock();
      server.middlewares.use('/api', (request, response) => {
        void handle(mock, request, response);
      });
    },
  };
}

async function handle(mock: Mock, request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url ?? '/', 'http://mock');
  try {
    const body = await readBody(request);
    if (url.pathname === '/events') return mock.events(response);
    const result = await mock.answer(request.method ?? 'GET', url, body);
    if (result instanceof Blob) {
      response.setHeader('content-type', result.type);
      return response.end(Buffer.from(await result.arrayBuffer()));
    }
    if (result === undefined) return response.writeHead(204).end();
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify(result));
  } catch (error) {
    const { status, code, message } = Object.assign(
      { status: 500, code: 'internal', message: String(error) },
      error,
      error instanceof Error ? { message: error.message } : {},
    );
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ error: { code, message } }));
  }
}

async function readBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const type = request.headers['content-type'] ?? '';
  const bytes = Buffer.concat(chunks);
  if (type.startsWith('multipart/form-data')) {
    const form = await new Response(bytes, { headers: { 'content-type': type } }).formData();
    const file = form.get('file');
    return file instanceof Blob
      ? { type: file.type, bytes: Buffer.from(await file.arrayBuffer()) }
      : {};
  }
  return type.includes('application/json') && bytes.length > 0
    ? JSON.parse(bytes.toString('utf8'))
    : {};
}
