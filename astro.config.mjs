import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';

if (process.env.PUBLIC_TOOLKIT_WORKSPACE === 'true' && process.env.PUBLIC_TOOLKIT_REVIEW === 'true') {
  throw new Error('Escolha o build comercial do Toolkit ou o build de revisão.');
}

const allowedHosts = process.env.BIO_PREVIEW_HOST ? [process.env.BIO_PREVIEW_HOST] : [];
const proxy = { '/api': 'http://127.0.0.1:8787' };

export default defineConfig({
  output: 'static',
  server: { allowedHosts },
  vite: {
    resolve: {
      alias: process.env.PUBLIC_TOOLKIT_QWEN === 'true' ? [] : [{
        find: /^\.\/qwen-client$/,
        replacement: fileURLToPath(new URL('./src/toolkit/qwen-disabled.ts', import.meta.url)),
      }],
    },
    server: { allowedHosts, proxy },
    preview: { allowedHosts, proxy },
  },
});
