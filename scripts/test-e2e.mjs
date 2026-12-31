// ==========================================================================
// Estante — suíte de testes ponta a ponta.
//
// Sobe o servidor REAL (server/src/index.js) apontando ESTANTE_DATA_DIR para
// um diretório temporário isolado — os dados reais nunca são tocados.
//
// Fase A: banco novo — CRUD, progresso, fila, capas, coleções, validações,
//         FK cascade (sessões/membros somem ao deletar o livro), meta anual,
//         estatísticas e streak.
// Fase B: banco novo + seed — 9 livros, coleções, meta 24 e streak de 14 dias.
// Fase C: modo login (ESTANTE_AUTH=1) — cadastro, JWT, isolamento por
//         usuário (IDOR), super admin por variáveis de ambiente e freio
//         de força bruta (429).
//
// Uso: node scripts/test-e2e.mjs   (ou npm test)
// ==========================================================================
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import { todayStr, daysAgoStr } from '../server/src/dates.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER_ENTRY = path.join(ROOT, 'server', 'src', 'index.js');

// PNG 1x1 transparente (para o teste de upload de capa)
const TINY_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

// PNG 1x1 diferente (testa invalidação de cache: conteúdo novo ⇒ URL nova)
const OUTRO_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

// ---------------------------------------------------------------- runner ---
let passed = 0;
let failed = 0;
const lines = [];

async function test(name, fn) {
  try {
    await fn();
    passed++;
    lines.push(`  \x1b[32m✓\x1b[0m ${name}`);
  } catch (err) {
    failed++;
    const msg = String(err.message ?? err).split('\n').join('\n      ');
    lines.push(`  \x1b[31m✗\x1b[0m ${name}\n      ${msg}`);
  }
}

// ------------------------------------------------------------- infraestrutura
function pickPort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

