import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { appSettingsSchema, type SystemStatus } from '@brainrot-lab/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parse, parsePatch } from '../lib/validate';
import { version } from '../version';
import type { RouteContext } from './context';

const HEARTBEAT_MS = 25_000;
const loginSchema = z.object({ password: z.string().min(1).max(500) });

/** Reachable without a session. */
export function publicRoutes(app: FastifyInstance, { auth, config, services }: RouteContext): void {
  app.get('/status', async (request): Promise<SystemStatus> => {
    const authenticated = auth.isAuthenticated(request);
    const base = { version, auth: { enabled: auth.enabled, authenticated } };
    if (!authenticated) {
      return {
        ...base,
        ffmpeg: { ok: true, version: null },
        encoders: [],
        storageBytes: 0,
        setup: {
          llm: false,
          tts: false,
          characters: 0,
          voicedCharacters: 0,
          backgrounds: 0,
        },
      };
    }
    const providers = services.providers.list().filter((provider) => provider.enabled);
    const characters = services.characters.list();
    const { encoders, ...ffmpeg } = await services.media.detect();
    return {
      ...base,
      ffmpeg,
      encoders,
      storageBytes: await folderSize(config.storageDir),
      setup: {
        llm: providers.some((provider) => provider.kind === 'llm'),
        tts: providers.some((provider) => provider.kind === 'tts'),
        characters: characters.length,
        voicedCharacters: characters.filter((c) => c.voice || c.voiceSampleUrl).length,
        backgrounds: services.assets.list('background').length,
      },
    };
  });
  app.post(
    '/auth/login',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    (request, reply) => {
      auth.login(parse(loginSchema, request.body).password, reply);
      return reply.code(204).send();
    },
  );
  app.post('/auth/logout', (_request, reply) => {
    auth.logout(reply);
    return reply.code(204).send();
  });
}

export function systemRoutes(app: FastifyInstance, { services }: RouteContext): void {
  app.get('/settings', () => services.settings.get());
  app.patch('/settings', (request) => {
    const settings = services.settings.update(parsePatch(appSettingsSchema, request.body));
    services.renders.pump();
    return settings;
  });

  app.get('/events', (request, reply) => {
    reply.hijack();
    const { raw } = reply;
    raw.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache, no-transform',
      'x-accel-buffering': 'no',
    });
    raw.write('retry: 2000\n\n');
    const unsubscribe = services.events.subscribe((event) => {
      raw.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    });
    const heartbeat = setInterval(() => raw.write(': keep-alive\n\n'), HEARTBEAT_MS);
    request.raw.once('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });
}

async function folderSize(dir: string): Promise<number> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
  const sizes = await Promise.all(
    entries
      .filter((entry) => entry.isFile())
      .map((entry) =>
        stat(path.join(entry.parentPath, entry.name)).then(
          (s) => s.size,
          () => 0,
        ),
      ),
  );
  return sizes.reduce((total, size) => total + size, 0);
}
