import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from '../config';
import { AppError } from './errors';
import { type SecretBox, safeEqual } from './secrets';

const COOKIE = 'brainrot_lab_session';
const SESSION_SECONDS = 30 * 24 * 60 * 60;
const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];

export const isLoopback = (host: string) =>
  ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host.toLowerCase());

export class Auth {
  readonly enabled: boolean;

  constructor(
    private readonly config: Config,
    private readonly secrets: SecretBox,
  ) {
    this.enabled = config.password !== null;
  }

  isAuthenticated(request: FastifyRequest): boolean {
    if (!this.enabled) return true;
    const [expires, signature] = (request.cookies[COOKIE] ?? '').split('.');
    if (!expires || !signature) return false;
    return this.secrets.verify(this.payload(expires), signature) && Number(expires) > Date.now();
  }

  login(password: string, reply: FastifyReply): void {
    if (!this.config.password || !safeEqual(password, this.config.password)) {
      throw new AppError('unauthorized', "That password isn't right.");
    }
    const expires = String(Date.now() + SESSION_SECONDS * 1000);
    reply.setCookie(COOKIE, `${expires}.${this.secrets.sign(this.payload(expires))}`, {
      httpOnly: true,
      sameSite: 'strict',
      secure: this.config.secureCookies,
      path: '/',
      maxAge: SESSION_SECONDS,
    });
  }

  logout(reply: FastifyReply): void {
    reply.clearCookie(COOKIE, { path: '/' });
  }

  /**
   * Stops other websites from using a visitor's browser to reach this server:
   * DNS rebinding through the Host check, forged writes through the origin check.
   */
  guard(request: FastifyRequest): void {
    if (!this.enabled) {
      const host = (request.headers.host ?? '').toLowerCase().replace(/:\d+$/, '');
      if (![...LOOPBACK, ...this.config.allowedHosts].includes(host)) {
        throw new AppError(
          'unauthorized',
          'Set BRAINROT_LAB_PASSWORD or ALLOWED_HOSTS to open Brainrot Lab from this address.',
        );
      }
    }
    if (request.method === 'GET' || request.method === 'HEAD') return;
    const site = request.headers['sec-fetch-site'];
    const { origin, host } = request.headers;
    const trusted = site
      ? site === 'same-origin' || site === 'none'
      : !origin || URL.parse(origin)?.host === host;
    if (!trusted) throw new AppError('unauthorized', 'Requests from other websites are blocked.');
  }

  /** Changing the password signs everyone out. */
  private payload(expires: string): string {
    return `session:${expires}:${this.config.password}`;
  }
}
