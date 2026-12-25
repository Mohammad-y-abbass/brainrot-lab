import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from '../config';
import type { Auth } from '../lib/auth';
import type { Services } from '../services';

export interface RouteContext {
  config: Config;
  auth: Auth;
  services: Services;
}

export const idOf = (request: FastifyRequest) => (request.params as { id: string }).id;

/** Aborts when the browser gives up, so a closed tab doesn't keep paying for tokens. */
export function clientSignal(reply: FastifyReply): AbortSignal {
  const controller = new AbortController();
  reply.raw.once('close', () => {
    if (!reply.raw.writableFinished) controller.abort();
  });
  return controller.signal;
}
