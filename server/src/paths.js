import fs from 'node:fs';
import path from 'node:path';

// Onde o app guarda o banco de dados e as capas:
// 1. ESTANTE_DATA_DIR — usado pelo Estante.exe (standalone) e pelos testes;
// 2. <cwd>/data — dev rodando dentro de server/;
// 3. <cwd>/server/data — dev rodando a partir da raiz do projeto.
function resolveDataDir() {
  if (process.env.ESTANTE_DATA_DIR) return path.resolve(process.env.ESTANTE_DATA_DIR);

  const cwd = process.cwd();
  const fromCwd = path.resolve(cwd, 'data');
  if (fs.existsSync(fromCwd)) return fromCwd;

  // A partir da raiz (npm --prefix server run dev): usa server/data.
  if (fs.existsSync(path.resolve(cwd, 'server', 'package.json'))) {
    return path.resolve(cwd, 'server', 'data');
  }

  return fromCwd;
}

export const DATA_DIR = resolveDataDir();
export const COVERS_DIR = path.join(DATA_DIR, 'covers');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(COVERS_DIR, { recursive: true });