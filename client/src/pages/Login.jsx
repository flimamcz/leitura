import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAuth } from '../AuthContext.jsx';
import { IconBookOpen, IconUser, IconLock } from '../icons.jsx';

// Tela de entrada (só na versão hospedada — no exe o login nem existe).
export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Preencha usuário (ou e-mail) e senha.');
      return;
    }
    setBusy(true);
    try {
      await login(username.trim(), password);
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
        <h1 className="auth-title">Bem-vindo de volta</h1>
        <p className="auth-sub">Entre para acessar a sua estante.</p>

        <div className="field">
          <label htmlFor="login-user">Usuário ou e-mail</label>
          <div className="auth-input">
            <IconUser size={17} />
            <input
              id="login-user"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="seu.usuario"
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="login-pass">Senha</label>
          <div className="auth-input">
            <IconLock size={17} />
            <input
              id="login-pass"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>
        </div>

        {error && <p className="auth-error">{error}</p>}

        <button className="btn btn-primary auth-submit" type="submit" disabled={busy}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>

        <p className="auth-alt">
          Ainda não tem conta? <Link to="/cadastrar">Cadastre-se</Link>
        </p>
      </motion.form>
    </div>
  );
}