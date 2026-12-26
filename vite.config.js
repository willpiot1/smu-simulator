import { packedRoofs } from './tools/roof_pack.mjs';
import { packedAssets } from './tools/packed_assets.mjs';
import { packedTerrain } from './tools/terrain_pack.mjs';
import { phoneBuild } from './tools/phone_build.mjs';
import { defineConfig } from 'vite';

// `vite build` -> dist/ for the web (hashed, cacheable files).
// `vite build --mode standalone` -> everything inlined for the double-click file (tools/standalone.mjs).
// Social cards need an absolute image URL; Netlify sets URL to the site's address during builds.
const absoluteOgImage = () => ({
  name: 'absolute-og-image',
  transformIndexHtml(html) {
    const site = process.env.URL;
    return site ? html.replace('content="og.jpg"', `content="${site.replace(/\/$/, '')}/og.jpg"`) : html;
  },
});

export default defineConfig(({ mode }) => {
  const standalone = mode === 'standalone';
  return {
    base: './',
    plugins: [packedAssets(standalone), packedTerrain(), packedRoofs(), absoluteOgImage(), !standalone && phoneBuild()],
    json: { stringify: true },
    build: {
      assetsInlineLimit: standalone ? 100_000_000 : 4096,
      cssCodeSplit: false,
      chunkSizeWarningLimit: 6000,
      sourcemap: false,
      rollupOptions: standalone
        ? { output: { inlineDynamicImports: true } }
        : { output: { manualChunks: { three: ['three'] } } },
    },
  };
});
