import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { onTestFinished } from 'vitest';

export interface RecordedRequest {
  method: string;
  path: string;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
  json: () => Record<string, unknown>;
  form: () => Promise<FormData>;
}

export interface MockReply {
  status?: number;
  headers?: Record<string, string>;
  /** Objects are sent as JSON. */
  body?: unknown;
}

type Handler = (request: RecordedRequest, count: number) => MockReply | Promise<MockReply>;

/** A real HTTP server for one test. `count` starts at 1 and is per route. */
export async function mockServer(routes: Record<string, Handler | MockReply>) {
  const requests: RecordedRequest[] = [];
  const counts = new Map<string, number>();
  const server = http.createServer(async (incoming, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);
    const request: RecordedRequest = {
      method: incoming.method ?? '',
      path: incoming.url ?? '',
      headers: incoming.headers,
      body,
      json: () => JSON.parse(body.toString()) as Record<string, unknown>,
      form: () =>
        new Response(new Uint8Array(body), {
          headers: { 'content-type': incoming.headers['content-type'] ?? '' },
        }).formData(),
    };
    requests.push(request);
    const key = `${request.method} ${request.path.split('?')[0]}`;
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    const route = routes[key] ?? { status: 404 };
    const reply = typeof route === 'function' ? await route(request, count) : route;
    const isBinary = reply.body instanceof Uint8Array || typeof reply.body === 'string';
    response.writeHead(reply.status ?? 200, reply.headers);
    response.end(isBinary ? reply.body : JSON.stringify(reply.body ?? ''));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, requests };
}

export const MP3 = Buffer.from([0xff, 0xfb, 0x90, 0x00, 1, 2, 3]);
export const KEY = 'sk-secret-1234567890';

/** The file in a form field of a recorded upload. */
export async function uploadedFile(request: RecordedRequest | undefined, field: string) {
  const file = (await request?.form())?.get(field);
  if (file instanceof File) return file;
  throw new Error(`No file was uploaded as "${field}".`);
}
