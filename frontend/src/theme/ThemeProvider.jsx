import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'quantpulse_theme';
const DEFAULT_THEME = 'light';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

const ThemeContext = createContext({
  theme: DEFAULT_THEME,
  resolvedTheme: DEFAULT_THEME,
  setTheme: () => {},
});

function readStoredTheme() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (value === 'light' || value === 'dark' || value === 'system') return value;
  } catch {
    /* storage unavailable */
  }
  return DEFAULT_THEME;
}

function resolve(theme) {
  if (theme === 'system') return media().matches ? 'dark' : 'light';
  return theme;
}

function apply(resolved) {
  const root = document.documentElement;
  if (root.dataset.theme === resolved) return;
  // Disable transitions for one frame so the whole page flips at once.
  root.setAttribute('data-theme-switching', '');
  root.dataset.theme = resolved;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => root.removeAttribute('data-theme-switching'));
  });
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(readStoredTheme);
  const [resolvedTheme, setResolvedTheme] = useState(() => resolve(readStoredTheme()));

  useEffect(() => {
    const next = resolve(theme);
    setResolvedTheme(next);
    apply(next);

    if (theme !== 'system') return undefined;
    const mq = media();
    const onChange = () => {
      const r = mq.matches ? 'dark' : 'light';
      setResolvedTheme(r);
      apply(r);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [theme]);

  const setTheme = useCallback((next) => {
    setThemeState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const value = useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

// eslint-disable-next-line react/only-export-components
export function useTheme() {
  return useContext(ThemeContext);
}
