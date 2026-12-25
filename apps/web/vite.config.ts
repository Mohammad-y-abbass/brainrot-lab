import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { PluginOption } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(async ({ command }) => {
  // The mock API is loaded only by the dev server, so it can never reach a build.
  const mock = command === 'serve' && process.env.VITE_MOCK === '1';
  const plugins: PluginOption[] = [react(), tailwindcss()];
  if (mock) plugins.push((await import('./dev/plugin.ts')).mockApi());

  return {
    plugins,
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: 5173,
      proxy: mock ? undefined : { '/api': { target: 'http://127.0.0.1:3000', changeOrigin: true } },
    },
    // Small assets stay as files: the production CSP does not allow data: scripts or fonts.
    build: {
      outDir: 'dist',
      assetsInlineLimit: 0,
      rolldownOptions: {
        output: {
          // Libraries change less often than the app, so browsers can keep them between releases.
          codeSplitting: {
            groups: [
              { name: 'react', test: /node_modules\/(react|react-dom|react-router|scheduler)\// },
              { name: 'schemas', test: /node_modules\/zod\/|packages\/shared\// },
            ],
          },
        },
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./test/setup.ts'],
      css: false,
      restoreMocks: true,
    },
  };
});
