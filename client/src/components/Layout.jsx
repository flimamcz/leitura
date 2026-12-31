import { useEffect, useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import {
  IconHome,
  IconLayers,
  IconChart,
  IconBookOpen,
  IconSun,
  IconMoon,
  IconTarget,
  IconRead,
  IconFolder,
  IconList,
  IconLibrary,
  IconMore,
  IconChevronRight,
  IconUser,
  IconMobile,
  IconCrown,
  IconLogout,
} from '../icons.jsx';
import Sheet from './Sheet.jsx';
import Ambient from './Ambient.jsx';
import { useProfile } from '../ProfileContext.jsx';
import { useAuth } from '../AuthContext.jsx';

// Navegação completa (sidebar no desktop)
const NAV = [
  { to: '/', label: 'Início', Icon: IconHome, end: true },
  { to: '/meu-ano', label: 'Meu ano', Icon: IconTarget },
  { to: '/lendo', label: 'Lendo agora', Icon: IconRead },
  { to: '/estante', label: 'Minha estante', Icon: IconLayers },
  { to: '/colecoes', label: 'Coleções', Icon: IconFolder },
  { to: '/lista', label: 'Minha lista', Icon: IconList },
  { to: '/livros', label: 'Todos os livros', Icon: IconLibrary },
  { to: '/estatisticas', label: 'Estatísticas', Icon: IconChart },
  { to: '/acesso-movel', label: 'Acesso móvel', Icon: IconMobile },
  { to: '/perfil', label: 'Perfil', Icon: IconUser },
];

// Bottom nav no celular: 4 atalhos + "Mais"
const MOBILE_NAV = [
  { to: '/', label: 'Início', Icon: IconHome, end: true },
  { to: '/lendo', label: 'Lendo', Icon: IconRead },
  { to: '/estante', label: 'Estante', Icon: IconLayers },
  { to: '/lista', label: 'Lista', Icon: IconList },
];

const MORE_ITEMS = [
  { to: '/meu-ano', label: 'Meu ano', Icon: IconTarget },
  { to: '/colecoes', label: 'Coleções', Icon: IconFolder },
  { to: '/livros', label: 'Todos os livros', Icon: IconLibrary },
  { to: '/estatisticas', label: 'Estatísticas', Icon: IconChart },
  { to: '/acesso-movel', label: 'Acesso móvel', Icon: IconMobile },
  { to: '/perfil', label: 'Perfil', Icon: IconUser },
];

const MORE_PATHS = MORE_ITEMS.map((i) => i.to);

// Cor do "chrome" do navegador (meta theme-color) por paleta e tema.
const PAPER_COLORS = {
  rose: { light: '#F8F2EE', dark: '#1A1417' },
  neutra: { light: '#F3F4F3', dark: '#14171A' },
  salvia: { light: '#F4F4ED', dark: '#151814' },
};

function initialTheme() {
  try {
    const saved = localStorage.getItem('estante-theme');
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export default function Layout({ children }) {
  const [theme, setTheme] = useState(initialTheme);
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();
  const { profile } = useProfile();
  const { user, logout } = useAuth();
  // Administração só aparece na versão hospedada, e só para quem é admin.
  const isAdmin = user?.role === 'admin';
  const navItems = isAdmin
    ? [...NAV, { to: '/admin', label: 'Administração', Icon: IconCrown }]
    : NAV;
  const moreItems = isAdmin
    ? [...MORE_ITEMS, { to: '/admin', label: 'Administração', Icon: IconCrown }]
    : MORE_ITEMS;

  useEffect(() => {
    const palette = profile.palette || 'rose';
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.palette = palette;
    try {
      // tema E paleta persistem: o script inline do index.html lê as duas
      // chaves antes da primeira paint (zero flash de cor errada)
      localStorage.setItem('estante-theme', theme);
      localStorage.setItem('estante-palette', palette);
      const paper = PAPER_COLORS[palette] ?? PAPER_COLORS.rose;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', paper[theme]);
    } catch {
      /* storage indisponível — segue sem persistir */
    }
  }, [theme, profile.palette]);

  // fecha o menu "Mais" ao navegar
  useEffect(() => {
    setMoreOpen(false);
  }, [location.pathname]);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  const ThemeIcon = theme === 'dark' ? IconSun : IconMoon;
  const themeLabel = theme === 'dark' ? 'Modo claro' : 'Modo escuro';
  const isMoreActive = [...MORE_PATHS, ...(isAdmin ? ['/admin'] : [])].some((p) =>
    location.pathname.startsWith(p)
  );

  return (
    <div className="app">
      <Ambient />
      <aside className="sidebar">
        <Link to="/" className="logo">
          <span className="logo-mark">
            <IconBookOpen size={20} />
          </span>
          <span className="logo-text">
            {profile.appName}
            <small>seu diário de leitura</small>
          </span>
        </Link>

        <nav className="side-nav" aria-label="Navegação principal">
          {navItems.map(({ to, label, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `side-link${isActive ? ' active' : ''}`}
            >
              <Icon size={19} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="side-foot-wrap">
          {user && (
            <div className="side-user">
              <span className="side-user-name" title={user.email}>
                {user.username}
              </span>
              <button type="button" className="side-user-out" onClick={logout} title="Sair">
                <IconLogout size={16} />
                <span>Sair</span>
              </button>
            </div>
          )}
          <button type="button" className="side-link theme-side" onClick={toggleTheme}>
            <ThemeIcon size={19} />
            <span>{themeLabel}</span>
          </button>
          <p className="side-foot">Feito para quem lê aos poucos 📖</p>
        </div>
      </aside>

      <main className="main">{children}</main>

      <nav className="bottom-nav" aria-label="Navegação principal">
        {MOBILE_NAV.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
          >
            <span className="nav-item-icon">
              <Icon size={21} />
            </span>
            <span className="nav-item-label">{label}</span>
          </NavLink>
        ))}
        <button
          type="button"
          className={`nav-item nav-item-btn${isMoreActive ? ' active' : ''}`}
          onClick={() => setMoreOpen(true)}
          aria-label="Mais seções"
        >
          <span className="nav-item-icon">
            <IconMore size={21} />
          </span>
          <span className="nav-item-label">Mais</span>
        </button>
      </nav>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="Mais">
        <nav className="more-list" aria-label="Mais seções">
          {moreItems.map(({ to, label, Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `more-link${isActive ? ' active' : ''}`}>
              <span className="more-icon">
                <Icon size={19} />
              </span>
              <span className="more-label">{label}</span>
              <IconChevronRight size={16} className="muted" />
            </NavLink>
          ))}
          {user && (
            <button
              type="button"
              className="more-link more-logout"
              onClick={() => {
                setMoreOpen(false);
                logout();
              }}
            >
              <span className="more-icon">
                <IconLogout size={19} />
              </span>
              <span className="more-label">Sair ({user.username})</span>
            </button>
          )}
        </nav>
      </Sheet>

      <button
        type="button"
        className="theme-float"
        onClick={toggleTheme}
        aria-label={themeLabel}
        title={themeLabel}
      >
        <ThemeIcon size={19} />
      </button>
    </div>
  );
}