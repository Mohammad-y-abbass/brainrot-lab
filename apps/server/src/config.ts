import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(packageRoot, '../..');

export interface Config {
  host: string;
  /** Where other devices would connect. Differs from host inside a container. */
  publishedHost: string;
  port: number;
  storageDir: string;
  webDir: string;
  /** Unset means no login, which is only allowed on a loopback address. */
  password: string | null;
  /** Overrides the generated key file used to encrypt provider keys. */
  secret: string | null;
  /** Set behind an HTTPS proxy so cookies are marked Secure. */
  secureCookies: boolean;
  /** Extra Host names accepted when no password is set. */
  allowedHosts: string[];
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be 0-65535.');
  const host = env.HOST || '127.0.0.1';
  return {
    host,
    publishedHost: env.PUBLISHED_HOST || host,
    port,
    storageDir: path.resolve(repoRoot, env.STORAGE_DIR || 'storage'),
    webDir: path.resolve(repoRoot, 'apps/web/dist'),
    password: env.BRAINROT_LAB_PASSWORD || null,
    secret: env.BRAINROT_LAB_SECRET || null,
    secureCookies: env.SECURE_COOKIES === 'true',
    allowedHosts: (env.ALLOWED_HOSTS ?? '')
      .split(',')
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  };
}
