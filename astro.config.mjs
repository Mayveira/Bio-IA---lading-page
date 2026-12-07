import { defineConfig } from 'astro/config';

const allowedHosts = process.env.BIO_PREVIEW_HOST ? [process.env.BIO_PREVIEW_HOST] : [];
const proxy = { '/api': 'http://127.0.0.1:8787' };

export default defineConfig({
  output: 'static',
  server: { allowedHosts },
  vite: {
    server: { allowedHosts, proxy },
    preview: { allowedHosts, proxy },
  },
});
