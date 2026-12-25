import { defineConfig } from 'vitest/config';

// Picture and video tests do real work, which takes a while on a busy or small machine.
export default defineConfig({ test: { testTimeout: 30_000 } });
