// Gera standalone/generated/setup-payload.mjs para o instalador embutir o
// app num arquivo só: Estante.exe comprimido (gzip) em base64 + o ícone.
// Uso: node standalone/gen-setup-payload.mjs   (requer release/Estante.exe)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXE = path.join(ROOT, 'release', 'Estante.exe');
const ICO = path.join(ROOT, 'release', 'Estante.ico');

if (!fs.existsSync(EXE)) {
  console.error('release/Estante.exe não encontrado — rode "npm run build:exe" antes.');
  process.exit(1);
}

const exeB64 = zlib.gzipSync(fs.readFileSync(EXE), { level: 9 }).toString('base64');
const icoB64 = fs.existsSync(ICO) ? fs.readFileSync(ICO).toString('base64') : '';

const out = path.join(ROOT, 'standalone', 'generated', 'setup-payload.mjs');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(
  out,
  `// Gerado por gen-setup-payload.mjs — não editar à mão.\n` +
    `export const PAYLOAD = ${JSON.stringify(exeB64)};\n` +
    `export const ICO_B64 = ${JSON.stringify(icoB64)};\n`
);

console.log(
  `✓ setup-payload.mjs — exe ${(fs.statSync(EXE).size / 1048576).toFixed(1)} MB → ` +
    `gzip ${(exeB64.length * 3 / 4 / 1048576).toFixed(1)} MB (base64 ${ (exeB64.length / 1048576).toFixed(1) } MB)`
);
