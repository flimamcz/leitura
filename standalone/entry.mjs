// Estante standalone (Estante.exe) — API + interface num só processo.
//
// O bundle (gerado por scripts/build-exe.mjs) embute o frontend compilado
// (client/dist) e serve tudo em uma única porta, abrindo o navegador ao subir.
//
// Single instance: se já existe um Estante no ar, uma nova execução só abre
// o navegador na porta existente e sai — clicar várias vezes nunca duplica o
// app. O navegador é aberto pelo próprio processo (nunca por script), porque
// a política de TI da empresa bloqueia o WSH abrindo URLs.
import './env.mjs'; // deve vir primeiro: define ESTANTE_DATA_DIR antes do app carregar
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os';

const runFile = promisify(execFile);
import { createApp } from '../server/src/app.js';
import { DATA_DIR } from '../server/src/paths.js';
import { serveEmbeddedAssets } from './generated/assets.mjs';

const app = createApp({
  beforeRoutes: [
    // assinatura desta compilação — permite reconhecer uma instância própria
    // em qualquer porta, sem confundir com outros servidores
    (_req, res, next) => {
      res.setHeader('x-estante', '1');
      next();
    },
  ],
  beforeNotFound: [serveEmbeddedAssets],
});

const basePort = Number(process.env.PORT) || 4321;

function openBrowser(url) {
  if (process.env.ESTANTE_NO_BROWSER) return;
  try {
    if (process.platform === 'win32') {
      spawn('cmd.exe', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    // sem navegador automático — a URL impressa no console resolve
  }
}

// ------------------------------------------------------------- firewall
// Ao subir, o app confere a regra do firewall e, se faltar, tenta criá-la
// direto (só funciona se estiver elevado). Sem permissão, fica quieto: para
// quem não é de TI, janela de permissão sem contexto só assusta — o botão de
// um toque na página "Acesso móvel" é o caminho do usuário. ESTANTE_NO_FIREWALL
// desliga tudo (usado pelos testes).
const FW_RULE = 'Estante (diario de leitura)';

async function ensureFirewallRule() {
  if (process.env.ESTANTE_NO_FIREWALL || process.platform !== 'win32') return;
  const opts = { windowsHide: true, encoding: 'utf8' };
  try {
    const { stdout } = await runFile(
      'netsh.exe',
      ['advfirewall', 'firewall', 'show', 'rule', `name=${FW_RULE}`],
      opts
    );
    if ((stdout || '').includes(FW_RULE)) return;
  } catch {
    return; // não dá pra conferir — não mexe em nada
  }
  try {
    await runFile(
      'netsh.exe',
      [
        'advfirewall', 'firewall', 'add', 'rule',
        `name=${FW_RULE}`, 'dir=in', 'action=allow',
        `program=${process.execPath}`, 'enable=yes', 'profile=any',
      ],
      opts
    );
  } catch {
    /* sem admin — a página Acesso móvel mostra o botão de autorização */
  }
}

// Procura um Estante já rodando em basePort..basePort+20. O cabeçalho
// x-estante só existe nas respostas deste programa, então um outro servidor
// na mesma faixa de portas nunca engana a detecção.
async function findInstance(from) {
  for (let p = from; p < from + 21; p++) {
    try {
      const res = await fetch(`http://127.0.0.1:${p}/api/health`, {
        signal: AbortSignal.timeout(400),
      });
      if (res.headers.get('x-estante') === '1') return p;
    } catch {
      // porta fechada ou sem resposta — segue a busca
    }
  }
  return null;
}

function listen(port, attempt = 0) {
  const server = app.listen(port); // sem host: escuta em todas as interfaces (rede local)

  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && attempt < 20) {
      // corrida entre duas inicializações simultâneas: se quem ocupou a
      // porta é um Estante, é a outra instância — abre o navegador dela
      // e sai; se é outro programa, desvia para a próxima porta
      findInstance(port).then((existing) => {
        if (existing !== null) {
          openBrowser(`http://localhost:${existing}`);
          process.exit(0);
        } else {
          listen(port + 1, attempt + 1);
        }
      });
    } else {
      console.error(`Não foi possível iniciar na porta ${port}: ${err.message}`);
      process.exit(1);
    }
  });

  server.once('listening', () => {
    const url = `http://localhost:${port}`;
    console.log('');
    console.log('  📚 Estante — diário de leitura');
    console.log('');
    console.log(`     Abrindo ${url} no navegador…`);
    console.log(`     Dados em: ${DATA_DIR}`);
    // endereços da rede local (celular/outro PC na mesma rede)
    for (const infos of Object.values(os.networkInterfaces())) {
      for (const info of infos ?? []) {
        if (info.family === 'IPv4' && !info.internal) {
          console.log(`     Na rede: http://${info.address}:${port}`);
        }
      }
    }
    console.log('');
    console.log('     O app continua no ar em segundo plano.');
    console.log('     Para encerrá-lo: "Estante - parar.vbs" ou feche esta janela.');
    console.log('');
    ensureFirewallRule(); // não bloqueia: roda em paralelo com o uso do app
    openBrowser(url);
  });
}

async function boot() {
  const existing = await findInstance(basePort);
  if (existing !== null) {
    // app já no ar: leva direto pro navegador e encerra (sem duplicar nada)
    openBrowser(`http://localhost:${existing}`);
    return;
  }
  listen(basePort);
}

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => process.exit(0));
}

boot();