// Tiny static server for playing locally: node tools/serve.mjs [port]
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { extname, join, normalize } from 'node:path'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), port = +process.argv[2] || 8080;
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.woff2':'font/woff2', '.png':'image/png', '.txt':'text/plain' };
createServer(async (q, r) => { const p = normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[/\\])+/, ''); try { const b = await readFile(join(root, p === '/' ? 'index.html' : p)); r.writeHead(200, { 'content-type':types[extname(p)] || (p === '/' ? 'text/html' : 'application/octet-stream'), 'cache-control':'no-store' }); r.end(b); } catch { r.writeHead(404); r.end('Not found'); } }).listen(port, '127.0.0.1', () => console.log(`Late to the Gallows: http://localhost:${port}`));
