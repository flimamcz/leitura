// Baixa as fontes do Google Fonts (subset latin) e gera client/src/fonts.css
// com @font-face auto-hospedado — o app passa a funcionar 100% offline.
//
// Otimização: o Google devolve o MESMO arquivo de fonte variável para cada
// peso solicitado; aqui blocos com a mesma url são deduplicados e as pesos
// viram uma faixa (ex.: "500 700"), evitando arquivos duplicados.
//
// Uso: node scripts/fetch-fonts.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FONTS_DIR = path.join(ROOT, 'client', 'src', 'fonts');
const CSS_OUT = path.join(ROOT, 'client', 'src', 'fonts.css');

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

const FAMILIES = [
  {
    slug: 'fraunces',
    url: 'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,600;9..144,700&display=swap',
  },
  {
    slug: 'inter',
    url: 'https://fonts.googleapis.com/css2?family=Inter:wght@400..700&display=swap',
  },
];

// pasta gerada — recria do zero para não sobrar arquivo órfão
fs.rmSync(FONTS_DIR, { recursive: true, force: true });
fs.mkdirSync(FONTS_DIR, { recursive: true });

/** "500" ou "400 700" → [min, max] numéricos */
function weightRange(spec) {
  const nums = String(spec).match(/\d+/g)?.map(Number) ?? [];
  if (nums.length === 0) return null;
  return [Math.min(...nums), Math.max(...nums)];
}

const groups = new Map(); // chave: "slug|url" → { slug, url, block, weights: [] }

for (const fam of FAMILIES) {
  const res = await fetch(fam.url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`falha ao buscar CSS de ${fam.slug}: ${res.status}`);
  const css = await res.text();

  // blocos @font-face do subset "latin" (cobre todos os diacríticos do pt-BR)
  const matches = [...css.matchAll(/\/\* latin \*\/\s*(@font-face\s*\{[^}]+\})/g)];
  if (matches.length === 0) throw new Error(`nenhum bloco latin encontrado para ${fam.slug}`);

  for (const m of matches) {
    const block = m[1];
    const urlMatch = block.match(/url\((https:[^)]+\.woff2)\)/);
    if (!urlMatch) throw new Error(`nenhuma url woff2 no bloco latin de ${fam.slug}`);
    const weightMatch = block.match(/font-weight:\s*([^;]+);/);
    if (!weightMatch) throw new Error(`nenhum font-weight no bloco latin de ${fam.slug}`);

    const key = `${fam.slug}|${urlMatch[1]}`;
    const g = groups.get(key) ?? { slug: fam.slug, url: urlMatch[1], block, weights: [] };
    g.weights.push(weightMatch[1].trim());
    groups.set(key, g);
  }
}

const blocks = [];
let totalBytes = 0;
let fileIndex = 0;

for (const g of groups.values()) {
  // mescla os pesos do grupo numa faixa única (ex.: 500 + 600 + 700 → "500 700")
  const ranges = g.weights.map(weightRange).filter(Boolean);
  const min = Math.min(...ranges.map((r) => r[0]));
  const max = Math.max(...ranges.map((r) => r[1]));
  const merged = min === max ? String(min) : `${min} ${max}`;

  const file = `${g.slug}-latin-${fileIndex++}.woff2`;
  const fileRes = await fetch(g.url, { headers: { 'User-Agent': UA } });
  const buf = Buffer.from(await fileRes.arrayBuffer());
  fs.writeFileSync(path.join(FONTS_DIR, file), buf);
  totalBytes += buf.length;

  const block = g.block
    .replace(/font-weight:\s*[^;]+;/, `font-weight: ${merged};`)
    .replace(g.url, `./fonts/${file}`);
  blocks.push(block.trim());
  console.log(`  ✓ ${file} — ${(buf.length / 1024).toFixed(1)} kB (peso ${merged})`);
}

const header = `/* Fontes auto-hospedadas (subset latin) — gerado por scripts/fetch-fonts.mjs.
   Sem dependência externa: o app (inclusive o .exe) funciona 100% offline.
   Fraunces (display) + Inter (corpo), como no design original. */`;

fs.writeFileSync(CSS_OUT, `${header}\n\n${blocks.join('\n\n')}\n`);
console.log(`\n✓ fonts.css gerado — ${(totalBytes / 1024).toFixed(1)} kB de woff2 no total`);