import fs from 'node:fs';
import path from 'node:path';
import { API_PREFIX, type ApiErrorBody } from '@brainrot-lab/shared';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import type { AiRegistry } from './ai/types';
import type { Config } from './config';
import { openDatabase } from './db/database';
import { Auth } from './lib/auth';
import { AppError } from './lib/errors';
import { SecretBox } from './lib/secrets';
import type { RouteContext } from './routes/context';
import { libraryRoutes } from './routes/library';
import { projectRoutes } from './routes/projects';
import { providerRoutes } from './routes/providers';
import { renderRoutes } from './routes/renders';
import { publicRoutes, systemRoutes } from './routes/system';
import { createServices } from './services';
import type { CutoutEngine, MediaEngine } from './services/media';

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  // Voice previews are played straight from the provider, hence https: for media.
  'content-security-policy': [
    "default-src 'self'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob: https:",
    "style-src 'self' 'unsafe-inline'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
};

export interface AppOptions {
  config: Config;
  registry: AiRegistry;
  media: MediaEngine;
  cutout: CutoutEngine;
  logger?: boolean;
}

export async function createApp(options: AppOptions): Promise<FastifyInstance> {
  const { config, registry, media, cutout } = options;
  const app = Fastify({
    logger: options.logger ? { level: 'warn' } : false,
    bodyLimit: 2 * 1024 ** 2,
    forceCloseConnections: true,
  });

  const secrets = SecretBox.open(config.storageDir, config.secret);
  const db = openDatabase(`${config.storageDir}/brainrot-lab.db`);
  const auth = new Auth(config, secrets);
  const services = createServices({
    config,
    db,
    secrets,
    registry,
    media,
    cutout,
    log: (error, message) => app.log.error({ err: error }, message),
  });
  const context: RouteContext = { config, auth, services };

  await app.register(cookie);
  await app.register(multipart, { limits: { files: 1, fields: 10 } });
  await app.register(rateLimit, { global: false });
  const hasWeb = fs.existsSync(config.webDir);
  await app.register(fastifyStatic, { root: config.webDir, serve: hasWeb });

  app.addHook('onRequest', async (request, reply) => {
    reply.headers(SECURITY_HEADERS);
    auth.guard(request);
  });
  app.setErrorHandler<FastifyError | AppError>((error, request, reply) => {
    const body = toErrorBody(error);
    if (body.error.code === 'internal') request.log.error(error);
    return reply
      .code(error instanceof AppError ? error.status : (error.statusCode ?? 500))
      .send(body);
  });
  app.setNotFoundHandler((request, reply) => {
    // A missing script must fail as missing, not come back as a page.
    const pathname = request.url.split('?', 1)[0] ?? '';
    const wantsPage =
      request.method === 'GET' && !pathname.startsWith(`${API_PREFIX}/`) && !path.extname(pathname);
    if (hasWeb && wantsPage)
      return reply.header('cache-control', 'no-cache').sendFile('index.html');
    throw new AppError('not_found', 'Not found.');
  });

  await app.register(
    async (api) => {
      publicRoutes(api, context);
      await api.register(async (secured) => {
        secured.addHook('onRequest', async (request) => {
          if (!auth.isAuthenticated(request)) throw new AppError('unauthorized', 'Sign in first.');
        });
        projectRoutes(secured, context);
        renderRoutes(secured, context);
        libraryRoutes(secured, context);
        providerRoutes(secured, context);
        systemRoutes(secured, context);
      });
    },
    { prefix: API_PREFIX },
  );

  app.addHook('onReady', () => services.start());
  app.addHook('onClose', async () => {
    await services.stop();
    db.close();
  });
  return app;
}

function toErrorBody(error: FastifyError | AppError): ApiErrorBody {
  if (error instanceof AppError) {
    return { error: { code: error.code, message: error.message, fields: error.fields } };
  }
  const status = error.statusCode ?? 500;
  if (status === 429) {
    return { error: { code: 'rate_limited', message: 'Too many attempts. Wait a minute.' } };
  }
  if (status < 500) return { error: { code: 'bad_request', message: error.message } };
  return { error: { code: 'internal', message: 'Something went wrong. Check the server log.' } };
}
