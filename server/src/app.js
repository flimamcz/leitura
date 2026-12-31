import express from 'express';
import cors from 'cors';
import booksRouter from './routes/books.js';
import statsRouter from './routes/stats.js';
import collectionsRouter from './routes/collections.js';
import profileRouter from './routes/profile.js';
import networkRouter from './routes/network.js';
import { seedDatabase } from './seed.js';
import { coversDir, remote } from './db.js';
import { readCover } from './covers-store.js';
import { ah } from './async-handler.js';
import authRouter from './routes/auth.js';
import adminRouter from './routes/admin.js';
import { requireAuth } from './auth.js';

// Cria o app Express com todas as rotas da API.
// `beforeRoutes` permite encaixar middleware (ex.: cabeçalho de assinatura
// do exe) antes das rotas; `beforeNotFound` encaixa middleware (ex.: frontend
// embutido do exe) antes do 404 padrão da API.
export function createApp({ beforeNotFound = [], beforeRoutes = [] } = {}) {
  const app = express();
  app.disable('x-powered-by'); // não anuncia o stack nas respostas
  // Render/Vercel ficam na frente do servidor: sem isto, req.ip seria o do
  // proxy e o freio de brute force (por IP) travaria todo mundo junto.
  app.set('trust proxy', 1);
  app.use(cors());
  app.use(express.json({ limit: '8mb' }));
  // capas têm hash de conteúdo no nome (cover-<id>-<hash>.<ext>): conteúdo
  // novo ⇒ nome novo ⇒ cache imutável de 1 ano sem revalidação.
  // Local: arquivos em disco. Remote (Turso): linhas na tabela covers.
  if (remote) {
    app.get(
      '/covers/:name',
      ah(async (req, res) => {
        const cover = await readCover(`/covers/${req.params.name}`);
        if (!cover) return res.status(404).json({ error: 'Capa não encontrada.' });
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('Content-Type', cover.mime);
        res.send(cover.data);
      })
    );
  } else {
    app.use(
      '/covers',
      express.static(coversDir, {
        maxAge: '365d',
        immutable: true,
        index: false,
        extensions: [],
      })
    );
  }
  for (const mw of beforeRoutes) app.use(mw);

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  // Login (register/login/config são públicos; /me se protege sozinho).
  app.use('/api/auth', authRouter);
  // Daqui pra frente, todo /api exige sessão no modo hospedado; no exe o
  // requireAuth só injeta o usuário 1 e segue. /covers fica de fora de
  // propósito (ver comentário em auth.js).
  app.use('/api', (req, res, next) => requireAuth(req, res, next));
  app.use('/api/books', booksRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/stats', statsRouter);
  app.use('/api/collections', collectionsRouter);
  app.use('/api/profile', profileRouter);
  app.use('/api/network', networkRouter);

  // Carrega dados de exemplo (somente em estante vazia)
  app.post('/api/seed', ah(async (req, res) => {
    const result = await seedDatabase(req.uid);
    if (!result.seeded) {
      return res
        .status(409)
        .json({
          error:
            'A estante já possui livros. Os exemplos só podem ser carregados em uma estante vazia.',
        });
    }
    res.status(201).json(result);
  }));

  for (const mw of beforeNotFound) app.use(mw);

  app.use((_req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Erro interno do servidor.' });
  });

  return app;
}