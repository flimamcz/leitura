import { Router } from 'express';
import os from 'node:os';
import dgram from 'node:dgram';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';

const runFile = promisify(execFile);
const router = Router();

// Regra de firewall que libera o app na rede local (criada pelo instalador
// com permissão de admin; o app não repete pedidos sozinha).
const FW_RULE = 'Estante (diario de leitura)';

// A regra existe? Ler não exige admin. Em dúvida (dev, netsh restrito),
// responde true pra não assustar com card de firewall à toa.
async function firewallRuleExists() {
  if (process.platform !== 'win32') return true;
  try {
    const { stdout } = await runFile(
      'netsh.exe',
      ['advfirewall', 'firewall', 'show', 'rule', `name=${FW_RULE}`],
      { windowsHide: true, encoding: 'utf8' }
    );
    return (stdout || '').includes(FW_RULE);
  } catch {
    return true;
  }
}

// Descobre o IP principal: o adaptador que o sistema usaria para sair pela
// rede (rota default). O "connect" de um socket UDP não envia pacote nenhum
// — só faz o sistema resolver a rota e reportar o IP local de saída.
// Funciona até offline (a rota existe mesmo sem internet).
function primaryIp() {
  const candidates = ['8.8.8.8', '1.1.1.1'];
  return new Promise((resolve) => {
    let i = 0;
    const tryNext = () => {
      if (i >= candidates.length) return resolve(null);
      const sock = dgram.createSocket('udp4');
      const target = candidates[i++];
      sock.once('error', () => {
        try {
          sock.close();
        } catch {
          /* já fechado */
        }
        tryNext();
      });
      sock.connect(53, target, () => {
        const { address } = sock.address();
        try {
          sock.close();
        } catch {
          /* idem */
        }
        resolve(address);
      });
    };
    tryNext();
  });
}

// GET /api/network — endereços para abrir o app em outros aparelhos
// (celular/tablet na mesma rede). O porte vem da requisição: reflete a
// porta real do servidor, inclusive quando o exe desviou de porta.
router.get('/', async (_req, res) => {
  const port = _req.socket.localPort;
  const primary = await primaryIp();

  const ips = [];
  for (const infos of Object.values(os.networkInterfaces())) {
    for (const info of infos ?? []) {
      if (info.family === 'IPv4' && !info.internal && !ips.includes(info.address)) {
        ips.push(info.address);
      }
    }
  }

  // principal primeiro; os demais como alternativas (ex.: adaptadores virtuais)
  const ordered = [...new Set([primary, ...ips].filter(Boolean))];
  res.json({
    port,
    primary: primary ? `http://${primary}:${port}` : null,
    urls: ordered.map((ip) => `http://${ip}:${port}`),
    firewallOk: await firewallRuleExists(),
  });
});

// POST /api/network/allow — botão de UM toque na página "Acesso móvel":
// pede a elevação ao Windows (UAC) e cria a regra. Só roda quando a pessoa
// toca no botão; o app nunca dispara isso sozinha (leigos não devem ver
// janelas de permissão sem contexto).
router.post('/allow', (_req, res) => {
  if (process.env.ESTANTE_NO_FIREWALL || process.platform !== 'win32') {
    return res.json({ ok: true, skipped: true });
  }
  const inner = Buffer.from(
    `netsh advfirewall firewall add rule name="${FW_RULE}" dir=in action=allow program="${process.execPath}" enable=yes profile=any`,
    'utf16le'
  ).toString('base64');
  spawn(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `Start-Process powershell -Verb RunAs -WindowStyle Hidden -ArgumentList '-NoProfile','-EncodedCommand','${inner}'`,
    ],
    { detached: true, stdio: 'ignore' }
  ).unref();
  res.json({ ok: true });
});

export default router;
