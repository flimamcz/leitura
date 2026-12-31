import { db } from './db.js';
import { nowStr, daysAgoStr } from './dates.js';

// Dados de exemplo — carregados apenas em uma estante vazia, via botão "Carregar exemplos".
export function seedDatabase() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM books').get().c;
  if (count > 0) return { seeded: false, books: 0 };

  const now = nowStr();

  const sample = [
    {
      title: 'O Nome do Vento',
      author: 'Patrick Rothfuss',
      total_pages: 656,
      current_page: 656,
      status: 'finished',
      position: 0,
      notes: 'A melhor sequência de fantasia que li em anos. A narrativa do Kvothe envolvente do início ao fim.',
      cover: 4,
      started_ago: 130,
      finished_ago: 42,
      created_ago: 140,
    },
    {
      title: 'Duna',
      author: 'Frank Herbert',
      total_pages: 607,
      current_page: 214,
      status: 'reading',
      position: 0,
      notes: 'O ritmo exige paciência no meio do livro, mas o worldbuilding é inacreditável.',
      cover: 1,
      started_ago: 16,
      finished_ago: null,
      created_ago: 20,
    },
    {
      title: 'A Revolução dos Bichos',
      author: 'George Orwell',
      total_pages: 112,
      current_page: 112,
      status: 'finished',
      position: 0,
      notes: 'Leitura rápida e afiada. Assustadoramente atual.',
      cover: 3,
      started_ago: 18,
      finished_ago: 12,
      created_ago: 19,
    },
    {
      title: '1984',
      author: 'George Orwell',
      total_pages: 328,
      current_page: 328,
      status: 'finished',
      position: 0,
      notes: '',
      cover: 2,
      started_ago: 160,
      finished_ago: 150,
      created_ago: 170,
    },
    {
      title: 'O Mestre e Margarida',
      author: 'Mikhail Bulgakov',
      total_pages: 384,
      current_page: 384,
      status: 'finished',
      position: 0,
      notes: 'O gato parlante e a visita ao Woland. Maravilhoso.',
      cover: 5,
      started_ago: 100,
      finished_ago: 90,
      created_ago: 110,
    },
    {
      title: 'O Problema dos Três Corpos',
      author: 'Liu Cixin',
      total_pages: 302,
      current_page: 302,
      status: 'finished',
      position: 0,
      notes: 'Ideias de engenharia civil em escala cósmica.',
      cover: 0,
      started_ago: 82,
      finished_ago: 75,
      created_ago: 90,
    },
    {
      title: 'Fundação',
      author: 'Isaac Asimov',
      total_pages: 244,
      current_page: 0,
      status: 'want_to_read',
      position: 1,
      notes: '',
      cover: 2,
      started_ago: null,
      finished_ago: null,
      created_ago: 8,
    },
    {
      title: 'O Hobbit',
      author: 'J. R. R. Tolkien',
      total_pages: 336,
      current_page: 0,
      status: 'want_to_read',
      position: 2,
      notes: 'Para reler antes da viagem para a Nova Zelândia.',
      cover: 5,
      started_ago: null,
      finished_ago: null,
      created_ago: 8,
    },
    {
      title: 'Circe',
      author: 'Madeline Miller',
      total_pages: 393,
      current_page: 0,
      status: 'want_to_read',
      position: 3,
      notes: '',
      cover: 3,
      started_ago: null,
      finished_ago: null,
      created_ago: 7,
    },
  ];

  const insertBook = db.prepare(
    `INSERT INTO books (title, author, total_pages, current_page, status, position, notes, cover, started_at, finished_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  db.transaction(() => {
    for (const b of sample) {
      insertBook.run(
        b.title,
        b.author,
        b.total_pages,
        b.current_page,
        b.status,
        b.position,
        b.notes,
        b.cover,
        b.started_ago === null ? null : `${daysAgoStr(b.started_ago)} 20:00:00`,
        b.finished_ago === null ? null : `${daysAgoStr(b.finished_ago)} 21:30:00`,
        `${daysAgoStr(b.created_ago)} 09:00:00`,
        now
      );
    }

    // Sessões de leitura do livro "Duna" (últimos 14 dias, somando 214 páginas)
    const duna = db.prepare(`SELECT id FROM books WHERE title = 'Duna'`).get();
    if (duna) {
      const perDay = [18, 12, 16, 20, 14, 18, 12, 16, 20, 14, 18, 12, 10]; // dias -13..-1 (soma 200)
      const insertSession = db.prepare(
        'INSERT INTO sessions (book_id, pages, day, created_at) VALUES (?, ?, ?, ?)'
      );
      perDay.forEach((pages, i) => {
        insertSession.run(duna.id, pages, daysAgoStr(13 - i), `${daysAgoStr(13 - i)} 22:10:00`);
      });
      insertSession.run(duna.id, 14, daysAgoStr(0), now); // hoje, fecha em 214
    }

    // Coleções de exemplo
    const insertCollection = db.prepare(
      'INSERT INTO collections (name, color, created_at) VALUES (?, ?, ?)'
    );
    const linkBook = db.prepare(
      'INSERT OR IGNORE INTO book_collections (book_id, collection_id) VALUES (?, ?)'
    );
    const bookIdByTitle = (title) => db.prepare('SELECT id FROM books WHERE title = ?').get(title).id;

    const favoritos = insertCollection.run('Favoritos', 'accent', now).lastInsertRowid;
    const ficcao = insertCollection.run('Ficção científica', 'blue', now).lastInsertRowid;

    for (const t of ['O Nome do Vento', 'Duna', 'O Mestre e Margarida']) {
      linkBook.run(bookIdByTitle(t), favoritos);
    }
    for (const t of ['1984', 'O Problema dos Três Corpos', 'Fundação']) {
      linkBook.run(bookIdByTitle(t), ficcao);
    }

    // Meta anual de exemplo
    db.prepare(
      `INSERT INTO settings (key, value) VALUES ('annual_goal', '24')
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run();
  })();

  return { seeded: true, books: sample.length };
}