import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import handleApi from './workspace-api.mjs';

const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/developer', ['app.html', 'text/html; charset=utf-8']],
  ['/mediator', ['app.html', 'text/html; charset=utf-8']],
  ['/request', ['app.html', 'text/html; charset=utf-8']],
  ['/workspaces', ['app.html', 'text/html; charset=utf-8']],
  ['/home.css', ['home.css', 'text/css; charset=utf-8']],
  ['/home-film.js', ['home-film.js', 'text/javascript; charset=utf-8']],
  ['/home-lead.js', ['home-lead.js', 'text/javascript; charset=utf-8']],
  ['/home-flow.js', ['home-flow.js', 'text/javascript; charset=utf-8']],
  ['/home.js', ['home.js', 'text/javascript; charset=utf-8']],
  ['/startup-intro.js', ['startup-intro.js', 'text/javascript; charset=utf-8']],
  ['/workmanagvi-intro-poster.webp', ['workmanagvi-intro-poster.webp', 'image/webp']],
  ['/site-details.js', ['site-details.js', 'text/javascript; charset=utf-8']],
  ['/privacy', ['privacy.html', 'text/html; charset=utf-8']],
  ['/terms', ['terms.html', 'text/html; charset=utf-8']],
  ['/hanken-grotesk.woff2', ['hanken-grotesk.woff2', 'font/woff2']],
  ['/mona-sans.woff2', ['mona-sans.woff2', 'font/woff2']],
  ...['leads-light','leads-dark','phone-board-light','phone-board-dark','phone-home-light','phone-home-dark'].map(f=>['/home/'+f+'.webp',['home/'+f+'.webp','image/webp']]),
  ['/share.jpg', ['share.jpg', 'image/jpeg']],
  ['/identity.js', ['identity.js', 'text/javascript; charset=utf-8']],
  ['/theme.js', ['theme.js', 'text/javascript; charset=utf-8']],
  ['/inter-latin.woff2', ['inter-latin.woff2', 'font/woff2']],
  ['/heading.woff2', ['heading.woff2', 'font/woff2']],
  ...['task-ui.js','home-ui.js','board-ui.js','team-ui.js','settings-ui.js','paste-ui.js','paste-parser.js','lead-status.js','won.js','dates.js','import-fields.js','feature-strip.js','workflow-showcase.js','workflows.js','import-ui.js','vendor/import-parser.js','vendor/pdf.worker.min.mjs'].map(f=>['/'+f,[f,'text/javascript; charset=utf-8']]),
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/dm-sans.woff2', ['dm-sans.woff2', 'font/woff2']],
  ['/favicon.ico', ['favicon.ico', 'image/x-icon']],
  ['/workmanagvi-mark.svg', ['workmanagvi-mark.svg', 'image/svg+xml']],
  ...['workmanagvi-workflow.mp4','workmanagvi-intro.mp4','workmanagvi-intro-portrait.mp4'].map(f=>['/'+f,[f,'video/mp4']]),
  ...['clients','control','reviews','followups','imports'].flatMap(id=>['day','dark'].map(theme=>['/features/'+id+'-'+theme+'.webp',['features/'+id+'-'+theme+'.webp','image/webp']])),
  ...['clients','control','reviews','followups','imports'].flatMap(id=>['day','dark'].map(theme=>['/features/'+id+'-'+theme+'.svg',['features/'+id+'-'+theme+'.svg','image/svg+xml']])),
  ['/workmanagvi-workflow-poster.webp',['workmanagvi-workflow-poster.webp','image/webp']],
]);

function serveVideo(request, response, content) {
  const length = content.length;
  const range = request.method === 'GET' && request.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
  response.setHeader('Content-Type', 'video/mp4');
  response.setHeader('Accept-Ranges', 'bytes');
  response.setHeader('Cache-Control', 'no-cache');
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, length - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), length - 1) : length - 1;
    if (start > end) {
      response.writeHead(416, { 'Content-Range': `bytes */${length}` });
      return response.end();
    }
    response.writeHead(206, {
      'Content-Length': end - start + 1,
      'Content-Range': `bytes ${start}-${end}/${length}`,
    });
    return response.end(content.subarray(start, end + 1));
  }
  response.writeHead(200, { 'Content-Length': length });
  return response.end(request.method === 'HEAD' ? undefined : content);
}

createServer((request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'same-origin');
  const { pathname } = new URL(request.url, 'http://localhost');
  if (pathname.startsWith('/api/')) return handleApi(request, response);
  const file = files.get(pathname);
  if (!file || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    return response.end(request.method === 'HEAD' ? undefined : readFileSync(join(import.meta.dirname, 'public', '404.html')));
  }
  const content = readFileSync(join(import.meta.dirname, 'public', file[0]));
  if (file[1] === 'video/mp4') return serveVideo(request, response, content);
  response.writeHead(200, { 'Content-Type': file[1], 'Cache-Control': 'no-cache' });
  response.end(request.method === 'HEAD' ? undefined : content);
}).listen(Number(process.env.PORT || 3000), '0.0.0.0', () => console.log('WorkManaGVi is ready.'));
