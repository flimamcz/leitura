// Executado antes de qualquer módulo do app (importado em primeiro lugar no
// entry): define onde o Estante.exe guarda os dados.
//
// Ordem de preferência:
// 1. ESTANTE_DATA_DIR já definido (portátil entre pastas / testes);
// 2. pasta "estante-data" ao lado do executável (portátil: exe + dados juntos);
// 3. %APPDATA%\Estante (quando a pasta do exe não é gravável, ex.: Program Files).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

if (!process.env.ESTANTE_DATA_DIR) {
  const exeDir = path.dirname(process.execPath);
  let dir;
  try {
    fs.mkdirSync(path.join(exeDir, 'estante-data'), { recursive: true });
    fs.accessSync(exeDir, fs.constants.W_OK);
    dir = path.join(exeDir, 'estante-data');
  } catch {
    dir = path.join(process.env.APPDATA || os.homedir(), 'Estante');
    fs.mkdirSync(dir, { recursive: true });
  }
  process.env.ESTANTE_DATA_DIR = dir;
}