// serve.ts — tiny static server for play-testing game/ locally (Node 22).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), 'game');
const types: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
};
createServer(async (req, res) => {
  const path = normalize(join(root, (req.url ?? '/').split('?')[0] === '/'
    ? 'index.html' : (req.url ?? '/').split('?')[0]));
  if (!path.startsWith(root)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(path);
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end('not found'); }
}).listen(8080, () => console.log('Ember Valley Air Rescue at http://localhost:8080'));
