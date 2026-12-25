import {
  assetKindSchema,
  characterInputSchema,
  cloneCharacterVoiceSchema,
  removeBackgroundSchema,
} from '@brainrot-lab/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AppError, notFound } from '../lib/errors';
import { parse, parsePatch } from '../lib/validate';
import { MAX_UPLOAD_BYTES } from '../services/assets';
import { clientSignal, idOf, type RouteContext } from './context';

const listAssetsSchema = z.object({ kind: assetKindSchema.optional() });
const uploadSchema = z.object({
  kind: assetKindSchema,
  name: z.string().trim().max(120).default(''),
});
const renameSchema = z.object({ name: z.string().trim().min(1).max(120) });
/** Asset ids never point at different bytes, so browsers can keep them. */
const IMMUTABLE = 'private, max-age=31536000, immutable';

export function libraryRoutes(app: FastifyInstance, { services }: RouteContext): void {
  const { assets, characters } = services;

  app.get('/characters', () => characters.list());
  app.post('/characters', (request, reply) => {
    reply.code(201);
    return characters.create(parse(characterInputSchema, request.body));
  });
  app.patch('/characters/:id', (request) =>
    characters.update(idOf(request), parsePatch(characterInputSchema, request.body)),
  );
  app.delete('/characters/:id', (request, reply) => {
    characters.remove(idOf(request));
    return reply.code(204).send();
  });
  app.post('/characters/:id/voice', (request) => {
    const { providerId } = parse(cloneCharacterVoiceSchema, request.body);
    return characters.cloneVoice(idOf(request), providerId);
  });

  app.get('/assets', (request) => assets.list(parse(listAssetsSchema, request.query).kind));
  app.post('/assets', async (request, reply) => {
    const { kind, name } = parse(uploadSchema, request.query);
    // One byte more than any kind allows, so the service sees the excess and rejects it.
    const part = await request.file({ limits: { fileSize: MAX_UPLOAD_BYTES + 1 } });
    if (!part) throw new AppError('validation', 'Choose a file to upload.');
    reply.code(201);
    return assets.upload(kind, part.filename, name, part.file);
  });
  app.patch('/assets/:id', (request) =>
    assets.rename(idOf(request), parse(renameSchema, request.body).name),
  );
  app.delete('/assets/:id', async (request, reply) => {
    await assets.remove(idOf(request));
    return reply.code(204).send();
  });
  app.post('/assets/:id/remove-background', async (request, reply) => {
    const { force } = parse(removeBackgroundSchema, request.body);
    const asset = await assets.removeBackground(idOf(request), force, clientSignal(reply));
    reply.code(201);
    return asset;
  });
  app.get('/assets/:id/file', (request, reply) => {
    const asset = assets.get(idOf(request));
    return reply
      .header('cache-control', IMMUTABLE)
      .type(asset.mime)
      .sendFile(asset.file, assets.dir, { cacheControl: false });
  });
  app.get('/assets/:id/poster', (request, reply) => {
    const { poster } = assets.get(idOf(request));
    if (!poster) throw notFound('Preview');
    return reply
      .header('cache-control', IMMUTABLE)
      .sendFile(poster, assets.dir, { cacheControl: false });
  });
}
