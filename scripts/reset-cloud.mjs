// Zera o banco de dados HOSPEDADO (Turso) — o Estante começa do zero.
//
// Uso (PowerShell):
//   $env:TURSO_URL="libsql://leitura-flimamcz.aws-sa-east-1.turso.io"
//   $env:TURSO_AUTH_TOKEN="<cole aqui o token do painel do Turso>"
//   node scripts/reset-cloud.mjs
//
// O que sai: contas, livros, sessões, coleções, capas e configurações.
// O que fica: as tabelas (a estrutura recria sozinha na próxima subida).
// O token fica só no seu terminal — não vai a lugar nenhum. Digite APAGAR
// para confirmar.
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

if (!process.env.TURSO_URL) {
  console.error('\n✗ Defina TURSO_URL (e TURSO_AUTH_TOKEN se o seu banco exigir) no ambiente.');
  console.error('  Ex.: $env:TURSO_URL="libsql://..."; $env:TURSO_AUTH_TOKEN="..."');
  process.exit(1);
}

// @libsql/client mora em server/node_modules — resolve por lá.
const requireServer = createRequire(path.join(ROOT, 'server', 'package.json'));
const { createClient } = requireServer('@libsql/client');
const client = createClient({
  url: process.env.TURSO_URL,
  authToken: process.env.TURSO_AUTH_TOKEN || undefined,
});

// Filhos antes dos pais (sem FK cascade confiável no remoto).
const TABLES = [
  'sessions',
  'book_collections',
  'books',
  'collections',
  'covers',
  'settings',
  'users',
];

console.log('\n📦 O que tem no banco da nuvem agora:');
const counts = [];
for (const t of TABLES) {
  let c = 0;
  try {
    const r = await client.execute(`SELECT COUNT(*) AS c FROM ${t}`);
    c = Number(r.rows[0].c);
  } catch {
    /* tabela ainda não existe — conta 0 */
  }
  counts.push([t, c]);
  console.log(`   ${t.padEnd(18)} ${c}`);
}
const total = counts.reduce((acc, [, c]) => acc + c, 0);

if (total === 0) {
  console.log('\n✓ Nada a zerar — o banco já está vazio.');
  await client.close();
  process.exit(0);
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const answer = await rl.question('\nDigite APAGAR para zerar tudo acima: ');
rl.close();
if (answer.trim() !== 'APAGAR') {
  console.log('✗ Cancelado — nada foi alterado.');
  await client.close();
  process.exit(0);
}

for (const t of TABLES) {
  try {
    await client.execute(`DELETE FROM ${t}`);
  } catch {
    /* tabela não existe */
  }
}
console.log('\n🧹 Banco da nuvem zerado. A próxima conta cadastrada começa do zero.');
await client.close();