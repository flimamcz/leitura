import { useEffect, useState } from 'react';
import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import Layout from './components/Layout.jsx';
import { ToastProvider } from './components/Toast.jsx';
import { ProfileProvider } from './ProfileContext.jsx';
import { AuthProvider, useAuth } from './AuthContext.jsx';
import { IconBookOpen } from './icons.jsx';
import Home from './pages/Home.jsx';
import Shelf from './pages/Shelf.jsx';
import ReadingNow from './pages/ReadingNow.jsx';
import MyYear from './pages/MyYear.jsx';
import Collections from './pages/Collections.jsx';
import CollectionDetail from './pages/CollectionDetail.jsx';
import MyList from './pages/MyList.jsx';
import AllBooks from './pages/AllBooks.jsx';
import BookDetail from './pages/BookDetail.jsx';
import Stats from './pages/Stats.jsx';
import MobileAccess from './pages/MobileAccess.jsx';
import Profile from './pages/Profile.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Admin from './pages/Admin.jsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

// Transição leve entre páginas: fade + pequeno deslocamento vertical.
function AnimatedRoutes() {
  const location = useLocation();
  const reduce = useReducedMotion();
  const { user } = useAuth();

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={location.pathname}
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
      >
        <Routes location={location}>
          <Route path="/" element={<Home />} />
          <Route path="/meu-ano" element={<MyYear />} />
          <Route path="/lendo" element={<ReadingNow />} />
          <Route path="/estante" element={<Shelf />} />
          <Route path="/colecoes" element={<Collections />} />
          <Route path="/colecoes/:id" element={<CollectionDetail />} />
          <Route path="/lista" element={<MyList />} />
          <Route path="/livros" element={<AllBooks />} />
          <Route path="/livro/:id" element={<BookDetail />} />
          <Route path="/estatisticas" element={<Stats />} />
          <Route path="/acesso-movel" element={<MobileAccess />} />
          <Route path="/perfil" element={<Profile />} />
          <Route
            path="/admin"
            element={user?.role === 'admin' ? <Admin /> : <Navigate to="/" replace />}
          />
          <Route path="*" element={<Home />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

// Splash de boot: descobrindo se a versão usa login e conferindo o token
// salvo. Na versão hospedada o servidor gratuito pode demorar a acordar.
function Splash() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="auth-splash">
      <span className="logo-mark auth-mark">
        <IconBookOpen size={24} />
      </span>
      <p className="auth-splash-title">Estante</p>
      {slow && (
        <p className="auth-splash-hint">
          Acordando o servidor — a versão hospedada pode levar até 1 minuto na primeira acesso do
          dia. ☕
        </p>
      )}
    </div>
  );
}

// Portão: modo offline (exe) segue direto pro app; modo hospedado exige
// sessão — sem login, só as telas de entrar/cadastrar existem.
function AppShell() {
  const { authEnabled, configLoaded, checking, user } = useAuth();

  if (!configLoaded || (authEnabled && checking)) return <Splash />;

  if (authEnabled && !user) {
    return (
      <Routes>
        <Route path="/entrar" element={<Login />} />
        <Route path="/cadastrar" element={<Register />} />
        <Route path="*" element={<Navigate to="/entrar" replace />} />
      </Routes>
    );
  }

  return (
    <Layout>
      <AnimatedRoutes />
    </Layout>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <ProfileProvider>
          <ScrollToTop />
          <AppShell />
        </ProfileProvider>
      </AuthProvider>
    </ToastProvider>
  );
}