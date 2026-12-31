// Empacota client/dist em standalone/generated/assets.mjs (base64).
// Usado pelo build do Estante.exe (Node SEA): o frontend compilado viaja
// embutido no executável e é servido pelo mesmo processo da API.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'client', 'dist');
const OUT = path.join(ROOT, 'standalone', 'generated', 'assets.mjs');

if (!fs.existsSync(DIST)) {
  console.error('client/dist não encontrado. Rode "npm run build" primeiro.');
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const files = walk(DIST).filter((f) => !f.endsWith('.map'));
const assets = [];
let indexHtml = null;

for (const full of files) {
  const rel = '/' + path.relative(DIST, full).split(path.sep).join('/');
  const ext = path.extname(rel).toLowerCase();
  const b64 = fs.readFileSync(full).toString('base64');
  if (rel === '/index.html') {
    indexHtml = b64;
    continue;
  }
  assets.push({ rel, type: MIME[ext] ?? 'application/octet-stream', b64 });
}

if (!indexHtml) {
  console.error('index.html ausente em client/dist.');
  process.exit(1);
}

const generated = `// ==========================================================================
// GERADO por standalone/pack-assets.mjs — não edite manualmente.
// client/dist embutido em base64; servido pelo Estante.exe (Node SEA).
// ==========================================================================
import path from 'node:path';

const INDEX_HTML = Buffer.from('${indexHtml}', 'base64').toString('utf8');

const ASSETS = {
${assets.map((a) => `  ${JSON.stringify(a.rel)}: { type: ${JSON.stringify(a.type)}, data: '${a.b64}' },`).join('\n')}
};

export function serveEmbeddedAssets(req, res, next) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const url = req.path || '/';

  // API e capas são atendidas pelo próprio servidor.
  if (url.startsWith('/api/') || url.startsWith('/covers/')) return next();

  const sendHtml = (html) => {
    res.set('cache-control', 'no-cache');
    res.set('content-type', 'text/html; charset=utf-8');
    res.end(html);
  };

  if (url === '/' || url === '/index.html') return sendHtml(INDEX_HTML);

  const asset = ASSETS[url];
  if (asset) {
    // Arquivos com hash no nome: cache longo é seguro.
    res.set('cache-control', 'public, max-age=31536000, immutable');
    res.set('content-type', asset.type);
    res.end(Buffer.from(asset.data, 'base64'));
    return;
  }

  // Fallback de SPA: rotas sem extensão (ex.: /livros) voltam ao index.html.
  if (!path.extname(url)) return sendHtml(INDEX_HTML);

  return next();
}
`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, generated);
const kB = (fs.statSync(OUT).size / 1024).toFixed(0);
console.log(`✓ standalone/generated/assets.mjs — ${assets.length + 1} arquivos, ${kB} kB`);