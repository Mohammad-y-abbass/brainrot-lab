import { aiRegistry } from './ai';
import { createCutoutEngine } from './ai/cutout';
import { createApp } from './app';
import { loadConfig } from './config';
import { isLoopback } from './lib/auth';
import { errorMessage } from './lib/errors';
import { mediaEngine } from './video';

async function main(): Promise<void> {
  const config = loadConfig();
  if (!config.password && !isLoopback(config.publishedHost)) {
    throw new Error(
      'Set BRAINROT_LAB_PASSWORD before making Brainrot Lab reachable from other devices.',
    );
  }
  const app = await createApp({
    config,
    registry: aiRegistry,
    media: mediaEngine,
    cutout: createCutoutEngine(),
    logger: true,
  });
  await app.listen({ host: config.host, port: config.port });
  console.log(`Brainrot Lab is running at http://localhost:${config.port}`);
  const { ok } = await mediaEngine.detect();
  if (!ok) console.warn('FFmpeg was not found. Install it to make videos: https://ffmpeg.org');

  let closing = false;
  const shutdown = () => {
    if (closing) process.exit(1);
    closing = true;
    app.close().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error: unknown) => {
  console.error(`Brainrot Lab could not start: ${errorMessage(error)}`);
  process.exit(1);
});
