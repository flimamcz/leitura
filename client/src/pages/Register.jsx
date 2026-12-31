import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAuth } from '../AuthContext.jsx';
import { IconBookOpen, IconUser, IconMail, IconLock } from '../icons.jsx';

// Mesmas regras do servidor (routes/auth.js) — erro cedo, sem viagem.
const USERNAME_RE = /^[A-Za-z0-9_.]{5,30}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function validate() {
    if (!USERNAME_RE.test(username.trim()))
      return 'O usuário precisa ter de 5 a 30 caracteres (letras, números, ponto ou _).';
    if (!EMAIL_RE.test(email.trim())) return 'Informe um e-mail válido.';
    if (password.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password))
      return 'A senha precisa conter letras e números.';
    if (password !== confirm) return 'As senhas não coincidem.';
    return '';
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    try {
      await register({ username: username.trim(), email: email.trim(), password });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <motion.form
        className="auth-card"
        onSubmit={handleSubmit}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
      >
        <span className="logo-mark auth-mark">
          <IconBookOpen size={22} />
        </span>
        <h1 className="auth-title">Criar conta</h1>
        <p className="auth-sub">Sua estante, só sua — livros, notas e estatísticas.</p>

        <div className="field">
          <label htmlFor="reg-user">Usuário</label>
          <div className="auth-input">
            <IconUser size={17} />
            <input
              id="reg-user"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="mínimo 5 caracteres"
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="reg-email">E-mail</label>
          <div className="auth-input">
            <IconMail size={17} />
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@exemplo.com"
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="reg-pass">Senha</label>
          <div className="auth-input">
            <IconLock size={17} />
            <input
              id="reg-pass"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="mínimo 8 caracteres"
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="reg-confirm">Confirmar senha</label>
          <div className="auth-input">
            <IconLock size={17} />
            <input
              id="reg-confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="repita a senha"
            />
          </div>
        </div>

        {error && <p className="auth-error">{error}</p>}

        <button className="btn btn-primary auth-submit" type="submit" disabled={busy}>
          {busy ? 'Criando conta…' : 'Criar conta'}
        </button>

        <p className="auth-alt">
          Já tem conta? <Link to="/entrar">Entrar</Link>
        </p>
      </motion.form>
    </div>
  );
}