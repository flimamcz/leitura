// ==========================================================================
// Gera release/Estante-Instalador.exe — instalador único (Node SEA) com o
// app embutido (gzip+base64). A máquina destino NÃO precisa de Node.
//
// Pré-requisito: release/Estante.exe pronto (npm run build:exe).
// Uso: npm run build:installer
// ==========================================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'standalone', 'dist-setup');
const RELEASE = path.join(ROOT, 'release');
const OUT = path.join(RELEASE, 'Estante-Instalador.exe');
const SENTINEL_FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';

function fail(msg, status = 1) {
  console.error(`\n✗ ${msg}`);
  process.exit(status);
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts });
  if (r.status !== 0) fail(`comando falhou: ${cmd} ${args.join(' ')}`, r.status ?? 1);
}

if (!fs.existsSync(path.join(RELEASE, 'Estante.exe'))) {
  fail('release/Estante.exe não encontrado — rode "npm run build:exe" antes.');
}

// 1/4 — payload: comprime o app em base64
console.log('\n[1/4] Payload (gzip+base64 do app)…');
run(process.execPath, [path.join(ROOT, 'standalone', 'gen-setup-payload.mjs')]);

// 2/4 — bundle do instalador (CJS: requisito do SEA)
console.log('\n[2/4] Bundling do instalador (esbuild)…');
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
const requireClient = createRequire(path.join(ROOT, 'client', 'package.json'));
const esbuild = requireClient('esbuild');
const bundleOut = path.join(DIST, 'entry.cjs');
try {
  esbuild.buildSync({
    entryPoints: [path.join(ROOT, 'standalone', 'setup-entry.mjs')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: bundleOut,
    legalComments: 'none',
    logLevel: 'warning',
  });
} catch (err) {
  fail(`esbuild: ${err.message}`);
}
console.log(`  ✓ bundle: ${path.relative(ROOT, bundleOut)}`);

// 3/4 — blob SEA
console.log('\n[3/4] Gerando o blob SEA…');
const seaConfigPath = path.join(DIST, 'sea-config.json');
const blobPath = path.join(DIST, 'sea-prep.blob');
fs.writeFileSync(
  seaConfigPath,
  JSON.stringify(
    { main: bundleOut, output: blobPath, disableExperimentalSEAWarning: true },
    null,
    2
  )
);
run(process.execPath, ['--experimental-sea-config', seaConfigPath]);

// 4/4 — copia o node.exe e injeta o blob
console.log('\n[4/4] Montando o executável (postject)…');
fs.mkdirSync(RELEASE, { recursive: true });
fs.copyFileSync(process.execPath, OUT);
run(process.execPath, [
  path.join(ROOT, 'node_modules', 'postject', 'dist', 'cli.js'),
  OUT,
  'NODE_SEA_BLOB',
  blobPath,
  '--sentinel-fuse',
  SENTINEL_FUSE,
]);
fs.rmSync(seaConfigPath, { force: true });
fs.rmSync(blobPath, { force: true });

const mb = (fs.statSync(OUT).size / (1024 * 1024)).toFixed(1);
console.log('');
console.log(`  ✓ release/Estante-Instalador.exe pronto (${mb} MB)`);
console.log('');
