import { Router } from 'express';
import { db } from '../db.js';
import { todayStr, daysAgoStr, shiftDayStr, lastMonthKeys, yearMonthKeys } from '../dates.js';
import { ah } from '../async-handler.js';

const router = Router();

// ---------------------------------------------------------------- meta anual

async function getGoal() {
  const row = await db.get(`SELECT value FROM settings WHERE key = 'annual_goal'`);
  return row ? Number(row.value) || 0 : 0;
}

// GET /api/stats/year — resumo do ano (meta, concluídos, páginas, por mês)
router.get(
  '/year',
  ah(async (_req, res) => {
    const year = todayStr().slice(0, 4);

    const monthKeys = yearMonthKeys(year);
    const monthRows = await db.all(
      `SELECT strftime('%Y-%m', finished_at) AS m, COUNT(*) AS c
       FROM books
       WHERE status = 'finished' AND finished_at LIKE ?
       GROUP BY m`,
      `${year}-%`
    );
    const monthMap = new Map(monthRows.map((r) => [r.m, r.c]));

    const pagesRow = await db.get(
      `SELECT COALESCE(SUM(total_pages), 0) AS s
       FROM books WHERE status = 'finished' AND finished_at LIKE ?`,
      `${year}%`
    );

    const longest = await db.get(
      `SELECT title, author, total_pages FROM books
       WHERE status = 'finished' AND finished_at LIKE ?
       ORDER BY total_pages DESC LIMIT 1`,
      `${year}%`
    );

    res.json({
      year: Number(year),
      goal: await getGoal(),
      finished: monthRows.reduce((acc, r) => acc + r.c, 0),
      pagesRead: pagesRow.s,
      longest: longest ?? null,
      monthly: monthKeys.map((m) => ({ month: m, count: monthMap.get(m) ?? 0 })),
    });
  })
);

// PUT /api/stats/year/goal  { goal }
router.put(
  '/year/goal',
  ah(async (req, res) => {
    const goal = Number(req.body?.goal);
    if (!Number.isInteger(goal) || goal < 1 || goal > 1000) {
      return res.status(400).json({ error: 'A meta precisa ser um número inteiro entre 1 e 1000.' });
    }
    await db.run(
      `INSERT INTO settings (key, value) VALUES ('annual_goal', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      String(goal)
    );
    res.json({ goal });
  })
);

// GET /api/stats
router.get(
  '/',
  ah(async (_req, res) => {
    const totals = { total: 0, reading: 0, want_to_read: 0, finished: 0 };
    for (const row of await db.all('SELECT status, COUNT(*) AS c FROM books GROUP BY status')) {
      totals[row.status] = row.c;
    }
    totals.total = totals.reading + totals.want_to_read + totals.finished;

    // Páginas lidas = soma das páginas dos livros concluídos + progresso dos em andamento.
    const pagesRead = (
      await db.get(
        `SELECT COALESCE(SUM(CASE WHEN status = 'finished' THEN total_pages ELSE current_page END), 0) AS s
         FROM books WHERE status IN ('finished', 'reading')`
      )
    ).s;

    const pagesThisWeek = (
      await db.get('SELECT COALESCE(SUM(pages), 0) AS s FROM sessions WHERE day >= ?', daysAgoStr(6))
    ).s;
    const pagesToday = (
      await db.get('SELECT COALESCE(SUM(pages), 0) AS s FROM sessions WHERE day = ?', todayStr())
    ).s;
    const pagesLast30 = (
      await db.get('SELECT COALESCE(SUM(pages), 0) AS s FROM sessions WHERE day >= ?', daysAgoStr(29))
    ).s;

    // Últimos 14 dias
    const byDay = new Map(
      (
        await db.all('SELECT day, SUM(pages) AS p FROM sessions WHERE day >= ? GROUP BY day', daysAgoStr(13))
      ).map((r) => [r.day, r.p])
    );
    const last14Days = [];
    for (let i = 13; i >= 0; i--) {
      const day = daysAgoStr(i);
      last14Days.push({ day, pages: byDay.get(day) ?? 0 });
    }

    // Sequência (streak): dias consecutivos com leitura registrada
    const activeDays = (
      await db.all('SELECT DISTINCT day FROM sessions WHERE pages > 0 ORDER BY day DESC')
    ).map((r) => r.day);
    const daySet = new Set(activeDays);
    let streak = 0;
    let cursor =
      activeDays[0] === todayStr()
        ? todayStr()
        : activeDays[0] === daysAgoStr(1)
          ? daysAgoStr(1)
          : null;
    while (cursor && daySet.has(cursor)) {
      streak++;
      cursor = shiftDayStr(cursor, 1);
    }

    // Concluídos por mês (últimos 6 meses)
    const monthKeys = lastMonthKeys(6);
    const monthRows = await db.all(
      `SELECT strftime('%Y-%m', finished_at) AS m, COUNT(*) AS c
       FROM books
       WHERE status = 'finished' AND finished_at IS NOT NULL AND finished_at >= ?
       GROUP BY m`,
      `${monthKeys[0]}-01 00:00:00`
    );
    const monthMap = new Map(monthRows.map((r) => [r.m, r.c]));
    const monthlyFinished = monthKeys.map((m) => ({ month: m, count: monthMap.get(m) ?? 0 }));

    const activeDays30 = (
      await db.get(
        'SELECT COUNT(DISTINCT day) AS c FROM sessions WHERE pages > 0 AND day >= ?',
        daysAgoStr(29)
      )
    ).c;

    const avgRow = await db.get(
      `SELECT COALESCE(AVG(total_pages), 0) AS a FROM books WHERE status = 'finished'`
    );

    const longest = await db.get(
      `SELECT title, author, total_pages FROM books ORDER BY total_pages DESC LIMIT 1`
    );

    const year = todayStr().slice(0, 4);
    const finishedThisYear = (
      await db.get(
        `SELECT COUNT(*) AS c FROM books WHERE status = 'finished' AND finished_at LIKE ?`,
        `${year}%`
      )
    ).c;

    res.json({
      totals,
      pages: {
        read: pagesRead,
        thisWeek: pagesThisWeek,
        today: pagesToday,
        last30: pagesLast30,
      },
      streak,
      last14Days,
      monthlyFinished,
      highlights: {
        avgPagesFinished: Math.round(avgRow.a),
        longest: longest ?? null,
        finishedThisYear,
        activeDays30,
      },
    });
  })
);

export default router;