function startServer(dataDir, port, extraEnv = {}) {
  const child = spawn(process.execPath, [SERVER_ENTRY], {
    cwd: ROOT,
    env: { ...process.env, ESTANTE_DATA_DIR: dataDir, PORT: String(port), ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const logs = [];
  child.stdout.on('data', (d) => logs.push(String(d)));
  child.stderr.on('data', (d) => logs.push(String(d)));
  return { child, logs };
}

async function waitHealth(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (r.ok) return;
    } catch {
      // servidor ainda subindo
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error(`servidor não ficou healthy na porta ${port}`);
}

async function stopServer(srv) {
  if (!srv?.child || srv.child.exitCode !== null || srv.child.signalCode !== null) return;
  srv.child.kill();
  await new Promise((resolve) => {
    const t = setTimeout(() => {
      try { srv.child.kill('SIGKILL'); } catch { /* já era */ }
      resolve();
    }, 3000);
    srv.child.once('exit', () => { clearTimeout(t); resolve(); });
  });
}

function makeApi(port, token) {
  async function req(method, urlPath, body) {
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const ct = res.headers.get('content-type') ?? '';
    const data = ct.includes('application/json') ? await res.json() : await res.text();
    return { status: res.status, data };
  }
  return {
    get: (p) => req('GET', p),
    post: (p, b) => req('POST', p, b),
    patch: (p, b) => req('PATCH', p, b),
    put: (p, b) => req('PUT', p, b),
    del: (p) => req('DELETE', p),
    raw: (p) => fetch(`http://127.0.0.1:${port}${p}`),
  };
}

// ============================================================================
// FASE A — banco novo: CRUD completo e regras de negócio
// ============================================================================
const tmpA = fs.mkdtempSync(path.join(os.tmpdir(), 'estante-e2e-a-'));
const portA = await pickPort();
let srvA = startServer(tmpA, portA);
let api;
let dbDirect;

try {
  await waitHealth(portA);
  api = makeApi(portA);

  // leitura direta do banco isolado (WAL permite leitura concorrente)
  dbDirect = new DatabaseSync(path.join(tmpA, 'estante.db'), { readOnly: true });

  const ids = {};

  await test('servidor sobe com banco isolado em ESTANTE_DATA_DIR', () => {
    assert.ok(fs.existsSync(path.join(tmpA, 'estante.db')), 'estante.db não foi criado no dir temporário');
    assert.ok(fs.existsSync(path.join(tmpA, 'covers')), 'pasta covers/ não foi criada');
  });

  await test('health check (sem x-powered-by exposto)', async () => {
    const r = await api.raw('/api/health');
    assert.equal(r.status, 200);
    assert.equal(
      r.headers.get('x-powered-by'),
      null,
      'não deve anunciar o stack nas respostas'
    );
    assert.deepEqual(await r.clone().json(), { ok: true });
  });

  await test('estante vazia no início', async () => {
    const r = await api.get('/api/books');
    assert.equal(r.status, 200);
    assert.deepEqual(r.data, []);
  });

  await test('rota desconhecida devolve 404 em JSON', async () => {
    const r = await api.get('/api/qualquer-coisa');
    assert.equal(r.status, 404);
    assert.ok(r.data.error);
  });

  await test('validação: título obrigatório', async () => {
    const r = await api.post('/api/books', { total_pages: 10 });
    assert.equal(r.status, 400);
  });

  await test('validação: número de páginas (1 a 20000)', async () => {
    const zero = await api.post('/api/books', { title: 'X', total_pages: 0 });
    const big = await api.post('/api/books', { title: 'X', total_pages: 99999 });
    const float = await api.post('/api/books', { title: 'X', total_pages: 10.5 });
    assert.equal(zero.status, 400);
    assert.equal(big.status, 400);
    assert.equal(float.status, 400);
  });

  await test('status inválido no cadastro cai em "quero ler"', async () => {
    const r = await api.post('/api/books', { title: 'Temporário', total_pages: 10, status: 'xyz' });
    assert.equal(r.status, 201);
    assert.equal(r.data.status, 'want_to_read');
    await api.del(`/api/books/${r.data.id}`);
  });

  await test('cria livro na fila (quero ler)', async () => {
    const r = await api.post('/api/books', {
      title: 'Dom Casmurro',
      author: 'Machado de Assis',
      total_pages: 120,
    });
    assert.equal(r.status, 201);
    assert.equal(r.data.status, 'want_to_read');
    assert.equal(r.data.current_page, 0);
    assert.equal(r.data.position, 1);
    assert.equal(r.data.cover, -1);
    ids.dom = r.data.id;
  });

  await test('cria livro "lendo agora" com started_at', async () => {
    const r = await api.post('/api/books', { title: 'O Hobbit', total_pages: 300, status: 'reading' });
    assert.equal(r.status, 201);
    assert.equal(r.data.status, 'reading');
    assert.ok(r.data.started_at, 'started_at deveria estar preenchido');
    ids.hobbit = r.data.id;
  });

  await test('cria livro concluído (current = total, sessão registrada)', async () => {
    const r = await api.post('/api/books', { title: 'Contos', total_pages: 80, status: 'finished' });
    assert.equal(r.status, 201);
    assert.equal(r.data.current_page, 80);
    assert.ok(r.data.finished_at);
    ids.contos = r.data.id;
  });

  await test('filtros: ?status= e ?q= (busca por título/autor)', async () => {
    const byStatus = await api.get('/api/books?status=finished');
    assert.equal(byStatus.data.length, 1);
    assert.equal(byStatus.data[0].title, 'Contos');

    const byQuery = await api.get('/api/books?q=hobbit');
    assert.equal(byQuery.data.length, 1);
    assert.equal(byQuery.data[0].title, 'O Hobbit');

    const byAuthor = await api.get('/api/books?q=machado');
    assert.equal(byAuthor.data.length, 1);
  });

  await test('ordenação da lista: lendo → fila → concluídos', async () => {
    const r = await api.get('/api/books');
    const order = r.data.map((b) => b.title);
    assert.deepEqual(order, ['O Hobbit', 'Dom Casmurro', 'Contos']);
  });

  await test('progresso: começa a ler (want_to_read → reading)', async () => {
    const r = await api.post(`/api/books/${ids.dom}/progress`, { current_page: 30 });
    assert.equal(r.status, 200);
    assert.equal(r.data.status, 'reading');
    assert.equal(r.data.current_page, 30);
    assert.ok(r.data.started_at);
  });

  await test('progresso: estoura o total → concluído (com clamp)', async () => {
    const r = await api.post(`/api/books/${ids.dom}/progress`, { current_page: 999 });
    assert.equal(r.data.current_page, 120);
    assert.equal(r.data.status, 'finished');
    assert.ok(r.data.finished_at);
  });

  await test('progresso inválido (não inteiro) → 400', async () => {
    const r = await api.post(`/api/books/${ids.dom}/progress`, { current_page: 'muita' });
    assert.equal(r.status, 400);
  });

  await test('transições de status via PATCH (finished ⇄ reading → fila)', async () => {
    const fin = await api.patch(`/api/books/${ids.hobbit}`, { status: 'finished' });
    assert.equal(fin.data.current_page, 300);
    assert.ok(fin.data.finished_at);

    const re = await api.patch(`/api/books/${ids.hobbit}`, { status: 'reading' });
    assert.equal(re.data.current_page, 0, 'reler deve recomeçar do zero');
    assert.equal(re.data.finished_at, null);

    const back = await api.patch(`/api/books/${ids.hobbit}`, { status: 'want_to_read' });
    assert.equal(back.data.current_page, 0);
    assert.equal(back.data.started_at, null);
    assert.equal(back.data.finished_at, null);
  });

  await test('PATCH status inválido → 400; favorite funciona', async () => {
    const bad = await api.patch(`/api/books/${ids.hobbit}`, { status: 'xyz' });
    assert.equal(bad.status, 400);

    const fav = await api.patch(`/api/books/${ids.hobbit}`, { favorite: true });
    assert.equal(fav.data.favorite, 1);
    await api.patch(`/api/books/${ids.hobbit}`, { favorite: false });
  });

  await test('nota (rating): cria com 1-5, valor inválido → 400, PATCH atualiza/limpa', async () => {
    const r = await api.post('/api/books', {
      title: 'Admirável Mundo Novo',
      total_pages: 311,
      rating: 4,
    });
    assert.equal(r.status, 201);
    assert.equal(r.data.rating, 4);

    const bad = await api.post('/api/books', { title: 'Nota ruim', total_pages: 10, rating: 7 });
    assert.equal(bad.status, 400);
    const bad2 = await api.patch(`/api/books/${r.data.id}`, { rating: 0 });
    assert.equal(bad2.status, 400);

    const upd = await api.patch(`/api/books/${r.data.id}`, { rating: 5 });
    assert.equal(upd.data.rating, 5);
    const clr = await api.patch(`/api/books/${r.data.id}`, { rating: null });
    assert.equal(clr.data.rating, null, 'rating null limpa a nota');
    await api.del(`/api/books/${r.data.id}`);
  });

  await test('marcar como lido registra início e fim', async () => {
    const r = await api.post('/api/books', { title: 'Teste de datas', total_pages: 50 });
    assert.equal(r.data.started_at, null);
    assert.equal(r.data.finished_at, null);

    const fin = await api.patch(`/api/books/${r.data.id}`, { status: 'finished' });
    assert.ok(fin.data.started_at, 'início deve ser preenchido ao marcar como lido');
    assert.ok(fin.data.finished_at, 'fim deve ser preenchido ao marcar como lido');
    await api.del(`/api/books/${r.data.id}`);
  });

  await test('data escolhida ao marcar como lido vale para fim e início', async () => {
    const r = await api.post('/api/books', { title: 'Data retroativa', total_pages: 70 });
    const fin = await api.patch(`/api/books/${r.data.id}`, {
      status: 'finished',
      finished_at: '2026-11-15',
    });
    assert.equal(fin.data.status, 'finished');
    assert.ok(
      String(fin.data.finished_at).startsWith('2026-11-15'),
      'fim deve ser o dia escolhido'
    );
    assert.ok(
      String(fin.data.started_at).startsWith('2026-11-15'),
      'início coerente com o dia escolhido'
    );

    // correção posterior da data, sem trocar o status
    const fix = await api.patch(`/api/books/${r.data.id}`, { finished_at: '2026-11-20' });
    assert.ok(String(fix.data.finished_at).startsWith('2026-11-20'));
    await api.del(`/api/books/${r.data.id}`);
  });

  await test('cadastro já lido com data escolhida', async () => {
    const r = await api.post('/api/books', {
      title: 'Lido on the road',
      total_pages: 90,
      status: 'finished',
      finished_at: '2026-10-01',
    });
    assert.equal(r.status, 201);
    assert.ok(String(r.data.finished_at).startsWith('2026-10-01'));
    assert.ok(String(r.data.started_at).startsWith('2026-10-01'));
    await api.del(`/api/books/${r.data.id}`);
  });

  await test('data de conclusão inválida → 400 (POST e PATCH)', async () => {
    const badPost = await api.post('/api/books', {
      title: 'Data ruim',
      total_pages: 10,
      status: 'finished',
      finished_at: '15/11/2026',
    });
    assert.equal(badPost.status, 400);

    const r = await api.post('/api/books', { title: 'Data boa', total_pages: 10 });
    const badPatch = await api.patch(`/api/books/${r.data.id}`, { finished_at: '2026-02-30' });
    assert.equal(badPatch.status, 400, '30 de fevereiro não existe');
    await api.del(`/api/books/${r.data.id}`);
  });

  await test('fila: reordenar (POST /api/books/reorder)', async () => {
    const d = await api.post('/api/books', { title: 'Esquilo', total_pages: 90 });
    const s = await api.post('/api/books', { title: 'Sófocles', total_pages: 110 });
    ids.esquilo = d.data.id;
    ids.sofocles = s.data.id;

    const r = await api.post('/api/books/reorder', { ids: [ids.sofocles, ids.hobbit, ids.esquilo] });
    assert.equal(r.status, 200);

    const list = await api.get('/api/books?status=want_to_read');
    assert.deepEqual(
      list.data.map((b) => b.title),
      ['Sófocles', 'O Hobbit', 'Esquilo']
    );
  });

  await test('reordenar sem ids → 400', async () => {
    const r = await api.post('/api/books/reorder', { ids: [] });
    assert.equal(r.status, 400);
  });

  await test('capa: upload PNG (nome com hash), cache imutável, reenvio, remoção', async () => {
    // o hash do conteúdo entra no nome: mesma imagem ⇒ mesma URL,
    // imagem diferente ⇒ URL nova (invalida o cache antigo na hora)
    const hashEsperado = crypto
      .createHash('sha256')
      .update(Buffer.from(TINY_PNG_B64, 'base64'))
      .digest('hex')
      .slice(0, 8);
    const urlEsperada = `/covers/cover-${ids.esquilo}-${hashEsperado}.png`;

    const up = await api.post(`/api/books/${ids.esquilo}/cover`, {
      image: `data:image/png;base64,${TINY_PNG_B64}`,
    });
    assert.equal(up.status, 200);
    assert.equal(up.data.cover_url, urlEsperada, 'URL deve levar o hash do conteúdo');

    const file = await api.raw(urlEsperada);
    assert.equal(file.status, 200);
    assert.match(
      file.headers.get('cache-control') ?? '',
      /immutable/,
      'capas devem ser servidas com cache imutável'
    );
    const bytes = Buffer.from(await file.arrayBuffer());
    assert.ok(bytes.equals(Buffer.from(TINY_PNG_B64, 'base64')), 'bytes do arquivo diferem do enviado');

    // reenviar a MESMA imagem ⇒ mesma URL (cache do navegador continua válido)
    const again = await api.post(`/api/books/${ids.esquilo}/cover`, {
      image: `data:image/png;base64,${TINY_PNG_B64}`,
    });
    assert.equal(again.data.cover_url, urlEsperada);

    // imagem diferente ⇒ URL nova
    const outro = await api.post(`/api/books/${ids.esquilo}/cover`, {
      image: `data:image/png;base64,${OUTRO_PNG_B64}`,
    });
    assert.notEqual(outro.data.cover_url, urlEsperada);

    const bad = await api.post(`/api/books/${ids.esquilo}/cover`, {
      image: 'data:text/plain;base64,SGk=',
    });
    assert.equal(bad.status, 400);

    const off = await api.post(`/api/books/${ids.esquilo}/cover`, { image: null });
    assert.equal(off.data.cover_url, null);
  });

  await test('capa: livro inexistente → 404', async () => {
    const r = await api.post('/api/books/999999/cover', { image: null });
    assert.equal(r.status, 404);
  });

  await test('coleções: criar, validar, cor inválida vira verde', async () => {
    const ok = await api.post('/api/collections', { name: 'Clássicos', color: 'lavender' });
    assert.equal(ok.status, 201);
    assert.equal(ok.data.color, 'lavender');
    assert.equal(ok.data.book_count, 0);
    ids.col = ok.data.id;

    const noName = await api.post('/api/collections', { name: '   ' });
    assert.equal(noName.status, 400);

    const longName = await api.post('/api/collections', { name: 'x'.repeat(61) });
    assert.equal(longName.status, 400);

    const badColor = await api.post('/api/collections', { name: 'Sem cor', color: 'pink' });
    assert.equal(badColor.data.color, 'green');
    ids.colBad = badColor.data.id;
  });

  await test('coleções: adicionar/remover livros (idempotente)', async () => {
    const add = await api.post(`/api/collections/${ids.col}/books/${ids.dom}`);
    assert.equal(add.status, 200);
    const dup = await api.post(`/api/collections/${ids.col}/books/${ids.dom}`);
    assert.equal(dup.status, 200);

    const col = await api.get(`/api/collections/${ids.col}`);
    assert.equal(col.data.book_count, 1);
    assert.equal(col.data.books[0].title, 'Dom Casmurro');

    const list = await api.get('/api/collections');
    const row = list.data.find((c) => c.id === ids.col);
    assert.equal(row.book_count, 1);

    const rm = await api.del(`/api/collections/${ids.col}/books/${ids.dom}`);
    assert.equal(rm.status, 200);
    const after = await api.get(`/api/collections/${ids.col}`);
    assert.equal(after.data.book_count, 0);
  });

  await test('coleções: PATCH nome/cor; coleções/livros inexistentes → 404', async () => {
    const p = await api.patch(`/api/collections/${ids.col}`, { name: 'Clássicos BR', color: 'rose' });
    assert.equal(p.data.name, 'Clássicos BR');
    assert.equal(p.data.color, 'lavender', 'cor inválida deve manter a anterior');

    const nfCol = await api.post(`/api/collections/999999/books/${ids.dom}`);
    assert.equal(nfCol.status, 404);
    const nfBook = await api.post(`/api/collections/${ids.col}/books/999999`);
    assert.equal(nfBook.status, 404);

    const d = await api.del(`/api/collections/${ids.colBad}`);
    assert.equal(d.status, 200);
    const gone = await api.get(`/api/collections/${ids.colBad}`);
    assert.equal(gone.status, 404);
  });

  await test('FK cascade: deletar livro remove sessões e vínculos de coleção', async () => {
    const book = await api.post('/api/books', { title: 'Cascade', total_pages: 50 });
    const cascadeId = book.data.id;
    await api.post(`/api/books/${cascadeId}/progress`, { current_page: 25 });
    await api.post(`/api/collections/${ids.col}/books/${cascadeId}`);

    const sessionsBefore = dbDirect
      .prepare('SELECT COUNT(*) AS c FROM sessions WHERE book_id = ?')
      .get(cascadeId).c;
    assert.ok(sessionsBefore > 0, 'sessão deveria existir antes do delete');

    const del = await api.del(`/api/books/${cascadeId}`);
    assert.equal(del.status, 200);

    const sessionsAfter = dbDirect
      .prepare('SELECT COUNT(*) AS c FROM sessions WHERE book_id = ?')
      .get(cascadeId).c;
    const links = dbDirect
      .prepare('SELECT COUNT(*) AS c FROM book_collections WHERE book_id = ?')
      .get(cascadeId).c;
    assert.equal(sessionsAfter, 0, 'sessões órfãs após delete do livro');
    assert.equal(links, 0, 'vínculos de coleção órfãos após delete do livro');
  });

  await test('meta anual: validar e persistir', async () => {
    const initial = await api.get('/api/stats/year');
    assert.equal(initial.data.goal, 0);

    const bad1 = await api.put('/api/stats/year/goal', { goal: 0 });
    const bad2 = await api.put('/api/stats/year/goal', { goal: 1001 });
    const bad3 = await api.put('/api/stats/year/goal', { goal: 'abc' });
    assert.equal(bad1.status, 400);
    assert.equal(bad2.status, 400);
    assert.equal(bad3.status, 400);

    const ok = await api.put('/api/stats/year/goal', { goal: 30 });
    assert.deepEqual(ok.data, { goal: 30 });

    const year = await api.get('/api/stats/year');
    assert.equal(year.data.goal, 30);
    assert.equal(year.data.monthly.length, 12);
    // Dom (120) + Contos (80) concluídos hoje
    assert.equal(year.data.finished, 2);
    assert.equal(year.data.pagesRead, 200);
    const dez = year.data.monthly.find((m) => m.month === todayStr().slice(0, 7));
    assert.equal(dez.count, 2);
  });

  await test('estatísticas: totais, páginas, streak e últimos 14 dias', async () => {
    const r = await api.get('/api/stats');
    assert.equal(r.status, 200);

    // 5 livros: Dom (finished), Hobbit (want), Contos (finished), Esquilo (want), Sófocles (want)
    assert.equal(r.data.totals.total, 5);
    assert.equal(r.data.totals.finished, 2);
    assert.equal(r.data.totals.want_to_read, 3);
    assert.equal(r.data.totals.reading, 0);

    assert.equal(r.data.pages.read, 200, 'páginas lidas = concluídos (120+80) + lendo (0)');
    assert.ok(r.data.pages.today > 0, 'deve haver páginas hoje');

    // só houve sessões hoje → streak = 1
    assert.equal(r.data.streak, 1);

    assert.equal(r.data.last14Days.length, 14);
    assert.equal(r.data.last14Days[13].day, todayStr());
    assert.equal(r.data.highlights.finishedThisYear, 2);
    assert.equal(r.data.highlights.avgPagesFinished, 100);
  });

  await test('seed é bloqueado enquanto a estante não está vazia', async () => {
    const r = await api.post('/api/seed');
    assert.equal(r.status, 409);
  });

  await test('delete de livro inexistente → 404', async () => {
    const r = await api.del('/api/books/999999');
    assert.equal(r.status, 404);
  });

  // ------------------------------------------------------------ rede local

  await test('rede: /api/network informa endereços para outros aparelhos', async () => {
    const r = await api.get('/api/network');
    assert.equal(r.status, 200);
    assert.equal(typeof r.data.port, 'number');
    assert.ok(Array.isArray(r.data.urls));
    assert.ok(
      r.data.primary === null || /^http:\/\/[\d.]+:\d+$/.test(r.data.primary),
      'primary deve ser uma URL http ou null'
    );
    for (const u of r.data.urls) assert.match(u, /^http:\/\/[\d.]+:\d+$/);
  });

  // ------------------------------------------------------------ perfil/config

  await test('perfil: valores padrão antes de qualquer PATCH', async () => {
    const r = await api.get('/api/profile');
    assert.equal(r.status, 200);
    assert.deepEqual(r.data, {
      name: '',
      avatar: '',
      appName: 'Estante',
      showQuote: true,
      quoteCategory: 'all',
      palette: 'rose',
    });
  });

  await test('perfil: PATCH atualiza nome, nome do app e citação', async () => {
    const r = await api.patch('/api/profile', {
      name: '  Marina  ',
      appName: 'Estante da Marina',
      showQuote: false,
      quoteCategory: 'motivacional',
      palette: 'salvia',
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.name, 'Marina', 'nome deve ser aparado');
    assert.equal(r.data.appName, 'Estante da Marina');
    assert.equal(r.data.showQuote, false);
    assert.equal(r.data.quoteCategory, 'motivacional');
    assert.equal(r.data.palette, 'salvia');

    const persistido = await api.get('/api/profile');
    assert.equal(persistido.data.name, 'Marina');
    assert.equal(persistido.data.appName, 'Estante da Marina');
    assert.equal(persistido.data.palette, 'salvia');
  });

  await test('perfil: appName vazio volta para "Estante"', async () => {
    const r = await api.patch('/api/profile', { appName: '   ' });
    assert.equal(r.data.appName, 'Estante');
  });

  await test('perfil: validações (nome longo, categoria inválida, paleta inválida, avatar não-imagem)', async () => {
    const nomeLongo = await api.patch('/api/profile', { name: 'x'.repeat(61) });
    assert.equal(nomeLongo.status, 400);

    const catInvalida = await api.patch('/api/profile', { quoteCategory: 'fofura' });
    assert.equal(catInvalida.status, 400);

    const paletaInvalida = await api.patch('/api/profile', { palette: 'arco-iris' });
    assert.equal(paletaInvalida.status, 400);

    const avatarRuim = await api.patch('/api/profile', { avatar: 'http://exemplo.com/foto.png' });
    assert.equal(avatarRuim.status, 400);
  });

  await test('perfil: avatar dataURL é aceito e pode ser removido', async () => {
    const up = await api.patch('/api/profile', {
      avatar: `data:image/png;base64,${TINY_PNG_B64}`,
    });
    assert.equal(up.status, 200);
    assert.ok(up.data.avatar.startsWith('data:image/png;base64,'));

    const rm = await api.patch('/api/profile', { avatar: '' });
    assert.equal(rm.data.avatar, '');
  });

  await test('perfil: PATCH parcial não apaga campos não enviados', async () => {
    await api.patch('/api/profile', { name: 'Bel', quoteCategory: 'emotivas' });
    const parcial = await api.patch('/api/profile', { showQuote: true });
    assert.equal(parcial.data.name, 'Bel');
    assert.equal(parcial.data.quoteCategory, 'emotivas');
    assert.equal(parcial.data.showQuote, true);
  });
} finally {
  await stopServer(srvA);
  try { dbDirect?.close(); } catch { /* já fechado */ }
  fs.rmSync(tmpA, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

// ============================================================================
// FASE B — banco novo + seed: dados de exemplo, streak de 14 dias
// ============================================================================
const tmpB = fs.mkdtempSync(path.join(os.tmpdir(), 'estante-e2e-b-'));
const portB = await pickPort();
let srvB = startServer(tmpB, portB);

try {
  await waitHealth(portB);
  const apiB = makeApi(portB);

  await test('seed carrega 9 livros de uma vez', async () => {
    const r = await apiB.post('/api/seed');
    assert.equal(r.status, 201);
    assert.deepEqual(r.data, { seeded: true, books: 9 });
  });

  await test('estante com 9 livros; Duna lendo (214/607)', async () => {
    const r = await apiB.get('/api/books');
    assert.equal(r.data.length, 9);
    const duna = r.data.find((b) => b.title === 'Duna');
    assert.ok(duna);
    assert.equal(duna.status, 'reading');
    assert.equal(duna.current_page, 214);
    assert.equal(duna.total_pages, 607);

    const vento = r.data.find((b) => b.title === 'O Nome do Vento');
    assert.equal(vento.rating, 5, 'seed dá nota de exemplo aos livros');
    const fundacao = r.data.find((b) => b.title === 'Fundação');
    assert.equal(fundacao.rating, null, 'livro da fila começa sem nota');
  });

  await test('seed: streak de 14 dias consecutivos', async () => {
    const r = await apiB.get('/api/stats');
    assert.equal(r.data.streak, 14);
    assert.equal(r.data.last14Days.length, 14);
    assert.equal(r.data.last14Days[0].day, daysAgoStr(13));
    assert.equal(r.data.last14Days[0].pages, 18);
    assert.equal(r.data.last14Days[13].day, todayStr());
    assert.equal(r.data.last14Days[13].pages, 14);
    const soma = r.data.last14Days.reduce((acc, d) => acc + d.pages, 0);
    assert.equal(soma, 214, 'soma dos 14 dias deve fechar as 214 páginas da Duna');
  });

  await test('seed: 2 coleções com 3 livros cada', async () => {
    const r = await apiB.get('/api/collections');
    assert.equal(r.data.length, 2);
    const fav = r.data.find((c) => c.name === 'Favoritos');
    const fic = r.data.find((c) => c.name === 'Ficção científica');
    assert.ok(fav && fic);
    assert.equal(fav.book_count, 3);
    assert.equal(fic.book_count, 3);
  });

  await test('seed: meta anual 24 livros', async () => {
    const r = await apiB.get('/api/stats/year');
    assert.equal(r.data.goal, 24);
    assert.ok(r.data.finished >= 1, 'deve haver livros concluídos');
  });

  await test('progresso na Duna soma no dia e mantém o streak', async () => {
    const books = await apiB.get('/api/books');
    const duna = books.data.find((b) => b.title === 'Duna');
    const r = await apiB.post(`/api/books/${duna.id}/progress`, { current_page: 220 });
    assert.equal(r.data.current_page, 220);

    const stats = await apiB.get('/api/stats');
    assert.equal(stats.data.streak, 14);
    assert.equal(stats.data.pages.today, 14 + 6);
  });

  await test('seed segunda vez → 409', async () => {
    const r = await apiB.post('/api/seed');
    assert.equal(r.status, 409);
  });
} finally {
  await stopServer(srvB);
  fs.rmSync(tmpB, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

// ============================================================================
// FASE C — modo login (ESTANTE_AUTH=1): contas, JWT, isolamento por usuário
//          (IDOR), super admin por variáveis de ambiente e freio brute force.
// ============================================================================
const ADMIN_USER = 'supertest';
const ADMIN_PASS = 'senhaAdmin123';
const tmpC = fs.mkdtempSync(path.join(os.tmpdir(), 'estante-e2e-c-'));
const portC = await pickPort();
let srvC = startServer(tmpC, portC, {
  ESTANTE_AUTH: '1',
  ESTANTE_ADMIN_USER: ADMIN_USER,
  ESTANTE_ADMIN_PASSWORD: ADMIN_PASS,
});
let dbC;

try {
  await waitHealth(portC);
  dbC = new DatabaseSync(path.join(tmpC, 'estante.db'), { readOnly: true });
  const apiC = makeApi(portC); // sem token
  let adminApi = null;
  let leitorApi = null;
  let leitorToken = '';
  let leitorId = 0;
  let leitorBookId = 0;
  let outroId = 0;
  let outroApi = null;

  await test('auth: /api/auth/config anuncia login ativo', async () => {
    const r = await apiC.get('/api/auth/config');
    assert.equal(r.status, 200);
    assert.equal(r.data.authEnabled, true);
  });

  await test('auth: rotas de dados sem token devolvem 401', async () => {
    for (const p of ['/api/books', '/api/collections', '/api/stats', '/api/profile', '/api/admin/users']) {
      const r = await apiC.get(p);
      assert.equal(r.status, 401, `${p} deveria exigir login`);
    }
  });

  await test('auth: cadastro valida usuário (5-30), e-mail, senha (8+ com letras e números)', async () => {
    const curto = await apiC.post('/api/auth/register', { username: 'abc', email: 'a@a.com', password: 'senhaforte1' });
    assert.equal(curto.status, 400, 'usuário de 3 caracteres deve ser recusado');
    const emailRuim = await apiC.post('/api/auth/register', { username: 'usuariovalido', email: 'nao-e-email', password: 'senhaforte1' });
    assert.equal(emailRuim.status, 400);
    const senhaCurta = await apiC.post('/api/auth/register', { username: 'usuariovalido', email: 'a@a.com', password: '1234567' });
    assert.equal(senhaCurta.status, 400);
    const soLetras = await apiC.post('/api/auth/register', { username: 'usuariovalido', email: 'a@a.com', password: 'somenteletras' });
    assert.equal(soLetras.status, 400, 'senha sem números deve ser recusada');
    // (senha só com números cai na mesma regra — uma chamada cobre as duas
    // direções porque o rate limit de cadastro é de 10 tentativas/hora/IP)
  });

  await test('auth: cadastro cria conta e devolve JWT (3 segmentos)', async () => {
    const r = await apiC.post('/api/auth/register', {
      username: 'leitorteste',
      email: 'Leitor@Exemplo.com',
      password: 'senhaLeitor1',
    });
    assert.equal(r.status, 201);
    assert.equal(r.data.user.role, 'user');
    assert.equal(r.data.user.email, 'leitor@exemplo.com', 'e-mail deve ser normalizado');
    assert.equal(r.data.token.split('.').length, 3, 'token deve ser JWT (header.payload.assinatura)');
    leitorId = r.data.user.id;
    leitorToken = r.data.token;
    leitorApi = makeApi(portC, r.data.token);
  });

  await test('auth: usuário duplicado (mesmo case ou não) ou e-mail → 409', async () => {
    const dupUser = await apiC.post('/api/auth/register', { username: 'leitorteste', email: 'outro@a.com', password: 'senhaforte1' });
    assert.equal(dupUser.status, 409);
    const dupCase = await apiC.post('/api/auth/register', { username: 'LeitorTeste', email: 'outro2@a.com', password: 'senhaforte1' });
    assert.equal(dupCase.status, 409, 'diferença de maiúsculas NÃO cria conta nova');
    const dupEmail = await apiC.post('/api/auth/register', { username: 'outrousumaior', email: 'LEITOR@exemplo.com', password: 'senhaforte1' });
    assert.equal(dupEmail.status, 409);
  });

  await test('auth: login senha errada → 401; correta → 200', async () => {
    const bad = await apiC.post('/api/auth/login', { username: 'leitorteste', password: 'senhaerrada1' });
    assert.equal(bad.status, 401);
    const ok = await apiC.post('/api/auth/login', { username: 'leitorteste', password: 'senhaLeitor1' });
    assert.equal(ok.status, 200);
    assert.ok(ok.data.token);
  });

  await test('auth: login também aceita e-mail e maiúsculas diferentes', async () => {
    const porEmail = await apiC.post('/api/auth/login', { username: 'LEITOR@exemplo.com', password: 'senhaLeitor1' });
    assert.equal(porEmail.status, 200);
    const porCase = await apiC.post('/api/auth/login', { username: 'LeitorTeste', password: 'senhaLeitor1' });
    assert.equal(porCase.status, 200, 'login deve ignorar maiúsculas do usuário');
  });

  await test('auth: /me com token válido; token lixo/adulterado → 401', async () => {
    const ok = await leitorApi.get('/api/auth/me');
    assert.equal(ok.status, 200);
    assert.equal(ok.data.user.username, 'leitorteste');

    const lixo = await makeApi(portC, 'isso.nao.e.jwt').get('/api/auth/me');
    assert.equal(lixo.status, 401);

    const parts = leitorToken.split('.');
    const sig = parts[2];
    parts[2] = sig.slice(0, -1) + (sig.endsWith('A') ? 'B' : 'A');
    const tampered = await makeApi(portC, parts.join('.')).get('/api/auth/me');
    assert.equal(tampered.status, 401, 'assinatura adulterada deve ser recusada');
  });

  await test('admin: bootstrap pelas variáveis de ambiente cria o super admin', async () => {
    const r = await apiC.post('/api/auth/login', { username: ADMIN_USER, password: ADMIN_PASS });
    assert.equal(r.status, 200);
    assert.equal(r.data.user.role, 'admin');
    adminApi = makeApi(portC, r.data.token);
  });

  await test('admin: conta comum não acessa /api/admin (403)', async () => {
    const r = await leitorApi.get('/api/admin/users');
    assert.equal(r.status, 403);
  });

  await test('IDOR: livros são isolados por usuário (do outro = 404)', async () => {
    const criar = await leitorApi.post('/api/books', { title: 'Livro do Leitor', total_pages: 100 });
    assert.equal(criar.status, 201);
    leitorBookId = criar.data.id;

    const reg = await apiC.post('/api/auth/register', { username: 'outroleitor', email: 'outro@exemplo.com', password: 'senhaOutro1' });
    assert.equal(reg.status, 201);
    outroId = reg.data.user.id;
    outroApi = makeApi(portC, reg.data.token);

    const lista = await outroApi.get('/api/books');
    assert.deepEqual(lista.data, [], 'conta nova começa com estante vazia');

    const meu = await outroApi.post('/api/books', { title: 'Livro do Outro', total_pages: 50 });
    assert.equal(meu.status, 201);

    const tentativas = [
      () => outroApi.get(`/api/books/${leitorBookId}`),
      () => outroApi.patch(`/api/books/${leitorBookId}`, { title: 'hackeado' }),
      () => outroApi.post(`/api/books/${leitorBookId}/progress`, { current_page: 10 }),
      () => outroApi.post(`/api/books/${leitorBookId}/cover`, { image: null }),
      () => outroApi.del(`/api/books/${leitorBookId}`),
    ];
    for (const fn of tentativas) {
      const r = await fn();
      assert.equal(r.status, 404, 'livro alheio deve parecer inexistente');
    }

    // reorder não pode mexer em livro de outro
    await outroApi.post('/api/books/reorder', { ids: [leitorBookId] });
    const intacto = await leitorApi.get(`/api/books/${leitorBookId}`);
    assert.equal(intacto.status, 200, 'livro continua com o dono');
  });

  await test('IDOR: coleções e vínculos são isolados por usuário', async () => {
    const col = await leitorApi.post('/api/collections', { name: 'Coleção do Leitor' });
    assert.equal(col.status, 201);

    const lista = await outroApi.get('/api/collections');
    assert.deepEqual(lista.data, []);

    const nf = await outroApi.get(`/api/collections/${col.data.id}`);
    assert.equal(nf.status, 404);

    // não consegue colocar livro alheio na própria coleção
    const minha = await outroApi.post('/api/collections', { name: 'Coleção do Outro' });
    const add = await outroApi.post(`/api/collections/${minha.data.id}/books/${leitorBookId}`);
    assert.equal(add.status, 404);
  });

  await test('IDOR: estatísticas e perfil são de cada conta', async () => {
    const stats = await leitorApi.get('/api/stats');
    assert.equal(stats.data.totals.total, 1);
    const statsOutro = await outroApi.get('/api/stats');
    assert.equal(statsOutro.data.totals.total, 1);

    await leitorApi.patch('/api/profile', { name: 'Leitor', palette: 'salvia' });
    const perfil = await leitorApi.get('/api/profile');
    assert.equal(perfil.data.name, 'Leitor');
    const perfilOutro = await outroApi.get('/api/profile');
    assert.equal(perfilOutro.data.name, '', 'perfil do outro não é afetado');
    assert.equal(perfilOutro.data.palette, 'rose');
  });

  await test('admin: lista contas com contagem de livros/coleções', async () => {
    const r = await adminApi.get('/api/admin/users');
    assert.equal(r.status, 200);
    const nomes = r.data.map((u) => u.username);
    assert.ok(nomes.includes(ADMIN_USER));
    assert.ok(nomes.includes('leitorteste'));
    assert.ok(nomes.includes('outroleitor'));
    const leitor = r.data.find((u) => u.username === 'leitorteste');
    assert.equal(leitor.book_count, 1);
    assert.equal(leitor.collection_count, 1);
    assert.equal(leitor.role, 'user');
  });

  await test('admin: redefine senha (senha curta → 400; velha falha, nova vale)', async () => {
    const curta = await adminApi.patch(`/api/admin/users/${leitorId}`, { password: '123' });
    assert.equal(curta.status, 400);

    const reset = await adminApi.patch(`/api/admin/users/${leitorId}`, { password: 'novaSenha123' });
    assert.equal(reset.status, 200);

    const antiga = await apiC.post('/api/auth/login', { username: 'leitorteste', password: 'senhaLeitor1' });
    assert.equal(antiga.status, 401);
    const nova = await apiC.post('/api/auth/login', { username: 'leitorteste', password: 'novaSenha123' });
    assert.equal(nova.status, 200);
  });

  await test('admin: não apaga a própria conta (400)', async () => {
    const lista = await adminApi.get('/api/admin/users');
    const eu = lista.data.find((u) => u.role === 'admin');
    const r = await adminApi.del(`/api/admin/users/${eu.id}`);
    assert.equal(r.status, 400);
  });

  await test('admin: apagar conta remove TODOS os dados dela', async () => {
    const r = await adminApi.del(`/api/admin/users/${outroId}`);
    assert.equal(r.status, 200);

    const books = dbC.prepare('SELECT COUNT(*) AS c FROM books WHERE user_id = ?').get(outroId).c;
    const cols = dbC.prepare('SELECT COUNT(*) AS c FROM collections WHERE user_id = ?').get(outroId).c;
    const sess = dbC.prepare('SELECT COUNT(*) AS c FROM sessions WHERE user_id = ?').get(outroId).c;
    const user = dbC.prepare('SELECT COUNT(*) AS c FROM users WHERE id = ?').get(outroId).c;
    assert.equal(books, 0, 'livros do usuário apagado');
    assert.equal(cols, 0, 'coleções do usuário apagado');
    assert.equal(sess, 0, 'sessões do usuário apagado');
    assert.equal(user, 0, 'conta apagada');

    const lista = await adminApi.get('/api/admin/users');
    assert.ok(!lista.data.some((u) => u.id === outroId));
  });

  await test('seed no modo login: exemplos pertencem a quem pediu', async () => {
    const cheio = await leitorApi.post('/api/seed');
    assert.equal(cheio.status, 409, 'leitor já tem livros — seed só em estante vazia');

    // 'abc12' tem exatamente 5 caracteres — prova que o mínimo novo vale.
    const reg = await apiC.post('/api/auth/register', { username: 'abc12', email: 'seed@exemplo.com', password: 'senhaSeed1' });
    assert.equal(reg.status, 201);
    const seed = await makeApi(portC, reg.data.token).post('/api/seed');
    assert.equal(seed.status, 201);
    assert.equal(seed.data.books, 9);
  });

  await test('brute force: excesso de logins errados → 429', async () => {
    let got429 = false;
    for (let i = 0; i < 16 && !got429; i++) {
      const r = await apiC.post('/api/auth/login', { username: ADMIN_USER, password: 'senha-errada' });
      if (r.status === 429) got429 = true;
      else assert.equal(r.status, 401);
    }
    assert.ok(got429, 'deveria travar após excesso de tentativas erradas');
  });
} finally {
  await stopServer(srvC);
  try { dbC?.close(); } catch { /* já fechado */ }
  fs.rmSync(tmpC, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

// ------------------------------------------------------------------ resumo --
console.log('');
console.log('Estante — testes e2e');
console.log('');
for (const l of lines) console.log(l);
console.log('');
console.log(`  ${passed} passaram, ${failed} falharam`);
console.log('');
process.exit(failed ? 1 : 0);