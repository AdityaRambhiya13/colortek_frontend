import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

function libraryRuntimeConfigPlugin(mode: string) {
  const env = loadEnv(mode, process.cwd(), '');
  const apiUrl = (env.VITE_API_URL || process.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  const content = `window.COLORTEK_API_URL = ${JSON.stringify(apiUrl)};\n`;
  return {
    name: 'library-runtime-config',
    configureServer(server: { middlewares: { use: (path: string, handler: (_req: unknown, res: { setHeader: (k: string, v: string) => void; end: (b: string) => void }) => void) => void } }) {
      server.middlewares.use('/library/runtime_config.js', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript');
        res.end(content);
      });
      server.middlewares.use('/tasks/runtime_config.js', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript');
        res.end(content);
      });
    },
    configurePreviewServer(server: { middlewares: { use: (path: string, handler: (_req: unknown, res: { setHeader: (k: string, v: string) => void; end: (b: string) => void }) => void) => void } }) {
      server.middlewares.use('/library/runtime_config.js', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript');
        res.end(content);
      });
      server.middlewares.use('/tasks/runtime_config.js', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript');
        res.end(content);
      });
    },
    generateBundle(this: { emitFile: (file: { type: 'asset'; fileName: string; source: string }) => void }) {
      this.emitFile({
        type: 'asset',
        fileName: 'library/runtime_config.js',
        source: content,
      });
      this.emitFile({
        type: 'asset',
        fileName: 'tasks/runtime_config.js',
        source: content,
      });
    },
  };
}

const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self), payment=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-XSS-Protection': '1; mode=block',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https: http://localhost:8000 http://127.0.0.1:8000 ws: wss:; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self';",
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), libraryRuntimeConfigPlugin(mode)],
  server: {
    headers: securityHeaders,
  },
  preview: {
    headers: securityHeaders,
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/exceljs')) {
            return 'vendor-excel';
          }
          if (id.includes('node_modules/jspdf') || id.includes('node_modules/jspdf-autotable') || id.includes('node_modules/html2canvas')) {
            return 'vendor-pdf';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          if (id.includes('node_modules/axios')) {
            return 'vendor-http';
          }
        },
      },
    },
  },
}))

