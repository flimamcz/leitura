import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken, UNAUTHORIZED_EVENT } from './api.js';

// Estado de login da versão hospedada. No exe/offline o servidor responde
// authEnabled: false — o app segue exatamente como era, sem telas de conta.
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // config: null = ainda descobrindo; { authEnabled } depois.
  const [config, setConfig] = useState(null);
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true); // validando token salvo

  // 1) Esta versão usa login? Se a API não responde (servidor acordando no
  //    Render, rede instável), tenta de tempos em tempos antes de desistir.
  useEffect(() => {
    let alive = true;
    let attempts = 0;
    const tryLoad = () => {
      api
        .authConfig()
        .then((c) => {
          if (alive) setConfig(c);
        })
        .catch(() => {
          if (!alive) return;
          attempts++;
          if (attempts < 20) setTimeout(tryLoad, 3000);
          else setConfig({ authEnabled: false }); // API realmente fora — segue sem login
        });
    };
    tryLoad();
    return () => {
      alive = false;
    };
  }, []);

  // 2) Tem token salvo? Confere com /api/auth/me (token velho/expirado cai).
  //    Enquanto a config nem carregou, NÃO resolve o checking — senão o
  //    portão vê "sem usuário" um instante e chuta pra tela de login antes
  //    do /me responder (pisca + URL errada no refresh).
  useEffect(() => {
    if (config === null) return;
    if (!config.authEnabled || !getToken()) {
      setChecking(false);
      return;
    }
    let alive = true;
    api
      .me()
      .then((r) => {
        if (alive) setUser(r.user);
      })
      .catch(() => {
        if (alive) setToken('');
      })
      .finally(() => {
        if (alive) setChecking(false);
      });
    return () => {
      alive = false;
    };
  }, [config]);

  // 3) A API rejeitou a sessão no meio do uso → volta pro login.
  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const login = useCallback(async (username, password) => {
    const r = await api.login({ username, password });
    setToken(r.token);
    setUser(r.user);
    return r.user;
  }, []);

  const register = useCallback(async (body) => {
    const r = await api.register(body);
    setToken(r.token);
    setUser(r.user);
    return r.user;
  }, []);

  const logout = useCallback(() => {
    setToken('');
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      authEnabled: Boolean(config?.authEnabled),
      configLoaded: config !== null,
      checking,
      user,
      login,
      register,
      logout,
    }),
    [config, checking, user, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>.');
  return ctx;
}