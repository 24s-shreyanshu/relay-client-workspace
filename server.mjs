import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import handleApi from './workspace-api.mjs';

const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/developer', ['index.html', 'text/html; charset=utf-8']],
  ['/mediator', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/dm-sans.woff2', ['dm-sans.woff2', 'font/woff2']],
  ['/favicon.ico', ['favicon.ico', 'image/x-icon']],
]);
createServer((request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'same-origin');
  const { pathname } = new URL(request.url, 'http://localhost');
  if (pathname.startsWith('/api/')) return handleApi(request, response);
  const file = files.get(pathname);
  if (!file || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return response.end('Page not found.');
  }
  const content = readFileSync(join(import.meta.dirname, 'public', file[0]));
  response.writeHead(200, { 'Content-Type': file[1], 'Cache-Control': 'no-cache' });
  response.end(request.method === 'HEAD' ? undefined : content);
}).listen(Number(process.env.PORT || 3000), '0.0.0.0', () => console.log('Relay is ready.'));
