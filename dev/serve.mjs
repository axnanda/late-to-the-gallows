// Static server for playing or testing locally: node dev/serve.mjs [port]
import { createServer } from 'node:http'; import { createReadStream, statSync } from 'node:fs'; import { extname, join, normalize } from 'node:path'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), port = +process.argv[2] || 8080;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
createServer((q, r) => { let p = normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^(\.\.[/\\])+/, ''); if (p.endsWith('/')) p += 'index.html'; const f = join(root, p);
  try { const s = statSync(f); if (!s.isFile()) throw 0; r.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream', 'content-length': s.size, 'cache-control': 'no-store' }); createReadStream(f).pipe(r); } catch { r.writeHead(404); r.end('Not found'); } }).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
