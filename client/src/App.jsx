import { useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import Layout from './components/Layout.jsx';
import { ToastProvider } from './components/Toast.jsx';
import { ProfileProvider } from './ProfileContext.jsx';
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
          <Route path="*" element={<Home />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <ProfileProvider>
        <ScrollToTop />
        <Layout>
          <AnimatedRoutes />
        </Layout>
      </ProfileProvider>
    </ToastProvider>
  );
}