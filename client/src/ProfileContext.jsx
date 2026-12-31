import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

// Perfil + configurações do app (nome, foto, nome do app, citação do dia).
// Carregado uma vez no bootstrap e compartilhado via contexto, pra que a
// navegação (Layout) e a Home leiam sem cada página buscar de novo.
export const DEFAULT_PROFILE = {
  name: '',
  avatar: '',
  appName: 'Estante',
  showQuote: true,
  quoteCategory: 'all',
  palette: 'rose',
};

const ProfileContext = createContext(null);

export function ProfileProvider({ children }) {
  const [profile, setProfile] = useState(DEFAULT_PROFILE);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .getProfile()
      .then((p) => {
        if (alive) setProfile({ ...DEFAULT_PROFILE, ...p });
      })
      .catch(() => {
        /* API indisponível — segue com os padrões */
      })
      .finally(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  // O título da aba acompanha o nome do app escolhido.
  useEffect(() => {
    document.title = `${profile.appName} · diário de leitura`;
  }, [profile.appName]);

  const updateProfile = useCallback(async (patch) => {
    const updated = await api.updateProfile(patch);
    setProfile({ ...DEFAULT_PROFILE, ...updated });
    return updated;
  }, []);

  return (
    <ProfileContext.Provider value={{ profile, loaded, updateProfile }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile precisa estar dentro de <ProfileProvider>.');
  return ctx;
}
