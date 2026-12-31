// ==========================================================================
// Valida o release/Estante.exe: frontend + API numa porta só, fallback de
// SPA, 404 de API em JSON, fallback de porta e dados isolados.
//
// Uso: node scripts/test-exe.mjs   (requer: npm run build:exe antes)
// ==========================================================================
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXE = path.join(ROOT, 'release', 'Estante.exe');

if (!fs.existsSync(EXE)) {
  console.error('release/Estante.exe não encontrado. Rode "npm run build:exe" primeiro.');
  process.exit(1);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'estante-exe-'));

function start(port, extraEnv = {}) {
  const child = spawn(EXE, [], {
    env: {
      ESTANTE_NO_BROWSER: '1',
      ESTANTE_NO_FIREWALL: '1', // não mexer no firewall durante os testes
      ESTANTE_DATA_DIR: tmp,
      ...(port != null ? { PORT: String(port) } : {}),
      ...extraEnv,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const logs = [];
  child.stdout.on('data', (d) => logs.push(String(d)));
  child.stderr.on('data', (d) => logs.push(String(d)));
  return { child, logs };
}

async function waitHttp(url, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url);
      if (r.ok) return r;
    } catch {
      // ainda subindo
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`timeout esperando ${url}`);
}

function isPortTaken(port) {
  return new Promise((resolve) => {
    const s = net.connect(port, '127.0.0.1');
    s.once('connect', () => { s.destroy(); resolve(true); });
    s.once('error', () => resolve(false));
  });
}

// kill() no Windows é assíncrono: a porta pode demorar alguns ms para ser
// liberada depois que o processo morre — espera o SO confirmar antes do
// próximo teste fazer bind na mesma porta.
async function waitPortFree(port, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!(await isPortTaken(port))) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`porta ${port} continua ocupada após ${timeoutMs} ms`);
}

let passed = 0;
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } catch (err) {
    failed++;
    console.log(`  \x1b[31m✗\x1b[0m ${name}\n      ${String(err.message ?? err)}`);
  }
}

console.log('');
console.log('Estante.exe — validação do executável');
console.log('');

const port = 4351;
const a = start(port);
try {
  await check('sobe e responde na porta escolhida', async () => {
    await waitHttp(`http://127.0.0.1:${port}/api/health`);
  });

  await check('servi o frontend (index.html em /)', async () => {
    const r = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(r.status, 200);
    const html = await r.text();
    assert.ok(html.includes('id="root"'), 'index.html parece errado');
    assert.ok(html.includes('Estante'));
  });

  await check('servi o bundle de JS compilado', async () => {
    const html = await (await fetch(`http://127.0.0.1:${port}/`)).text();
    const m = html.match(/\/assets\/index-[\w-]+\.js/);
    assert.ok(m, 'nenhum index-*.js referenciado no HTML');
    const r = await fetch(`http://127.0.0.1:${port}${m[0]}`);
    assert.equal(r.status, 200);
    assert.ok((r.headers.get('content-type') || '').includes('javascript'));
    assert.ok((await r.text()).length > 10000);
  });

  await check('otimização: fontes locais, cache imutável, sem x-powered-by', async () => {
    const health = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(health.headers.get('x-powered-by'), null, 'não deve anunciar o stack');

    const html = await (await fetch(`http://127.0.0.1:${port}/`)).text();
    assert.ok(
      !html.includes('fonts.googleapis.com'),
      'fontes devem ser locais — o exe precisa funcionar offline'
    );

    const cssPath = html.match(/\/assets\/index-[\w-]+\.css/)?.[0];
    assert.ok(cssPath, 'nenhum index-*.css referenciado no HTML');
    const cssRes = await fetch(`http://127.0.0.1:${port}${cssPath}`);
    assert.match(cssRes.headers.get('cache-control') ?? '', /immutable/);
    const cssText = await cssRes.text();

    const fontPath = cssText.match(/\/assets\/[\w-]+\.woff2/)?.[0];
    assert.ok(fontPath, 'nenhum .woff2 referenciado no CSS (fontes não embutidas)');
    const fontRes = await fetch(`http://127.0.0.1:${port}${fontPath}`);
    assert.equal(fontRes.status, 200);
    assert.match(fontRes.headers.get('cache-control') ?? '', /immutable/);
  });

  await check('API funciona dentro do exe (seed + 9 livros)', async () => {
    const seed = await fetch(`http://127.0.0.1:${port}/api/seed`, { method: 'POST' });
    assert.equal(seed.status, 201);
    const books = await (await fetch(`http://127.0.0.1:${port}/api/books`)).json();
    assert.equal(books.length, 9);
  });

  await check('rota de perfil embutida (GET/PATCH /api/profile)', async () => {
    const p = await (await fetch(`http://127.0.0.1:${port}/api/profile`)).json();
    assert.equal(p.appName, 'Estante');
    assert.equal(p.showQuote, true);
    assert.equal(p.quoteCategory, 'all');
    assert.equal(p.palette, 'rose');

    const patched = await fetch(`http://127.0.0.1:${port}/api/profile`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ appName: 'Minha Estante', quoteCategory: 'emotivas', palette: 'neutra' }),
    }).then((r) => r.json());
    assert.equal(patched.appName, 'Minha Estante');
    assert.equal(patched.quoteCategory, 'emotivas');
    assert.equal(patched.palette, 'neutra');
  });

  await check('fallback de SPA: /livros devolve index.html', async () => {
    const r = await fetch(`http://127.0.0.1:${port}/livros`);
    assert.equal(r.status, 200);
    assert.ok((r.headers.get('content-type') || '').includes('html'));
  });

  await check('rota de API desconhecida → 404 JSON (não HTML)', async () => {
    const r = await fetch(`http://127.0.0.1:${port}/api/nope`);
    assert.equal(r.status, 404);
    assert.ok((r.headers.get('content-type') || '').includes('json'));
  });

  await check('instância repetida: detecta a primeira, sai sem duplicar', async () => {
    const b = start(port); // mesma porta, já em uso pela instância A
    try {
      const code = await new Promise((resolve) => {
        const timer = setTimeout(() => resolve('timeout'), 10000);
        b.child.once('exit', (c) => {
          clearTimeout(timer);
          resolve(c);
        });
      });
      assert.equal(code, 0, 'a segunda instância deve encerrar sozinha (código 0)');
      // e a instância A continua no ar, na mesma porta
      await waitHttp(`http://127.0.0.1:${port}/api/health`, 3000);
    } finally {
      b.child.kill();
    }
  });
} finally {
  a.child.kill();
  await waitPortFree(port);
}

