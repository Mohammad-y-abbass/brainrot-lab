import path from 'node:path';
import { providerInputSchema, speakSchema } from '@brainrot-lab/shared';
import type { FastifyInstance } from 'fastify';
import { AppError } from '../lib/errors';
import { parse, parsePatch } from '../lib/validate';
import { clientSignal, idOf, type RouteContext } from './context';

export function providerRoutes(app: FastifyInstance, { services }: RouteContext): void {
  const { providers, speech } = services;

  app.get('/providers/types', () => providers.types());
  app.get('/providers', () => providers.list());
  app.post('/providers', (request, reply) => {
    reply.code(201);
    return providers.create(parse(providerInputSchema, request.body));
  });
  app.patch('/providers/:id', (request) =>
    providers.update(idOf(request), parsePatch(providerInputSchema, request.body)),
  );
  app.delete('/providers/:id', (request, reply) => {
    providers.remove(idOf(request));
    return reply.code(204).send();
  });
  app.post('/providers/:id/test', (request) => providers.test(idOf(request)));

  app.get('/providers/:id/models', (request, reply) => {
    const record = providers.get(idOf(request));
    const client = providers.client(record);
    return client.listModels?.({ signal: clientSignal(reply) }) ?? [];
  });
  app.get('/providers/:id/voices', (request, reply) =>
    providers.tts(idOf(request)).listVoices({ signal: clientSignal(reply) }),
  );
  app.delete('/providers/:id/voices/:voiceId', async (request, reply) => {
    const { id, voiceId } = request.params as { id: string; voiceId: string };
    const client = providers.tts(id);
    if (!client.deleteVoice) {
      throw new AppError('bad_request', "This provider's voices can't be deleted.");
    }
    await client.deleteVoice(voiceId);
    return reply.code(204).send();
  });

  app.post('/voices/speak', async (request, reply) => {
    const { providerId, ...input } = parse(speakSchema, request.body);
    const file = await speech.speak(providerId, input, clientSignal(reply));
    return reply.sendFile(path.basename(file), path.dirname(file));
  });
}
