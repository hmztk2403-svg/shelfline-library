import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const envFile = path.resolve('.env.local');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2];
  }
}
const database = require('./electron/database.cjs');
const handlers = Object.fromEntries([
  ['connect', database.connect], ['overview', database.getOverview],
  ['getTypes', database.getTypes], ['getItems', database.getItems], ['saveItem', database.saveItem], ['deleteItem', database.deleteItem],
  ['getMembers', database.getMembers], ['saveMember', database.saveMember], ['deleteMember', database.deleteMember],
  ['getLoans', database.getLoans], ['getLoanOptions', database.getLoanOptions], ['createLoan', database.createLoan], ['returnLoan', database.returnLoan],
  ['getFines', database.getFines], ['getFineOptions', database.getFineOptions], ['addFine', database.addFine], ['markFinePaid', database.markFinePaid],
  ['getReports', database.listReports], ['runReport', database.runReport],
]);

function localDatabasePreview() {
  return {
    name: 'shelfline-local-database-preview',
    configureServer(server) {
      server.middlewares.use('/__shelfline', (request, response, next) => {
        if (request.method !== 'POST') return next();
        const method = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname.slice(1));
        const handler = handlers[method];
        if (!handler) {
          response.writeHead(404, { 'Content-Type': 'application/json' });
          response.end(JSON.stringify({ error: 'Unknown preview operation.' }));
          return;
        }
        let body = '';
        request.on('data', (chunk) => {
          body += chunk;
          if (body.length > 65536) request.destroy(new Error('Request is too large.'));
        });
        request.on('end', async () => {
          try {
            const args = body ? JSON.parse(body) : [];
            const value = await handler(...args);
            response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            response.end(JSON.stringify({ value }));
          } catch (error) {
            response.writeHead(400, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            response.end(JSON.stringify({ error: error.message || 'The database request failed.' }));
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localDatabasePreview()],
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
