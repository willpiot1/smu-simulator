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
    plugins: [absoluteOgImage()],
    json: { stringify: true },
    build: {
      assetsInlineLimit: standalone ? 100_000_000 : 4096,
      cssCodeSplit: false,
      // The offline module contains the base64 imagery, textures and geometry.
      // Budget the complete file separately in tools/standalone.mjs.
      chunkSizeWarningLimit: standalone ? 24_000 : 6000,
      sourcemap: false,
      rollupOptions: standalone
        ? { output: { inlineDynamicImports: true } }
        : { output: { manualChunks: { three: ['three'] } } },
    },
  };
});
