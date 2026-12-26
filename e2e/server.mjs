import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const types = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

// Keep local files outside the synthetic fixtures and built harness off the test server.
function fixturePath(path) {
  if (path === '/' || path === '/e2e/fixtures/gallery.html') return 'e2e/fixtures/gallery.html';
  if (path === '/harness/' || path === '/harness/index.html') return '.output/e2e-harness/index.html';
  if (/^\/harness\/assets\/[\w.-]+\.(js|css)$/.test(path)) return '.output/e2e-' + path.slice(1);
  if (/^\/tests\/fixtures\/qr\/generated\/[\w-]+\.png$/.test(path)) return path.slice(1);
  if (path === '/public/preview.jpg' || path === '/public/preview-qr.png') return path.slice(1);
  return null;
}

const port = Number(process.env.QR_SNIP_TEST_PORT ?? 43174);
createServer(async (request, response) => {
  try {
    const path = fixturePath(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
    if (!path) return response.writeHead(404).end();
    const body = await readFile(resolve(root, path));
    response.writeHead(200, {
      'content-type': types[extname(path)],
      'cache-control': 'no-store',
    }).end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log('QR Snip fixtures: http://127.0.0.1:' + port));
