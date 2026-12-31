import { Router } from 'express';
import os from 'node:os';
import dgram from 'node:dgram';

const router = Router();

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
  });
});

export default router;
