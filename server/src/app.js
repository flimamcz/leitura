import express from 'express';
import cors from 'cors';
import booksRouter from './routes/books.js';
import statsRouter from './routes/stats.js';
import collectionsRouter from './routes/collections.js';
import profileRouter from './routes/profile.js';
import networkRouter from './routes/network.js';
import { seedDatabase } from './seed.js';
import { coversDir } from './db.js';

// Cria o app Express com todas as rotas da API.
// `beforeRoutes` permite encaixar middleware (ex.: cabeçalho de assinatura
// do exe) antes das rotas; `beforeNotFound` encaixa middleware (ex.: frontend
// embutido do exe) antes do 404 padrão da API.
export function createApp({ beforeNotFound = [], beforeRoutes = [] } = {}) {
  const app = express();
  app.disable('x-powered-by'); // não anuncia o stack nas respostas
  app.use(cors());
  app.use(express.json({ limit: '8mb' }));
  // capas têm hash de conteúdo no nome (cover-<id>-<hash>.<ext>): conteúdo
  // novo ⇒ nome novo ⇒ cache imutável de 1 ano sem revalidação
  app.use(
    '/covers',
    express.static(coversDir, {
      maxAge: '365d',
      immutable: true,
      index: false,
      extensions: [],
    })
  );
  for (const mw of beforeRoutes) app.use(mw);

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/books', booksRouter);
  app.use('/api/stats', statsRouter);
  app.use('/api/collections', collectionsRouter);
  app.use('/api/profile', profileRouter);
  app.use('/api/network', networkRouter);

  // Carrega dados de exemplo (somente em estante vazia)
  app.post('/api/seed', (_req, res) => {
    const result = seedDatabase();
    if (!result.seeded) {
      return res
        .status(409)
        .json({
          error:
            'A estante já possui livros. Os exemplos só podem ser carregados em uma estante vazia.',
        });
    }
    res.status(201).json(result);
  });

  for (const mw of beforeNotFound) app.use(mw);

  app.use((_req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Erro interno do servidor.' });
  });

  return app;
}