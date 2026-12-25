import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import { defineConfig, type Plugin } from 'vite';
import viteReact from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { cloudflare } from '@cloudflare/vite-plugin';
import {
  layerwise,
  layerwiseEmailWorker,
  layerwiseStorageWorker
} from '@layerwise/vite';

/** Writes `/sw.js` with the list of files the app needs without a connection. */
function offline(): Plugin {
  return {
    name: 'tendril-offline',
    apply: 'build',
    applyToEnvironment: (environment) => environment.name === 'client',
    generateBundle(_, bundle) {
      const built = Object.keys(bundle)
        .filter((name) => /\.(js|css|woff2)$/.test(name))
        // Browsers pick the subset they need; only Latin is worth keeping.
        .filter((name) => !name.endsWith('.woff2') || /-latin-wght/.test(name))
        .map((name) => `/${name}`);
      const still = readdirSync('public')
        .filter((name) => /\.(png|svg|ico|webmanifest)$/.test(name))
        .map((name) => `/${name}`);
      const photos = readdirSync('public/photos').map((name) => `/photos/${name}`);
      const files = [...built, ...still, ...photos].sort();
      const source = readFileSync('src/sw.js', 'utf8');
      const version = createHash('sha256').update(source + files.join()).update(String(Date.now())).digest('hex').slice(0, 12);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: source.replace('__FILES__', JSON.stringify(files)).replace('__VERSION__', JSON.stringify(version))
      });
    }
  };
}

export default defineConfig({
  server: {
    host: process.env.HOSTNAME || '127.0.0.1',
    watch: {
      ignored: [
        '**/.layerwise/**',
        '**/.local/**',
        '**/migration-source/**',
        '**/.tanstack/**',
        '**/.wrangler/**',
        '**/dist/**'
      ]
    }
  },
  resolve: {
    alias: {
      '@tanstack/start': '@tanstack/react-start'
    },
    tsconfigPaths: true
  },
  plugins: [
    layerwise(),
    tailwindcss(),
    cloudflare({
      viteEnvironment: { name: 'ssr' },
      auxiliaryWorkers: [layerwiseStorageWorker(), layerwiseEmailWorker()]
    }),
    tanstackStart(),
    viteReact(),
    offline()
  ]
});
