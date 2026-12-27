// @ts-check
import { defineConfig, fontProviders } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import react from '@astrojs/react';
import { RESERVED_SLUGS } from '@checkpad/shared/events';
import { readFileSync } from 'node:fs';

// Checkpad's one version, from the root package.json (scripts/release.mjs moves it), for Sentry
const VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;

// The check-in API in the Functions emulator (see CLAUDE.md for starting it). demo-checkpad
// is emulator-only, so local check-ins never reach production.
const API_EMULATOR = 'http://127.0.0.1:5001/demo-checkpad/australia-southeast1/api';

/**
 * Serves event and team links from their shared pages in development, as the Hosting
 * rewrites in firebase.json do once deployed: /<slug> → /check-in, /team/<slug> → /team.
 * Deployed, /<slug> goes through the eventPage function for its link-preview tags; here it doesn't.
 * The site's own pages (RESERVED_SLUGS) are left alone, as Hosting serves them first.
 * @returns {import('vite').Plugin}
 */
function checkInRewrites() {
  return {
    name: 'checkpad-check-in-rewrites',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const [path, query = ''] = (req.url ?? '').split('?');
        const search = query ? `?${query}` : '';
        if (/^\/team\/[a-z0-9-]+\/?$/.test(path)) req.url = `/team${search}`;
        else if (/^\/[a-z0-9-]+\/?$/.test(path) && !RESERVED_SLUGS.has(path.replace(/^\/|\/$/g, ''))) {
          req.url = `/check-in${search}`;
        }
        next();
      });
    }
  };
}

// https://astro.build/config
export default defineConfig({
  // Absolute URLs for canonical links, the sitemap and llms.txt
  site: 'https://checkpad.app',

  vite: {
    plugins: [tailwindcss(), checkInRewrites()],
    define: { 'import.meta.env.PUBLIC_CHECKPAD_VERSION': JSON.stringify(VERSION) },
    // For Sentry; no file links to them, and scripts/sourcemaps.mjs keeps them out of the deploy
    build: { sourcemap: 'hidden' },
    server: {
      proxy: {
        '/api': { target: API_EMULATOR, changeOrigin: true, rewrite: (path) => path.replace(/^\/api/, '') }
      }
    }
  },

  integrations: [react()],

  fonts: [
    {
      provider: fontProviders.google(),
      name: 'Plus Jakarta Sans',
      cssVariable: '--font-jakarta',
      weights: ['200 800'],
      fallbacks: ['sans-serif']
    },
    {
      provider: fontProviders.google(),
      name: 'Geist Mono',
      cssVariable: '--font-geist-mono',
      weights: ['400'],
      fallbacks: ['monospace']
    }
  ]
});
