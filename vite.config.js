import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

const PRODUCTION_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self' ws: wss:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function injectProductionCsp() {
  return {
    name: 'inject-production-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const metaTag = `    <meta http-equiv="Content-Security-Policy" content="${PRODUCTION_CSP}" />\n`;
      return html.replace('  </head>', `${metaTag}  </head>`);
    },
  };
}

const NGROK_ALLOWED_HOSTS = ['.ngrok-free.app', '.ngrok-free.dev', '.ngrok.io'];

const API_WS_PROXY = {
  '/api': {
    target: 'http://127.0.0.1:5000',
    changeOrigin: true,
  },
  '/ws': {
    target: 'ws://127.0.0.1:5000',
    ws: true,
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [react(), injectProductionCsp()],
  server: {
    port: 3000,
    host: true,
    allowedHosts: NGROK_ALLOWED_HOSTS,
    headers: SECURITY_HEADERS,
    proxy: API_WS_PROXY,
  },
  preview: {
    host: true,
    allowedHosts: NGROK_ALLOWED_HOSTS,
    headers: SECURITY_HEADERS,
    proxy: API_WS_PROXY,
  },
});
