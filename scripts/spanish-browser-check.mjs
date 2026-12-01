// Local, headless browser smoke check. Optional argument: browser executable.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve, sep } from 'node:path';

const root = resolve('.');
const page = `<!doctype html><meta charset="utf-8"><body>pending<script type="module">
import {fromUrl} from '/src/es.js';
try { const es = await fromUrl('/packages/es-data/es-protophone.bin');
  document.body.textContent = es('¡Hola, mundo!') === 'ˈola, mˈundo!' ? 'PASS' : 'FAIL: output';
} catch (e) { document.body.textContent = 'FAIL: ' + e.message; }
</script>`;
const server = createServer(async (req, res) => {
  try {
    if (req.url === '/') { res.setHeader('content-type', 'text/html; charset=utf-8'); return res.end(page); }
    const path = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!path.startsWith(root + sep)) throw new Error('outside root');
    res.setHeader('content-type', path.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
    res.end(await readFile(path));
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
try {
  const browser = process.argv[2] ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
  const { stdout } = await promisify(execFile)(browser, [
    '--headless', '--disable-gpu', '--no-first-run', '--disable-extensions', '--virtual-time-budget=30000',
    '--dump-dom', `http://127.0.0.1:${server.address().port}/`,
  ], { timeout: 60000 });
  if (!stdout.includes('<body>PASS')) throw new Error(stdout.slice(0, 1000));
  console.log('Spanish G2P browser smoke test: PASS');
} finally { server.close(); }
