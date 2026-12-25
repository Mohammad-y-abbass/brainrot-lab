import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parse } from '../lib/validate';
import { RENDER_FILES } from '../services/renders';
import { idOf, type RouteContext } from './context';

const fileSchema = z.object({
  id: z.string(),
  file: z.enum(Object.keys(RENDER_FILES) as [keyof typeof RENDER_FILES]),
});
const querySchema = z.object({ download: z.string().optional() });

export function renderRoutes(app: FastifyInstance, { services }: RouteContext): void {
  const { renders } = services;

  app.get('/renders', () => renders.list());
  app.get('/renders/:id', (request) => renders.get(idOf(request)));
  app.post('/renders/:id/cancel', (request) => renders.cancel(idOf(request)));
  app.post('/renders/:id/retry', (request, reply) => {
    reply.code(201);
    return renders.retry(idOf(request));
  });
  app.delete('/renders/:id', async (request, reply) => {
    await renders.remove(idOf(request));
    return reply.code(204).send();
  });
  app.get('/renders/:id/:file', (request, reply) => {
    const { id, file } = parse(fileSchema, request.params);
    const { path: location, title } = renders.fileOf(id, file);
    const name = path.basename(location);
    if (parse(querySchema, request.query).download) {
      reply.header('content-disposition', attachment(title, path.extname(name)));
    }
    return reply.sendFile(name, path.dirname(location));
  });
}

function attachment(title: string, extension: string): string {
  const safe = title.replace(/[\p{Cc}\\/:*?"<>|]+/gu, ' ').trim() || 'video';
  const ascii = safe.replace(/[^\x20-\x7e]/g, '_');
  return `attachment; filename="${ascii}${extension}"; filename*=UTF-8''${encodeURIComponent(safe + extension).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`;
}