await check('porta ocupada por outro programa → cai para a próxima (4351 → 4352)', async () => {
  // um servidor "burro" (TCP que aceita conexão mas não responde HTTP) na
  // porta: não é o Estante, então o exe deve desviar de porta em vez de
  // encerrar — e o x-estante (assinatura da compilação) garante que um
  // servidor qualquer nunca engane a detecção de instância única.
  // O dummy binda SEM host (curinga ::), igual ao exe: no Windows um bind
  // só de 127.0.0.1 NÃO conflita com o bind curinga do exe (os dois
  // coexistem) e a "porta ocupada" nem seria detectada como tal.
  const dummy = net.createServer();
  await new Promise((resolve) => dummy.listen(port, resolve));
  const b = start(port);
  try {
    await waitHttp(`http://127.0.0.1:${port + 1}/api/health`);
  } finally {
    b.child.kill();
    dummy.close();
  }
});

await check('sem PORT: usa 4321, desvia de porta ocupada, respeita instância única', async () => {
  // 4321 ocupado por OUTRO Estante (ex.: app instalado no ar): a nova
  // execução só detecta a instância e sai com código 0 (comportamento
  // esperado). Ocupado por outro programa qualquer: desvia pra 4322.
  let estanteOn4321 = false;
  try {
    const r = await fetch('http://127.0.0.1:4321/api/health');
    estanteOn4321 = (r.headers.get('x-estante') ?? '') === '1';
  } catch {
    /* nada em 4321 */
  }

  const c = start(null);
  try {
    if (estanteOn4321) {
      const code = await new Promise((resolve) => {
        const t = setTimeout(() => resolve('timeout'), 10000);
        c.child.once('exit', (n) => {
          clearTimeout(t);
          resolve(n);
        });
      });
      assert.equal(code, 0, 'com um Estante já no ar, a execução repetida sai com 0');
    } else {
      const expected = (await isPortTaken(4321)) ? 4322 : 4321;
      await waitHttp(`http://127.0.0.1:${expected}/api/health`, 20000);
    }
  } finally {
    c.child.kill();
  }
});

fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });

console.log('');
console.log(`  ${passed} passaram, ${failed} falharam`);
console.log('');
process.exit(failed ? 1 : 0);