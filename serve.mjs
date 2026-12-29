// Serves the island to this computer and the local network: node serve.mjs [port] [folder]
import http from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import path from 'node:path';

const port = Number(process.argv[2] || 8000);
const root = await realpath(process.argv[3] || import.meta.dirname);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

// Only the page and its source are public, never the rest of the folder.
async function publicFile(url) {
  const name = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  const file = await realpath(path.join(root, name === '/' ? 'index.html' : name));
  const inside = path.relative(root, file);
  if (inside !== 'index.html' && !inside.startsWith(`src${path.sep}`)) throw new Error('not public');
  return file;
}

http
  .createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
    try {
      const file = await publicFile(req.url), type = TYPES[path.extname(file)];
      if (!type) throw new Error('not public');
      const body = await readFile(file);
      // no-store: a plain reload always shows the newest version
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': body.length, 'Cache-Control': 'no-store' });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch {
      res.writeHead(404).end();
    }
  })
  .listen(port, '0.0.0.0', () => {
    console.log(`Shadeland is on http://localhost:${port}`);
    for (const list of Object.values(networkInterfaces()))
      for (const { family, internal, address } of list) if (family === 'IPv4' && !internal) console.log(`Other devices on this network: http://${address}:${port}`);
  });
