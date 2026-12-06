import { create } from 'zustand';

export type ThemeId = 'indigo' | 'navy' | 'graphite' | 'teal';

export interface ThemeOption {
  id: ThemeId;
  label: string;
  swatch: string;
  topbarHex: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  { id: 'indigo', label: 'Índigo & Ardósia', swatch: '#4F46E5', topbarHex: '#FFFFFF' },
  { id: 'navy', label: 'Azul Marinho', swatch: '#1E3A5F', topbarHex: '#1E3A5F' },
  { id: 'graphite', label: 'Grafite', swatch: '#18181B', topbarHex: '#FFFFFF' },
  { id: 'teal', label: 'Verde-Petróleo', swatch: '#0F766E', topbarHex: '#FFFFFF' },
];

const STORAGE_KEY = 'ti-conect:theme';

function applyThemeToDom(theme: ThemeId) {
  document.documentElement.setAttribute('data-theme', theme);
  const opt = THEME_OPTIONS.find((t) => t.id === theme);
  const meta = document.getElementById('meta-theme-color');
  if (meta && opt) {
    meta.setAttribute('content', opt.topbarHex);
  }
}

function loadInitialTheme(): ThemeId {
  const saved = localStorage.getItem(STORAGE_KEY) as ThemeId | null;
  const valid: ThemeId = saved && THEME_OPTIONS.some((t) => t.id === saved) ? saved : 'indigo';
  applyThemeToDom(valid);
  return valid;
}

interface ThemeState {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  theme: loadInitialTheme(),
  setTheme: (theme) => {
    localStorage.setItem(STORAGE_KEY, theme);
    applyThemeToDom(theme);
    set({ theme });
  },
}));
