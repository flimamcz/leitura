// Ícones — react-icons (Feather, com 3 apoios do Tabler onde o Feather não tem).
// Mapeia os nomes usados no app para componentes do react-icons, mantendo a
// mesma interface (size, className…) de antes — nenhuma página precisa mudar.
import {
  FiHome,
  FiLayers,
  FiBarChart2,
  FiPlus,
  FiSearch,
  FiChevronLeft,
  FiChevronRight,
  FiX,
  FiCheck,
  FiEdit3,
  FiTrash2,
  FiStar,
  FiArrowUp,
  FiArrowDown,
  FiBookOpen,
  FiBook,
  FiSun,
  FiMoon,
  FiBookmark,
  FiTarget,
  FiFolder,
  FiMoreHorizontal,
  FiImage,
  FiUser,
  FiCamera,
  FiSettings,
  FiCopy,
  FiLogOut,
  FiLock,
  FiMail,
  FiUserPlus,
  FiKey,
} from 'react-icons/fi';
import { TbFlame, TbLibrary, TbListDetails, TbDeviceMobile, TbCrown } from 'react-icons/tb';

// Envolve um ícone do react-icons com tamanho padrão (20) e aria-hidden.
function icon(Comp) {
  const Wrapped = ({ size = 20, ...props }) => (
    <Comp size={size} aria-hidden="true" {...props} />
  );
  Wrapped.displayName = `Icon(${Comp.displayName || Comp.name || 'icon'})`;
  return Wrapped;
}

export const IconHome = icon(FiHome);
export const IconLayers = icon(FiLayers);
export const IconChart = icon(FiBarChart2);
export const IconPlus = icon(FiPlus);
export const IconSearch = icon(FiSearch);
export const IconChevronLeft = icon(FiChevronLeft);
export const IconChevronRight = icon(FiChevronRight);
export const IconX = icon(FiX);
export const IconCheck = icon(FiCheck);
export const IconPencil = icon(FiEdit3);
export const IconTrash = icon(FiTrash2);
export const IconArrowUp = icon(FiArrowUp);
export const IconArrowDown = icon(FiArrowDown);
export const IconBookOpen = icon(FiBookOpen);
export const IconRead = icon(FiBook);
export const IconSun = icon(FiSun);
export const IconMoon = icon(FiMoon);
export const IconBookmark = icon(FiBookmark);
export const IconTarget = icon(FiTarget);
export const IconFolder = icon(FiFolder);
export const IconMore = icon(FiMoreHorizontal);
export const IconFlame = icon(TbFlame);
export const IconLibrary = icon(TbLibrary);
export const IconList = icon(TbListDetails);
export const IconImage = icon(FiImage);
export const IconUser = icon(FiUser);
export const IconCamera = icon(FiCamera);
export const IconSettings = icon(FiSettings);
export const IconCopy = icon(FiCopy);
export const IconMobile = icon(TbDeviceMobile);
export const IconCrown = icon(TbCrown);
export const IconLogout = icon(FiLogOut);
export const IconLock = icon(FiLock);
export const IconMail = icon(FiMail);
export const IconUserPlus = icon(FiUserPlus);
export const IconKey = icon(FiKey);

// Estrela de favorito: contorno ou preenchida.
export function IconStar({ filled = false, size = 20, ...props }) {
  return (
    <FiStar
      size={size}
      aria-hidden="true"
      fill={filled ? 'currentColor' : 'none'}
      {...props}
    />
  );
}