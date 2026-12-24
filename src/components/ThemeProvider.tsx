'use client';

import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { Moon, Sun } from 'lucide-react';

export type Theme = 'dark' | 'light';

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (next: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const STORAGE_KEY = 'ttt-theme';
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

function readStoredTheme(): Theme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  if (typeof document !== 'undefined') {
    return document.documentElement.classList.contains('light') ? 'light' : 'dark';
  }
  return 'dark';
}

function applyThemeToDom(next: Theme) {
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(next);
    root.style.colorScheme = next;
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }
}

function subscribeTheme(callback: () => void): () => void {
  listeners.add(callback);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      const next = e.newValue === 'light' ? 'light' : 'dark';
      applyThemeToDom(next);
      callback();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
  }
  return () => {
    listeners.delete(callback);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
    }
  };
}

function getServerTheme(): Theme {
  return 'dark';
}

const subscribeNoop = () => () => {};

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(
    subscribeTheme,
    readStoredTheme,
    getServerTheme
  );

  const setTheme = useCallback((next: Theme) => {
    applyThemeToDom(next);
    notifyListeners();
  }, []);

  const toggleTheme = useCallback(() => {
    const current = readStoredTheme();
    const next: Theme = current === 'dark' ? 'light' : 'dark';
    applyThemeToDom(next);
    notifyListeners();
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const isClient = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );

  const activeTheme = isClient ? theme : 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={
        activeTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
      }
      title={
        activeTheme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'
      }
      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] transition cursor-pointer ${className}`}
    >
      {activeTheme === 'dark' ? (
        <Sun className="h-4 w-4 text-[#EDCB5C]" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-[#143635]" aria-hidden="true" />
      )}
    </button>
  );
}
