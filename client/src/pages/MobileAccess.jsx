import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { api } from '../api.js';
import { useToast } from '../components/Toast.jsx';
import { IconMobile, IconCopy, IconCheck } from '../icons.jsx';

// Página "Acesso móvel": mostra o endereço certo para abrir a estante em
// celular/tablet na mesma rede (o servidor calcula via /api/network).
export default function MobileAccess() {
  const toast = useToast();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState('');
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .getNetwork()
      .then((data) => {
        if (alive) setInfo(data);
      })
      .catch((err) => {
        if (alive) setError(err.message);
      });
    return () => {
      alive = false;
    };
  }, []);

  // firewall pendente: um toque pede a autorização ao Windows e o app
  // confere de novo alguns segundos depois
  async function authorize() {
    setAsking(true);
    try {
      await api.allowFirewall();
      setTimeout(() => {
        api
          .getNetwork()
          .then(setInfo)
          .catch(() => {});
        setAsking(false);
      }, 5000);
    } catch {
      toast('Não deu para pedir a autorização — tente de novo.', 'error');
      setAsking(false);
    }
  }

  // Hospedado (front em outro domínio que a API): o endereço compartilhado é
  // a própria origem da página — funciona de qualquer lugar, não só na rede.
  const hosted = Boolean(import.meta.env.VITE_API_BASE);
  const address = hosted
    ? window.location.origin
    : info
      ? info.primary ?? info.urls[0] ?? null
      : null;

  // QR do endereço (SVG inline): scanner lê de qualquer distância, nos dois temas
  useEffect(() => {
    if (!address) return;
    let alive = true;
    QRCode.toString(address, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#241b20', light: '#ffffff' },
    })
      .then((svg) => {
        if (alive) setQr(svg);
      })
      .catch(() => {
        /* sem QR — o endereço continua copiável/digitável */
      });
    return () => {
      alive = false;
    };
  }, [address]);

  async function copyAddress() {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast('Não deu para copiar — copie o endereço manualmente.', 'error');
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Acesso móvel</h1>
          <p className="muted head-sub">Abra sua estante no celular ou tablet</p>
        </div>
      </header>

      {error ? (
        <div className="card empty">
          <h2>Não deu para descobrir o endereço</h2>
          <p className="muted">{error}</p>
        </div>
      ) : !info ? (
        <div className="loading">Descobrendo o endereço…</div>
      ) : (
        <>
          <div className="card addr-card">
            <span className="addr-label">
              <IconMobile size={15} />{' '}
              {hosted ? 'Endereço do app (de qualquer lugar)' : 'Endereço neste computador'}
            </span>
            {address ? (
              <>
                <div className="addr-row">
                  <a className="addr-url" href={address}>
                    {address}
                  </a>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={copyAddress}
                  >
                    {copied ? <IconCheck size={15} /> : <IconCopy size={15} />}
                    {copied ? 'Copiado!' : 'Copiar'}
                  </button>
                </div>
                {info.urls.length > 1 ? (
                  <p className="muted addr-alt">
                    Outras alternativas:{' '}
                    {info.urls.slice(1).map((u, i) => (
                      <span key={u}>
                        {i > 0 ? ' · ' : ''}
                        <a href={u}>{u}</a>
                      </span>
                    ))}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="muted">
                Não encontramos um endereço de rede neste computador — confira a conexão
                (Wi-Fi/cabo) e recarregue a página.
              </p>
            )}
          </div>

          {address && qr ? (
            <div className="card qr-card">
              <div
                className="qr-box"
                role="img"
                aria-label={`QR code com o endereço ${address}`}
                dangerouslySetInnerHTML={{ __html: qr }}
              />
              <div className="qr-side">
                <h2>Escaneie para abrir</h2>
                <p className="muted">
                  Aponte a câmera do celular ou tablet para o código — ele abre este
                  endereço direto no navegador, sem digitar nada.
                </p>
              </div>
            </div>
          ) : null}

          {info.firewallOk === false ? (
            <div className="card fw-card">
              <div className="fw-side">
                <h2>Falta um toque seu</h2>
                <p className="muted">
                  O Windows ainda não deixou o celular entrar neste PC. Toque no botão
                  e, na janela que aparecer, clique em <strong>Sim</strong> — é só
                  dessa única vez.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={authorize}
                  disabled={asking}
                >
                  {asking ? 'Aguardando o Windows…' : 'Autorizar acesso do celular'}
                </button>
              </div>
            </div>
          ) : null}

          <div className="card addr-steps-card">
            <h2>Como abrir no celular ou tablet</h2>
            <ol className="addr-steps">
              {hosted ? (
                <>
                  <li>
                    <strong>Escaneie o QR code</strong> acima — ou toque em{' '}
                    <strong>Copiar</strong> e cole o endereço na barra do navegador.
                  </li>
                  <li>
                    Funciona de <strong>qualquer lugar</strong>: a estante está na nuvem,
                    não precisa estar na mesma rede.
                  </li>
                </>
              ) : (
                <>
                  <li>
                    Conecte o celular ou tablet na <strong>mesma rede</strong> (Wi-Fi) deste
                    computador.
                  </li>
                  <li>
                    <strong>Escaneie o QR code</strong> acima — ou toque em{' '}
                    <strong>Copiar</strong> e cole o endereço na barra do navegador.
                  </li>
                  <li>
                    Rede de empresa pode isolar os aparelhos entre si — se não abrir, teste
                    com outro aparelho.
                  </li>
                </>
              )}
            </ol>
          </div>

          <p className="muted addr-note">
            {hosted
              ? 'A estante está na nuvem: celular, tablet e computador acessam os mesmos dados de qualquer lugar.'
              : 'O Estante precisa estar aberto neste computador (ele roda em segundo plano). Celular e computador acessam os mesmos dados — tudo sincronizado.'}
          </p>
        </>
      )}
    </>
  );
}
