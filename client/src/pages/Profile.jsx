import { useEffect, useRef, useState } from 'react';
import { useToast } from '../components/Toast.jsx';
import { useProfile } from '../ProfileContext.jsx';
import { compressImage } from '../image.js';
import { QUOTE_CATEGORIES } from '../quotes.js';
import { IconUser, IconCamera, IconSettings, IconBookOpen, IconTrash } from '../icons.jsx';

// Paletas de cores — precisa casar com PALETTES em server/src/routes/profile.js
// e com os blocos [data-palette] em styles.css. Os dots mostram a essência
// de cada paleta: primária, secundária e acento (no tema claro).
const PALETTES = [
  {
    id: 'rose',
    label: 'Rosê',
    desc: 'Feminina — rosa pastel, lavanda e dourado',
    dots: ['#a4677a', '#8577a3', '#a5763b'],
  },
  {
    id: 'neutra',
    label: 'Neutra',
    desc: 'Masculina — azul-aço, grafite e bronze',
    dots: ['#54718c', '#6e7f91', '#8f6b42'],
  },
  {
    id: 'salvia',
    label: 'Sálvia',
    desc: 'Equilibrada — verde-sálvia, oliva e terracota',
    dots: ['#64856c', '#7e8a68', '#ab7449'],
  },
];

export default function Profile() {
  const toast = useToast();
  const { profile, loaded, updateProfile } = useProfile();
  const fileRef = useRef(null);

  // Edição local (staged) — só vai pro banco no "Salvar".
  const [name, setName] = useState('');
  const [appName, setAppName] = useState('');
  const [avatar, setAvatar] = useState('');
  const [showQuote, setShowQuote] = useState(true);
  const [quoteCategory, setQuoteCategory] = useState('all');
  const [palette, setPalette] = useState('rose');
  const [saving, setSaving] = useState(false);

  // Sincroniza o formulário quando o perfil carrega (ou após salvar).
  useEffect(() => {
    if (!loaded) return;
    setName(profile.name);
    setAppName(profile.appName);
    setAvatar(profile.avatar);
    setShowQuote(profile.showQuote);
    setQuoteCategory(profile.quoteCategory);
    setPalette(profile.palette);
  }, [loaded, profile]);

  async function pickAvatar(e) {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite escolher o mesmo arquivo de novo
    if (!file) return;
    try {
      const dataUrl = await compressImage(file, 256, 0.82);
      setAvatar(dataUrl);
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({ name, appName, avatar, showQuote, quoteCategory, palette });
      toast('Perfil atualizado!', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">Configurações</p>
          <h1>Perfil</h1>
          <p className="muted head-sub">Deixe o app com a sua cara.</p>
        </div>
      </header>

      <form className="profile-form" onSubmit={save}>
        <section className="card profile-card">
          <h2 className="profile-card-title">
            <IconUser size={18} /> Seu perfil
          </h2>

          <div className="profile-avatar-row">
            <div className="avatar-preview">
              {avatar ? (
                <img src={avatar} alt="Sua foto de perfil" />
              ) : (
                <span className="avatar-placeholder">
                  <IconUser size={30} />
                </span>
              )}
            </div>
            <div className="avatar-actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => fileRef.current?.click()}
              >
                <IconCamera size={15} /> {avatar ? 'Trocar foto' : 'Enviar foto'}
              </button>
              {avatar ? (
                <button
                  type="button"
                  className="btn btn-danger-ghost btn-sm"
                  onClick={() => setAvatar('')}
                >
                  <IconTrash size={15} /> Remover
                </button>
              ) : null}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={pickAvatar}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="profile-name">Seu nome</label>
            <input
              id="profile-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Como quer ser chamada?"
              maxLength={60}
            />
            <p className="muted profile-hint">Aparece na saudação da tela inicial.</p>
          </div>
        </section>

        <section className="card profile-card">
          <h2 className="profile-card-title">
            <IconSettings size={18} /> Nome do app
          </h2>
          <div className="field">
            <label htmlFor="app-name">Nome do seu Estante</label>
            <input
              id="app-name"
              type="text"
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              placeholder="Estante"
              maxLength={40}
            />
            <p className="muted profile-hint">
              Aparece no topo da navegação e no título da aba.
            </p>
          </div>
        </section>

        <section className="card profile-card">
          <h2 className="profile-card-title">
            <IconSettings size={18} /> Paleta de cores
          </h2>
          <div className="palette-options" role="radiogroup" aria-label="Paleta de cores">
            {PALETTES.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={palette === p.id}
                className={`palette-card${palette === p.id ? ' active' : ''}`}
                onClick={() => setPalette(p.id)}
              >
                <span className="palette-dots" aria-hidden="true">
                  {p.dots.map((c) => (
                    <span key={c} className="palette-dot" style={{ background: c }} />
                  ))}
                </span>
                <strong>{p.label}</strong>
                <span className="muted palette-desc">{p.desc}</span>
              </button>
            ))}
          </div>
          <p className="muted profile-hint">
            muda as cores do app inteiro — funciona no claro e no escuro.
          </p>
        </section>

        <section className="card profile-card">
          <h2 className="profile-card-title">
            <IconBookOpen size={18} /> Citação do dia
          </h2>

          <div className="profile-toggle-row">
            <div>
              <strong>Mostrar citação no Início</strong>
              <p className="muted profile-hint">Uma frase por dia na tela inicial.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showQuote}
              aria-label="Mostrar citação do dia"
              className={`switch${showQuote ? ' on' : ''}`}
              onClick={() => setShowQuote((v) => !v)}
            >
              <span className="switch-thumb" />
            </button>
          </div>

          <div className="field">
            <span className="field-label">Estilo das frases</span>
            <div className="quote-cats">
              {QUOTE_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`cat-pill${quoteCategory === c.id ? ' active' : ''}`}
                  onClick={() => setQuoteCategory(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <p className="muted profile-hint">
              Escolha o tom das citações: motivacionais, emotivas, sobre leitura…
            </p>
          </div>
        </section>

        <div className="profile-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Salvando…' : 'Salvar alterações'}
          </button>
        </div>
      </form>
    </>
  );
}
