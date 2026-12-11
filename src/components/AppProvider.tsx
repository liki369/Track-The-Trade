'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type SetStateAction,
} from 'react';
import type { Profile, Strategy, Trade } from '@/types/database';
import { createClient } from '@/lib/supabase/client';
import {
  fetchProfile,
  fetchStrategies,
  fetchTrades,
} from '@/lib/db/journal';
import Navbar from '@/components/Navbar';
import TradeModal from '@/components/TradeModal';

const CACHE_STALE_MS = 60_000;
const CACHE_KEY_PREFIX = 'ttt_journal_cache_v1_';

interface CachedJournalState {
  profile: Profile | null;
  strategies: Strategy[];
  trades: Trade[];
  cachedAt: number;
}

export function clearJournalCache(userId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (userId) {
      window.sessionStorage.removeItem(`${CACHE_KEY_PREFIX}${userId}`);
    } else {
      for (let i = window.sessionStorage.length - 1; i >= 0; i -= 1) {
        const key = window.sessionStorage.key(i);
        if (key?.startsWith(CACHE_KEY_PREFIX)) {
          window.sessionStorage.removeItem(key);
        }
      }
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
}

function writeJournalCache(userId: string, state: CachedJournalState): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      `${CACHE_KEY_PREFIX}${userId}`,
      JSON.stringify(state)
    );
  } catch {
    // Ignore quota / privacy mode errors
  }
}

interface AppContextValue {
  userId: string;
  userEmail: string | null;
  profile: Profile | null;
  setProfile: Dispatch<SetStateAction<Profile | null>>;
  strategies: Strategy[];
  setStrategies: Dispatch<SetStateAction<Strategy[]>>;
  trades: Trade[];
  setTrades: Dispatch<SetStateAction<Trade[]>>;
  isRefreshing: boolean;
  refreshData: (force?: boolean) => Promise<void>;
  openNewTradeModal: (preselectedStrategyId?: string | ReactMouseEvent<HTMLElement>) => void;
  openEditTradeModal: (trade: Trade) => void;
  closeTradeModal: () => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used within AppProvider');
  }
  return ctx;
}

interface AppProviderProps {
  userId: string;
  userEmail: string | null;
  initialProfile: Profile | null;
  initialStrategies: Strategy[];
  initialTrades: Trade[];
  children: ReactNode;
}

export default function AppProvider({
  userId,
  userEmail,
  initialProfile,
  initialStrategies,
  initialTrades,
  children,
}: AppProviderProps) {
  const [profile, setProfile] = useState<Profile | null>(initialProfile);
  const [strategies, setStrategies] = useState<Strategy[]>(initialStrategies);
  const [trades, setTrades] = useState<Trade[]>(initialTrades);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);
  const [preselectedStrategyId, setPreselectedStrategyId] = useState<string | undefined>(undefined);

  const lastFetchedAtRef = useRef<number>(0);
  const refreshingRef = useRef<boolean>(false);

  // Record initial server hydration timestamp on mount
  useEffect(() => {
    if (lastFetchedAtRef.current === 0) {
      lastFetchedAtRef.current = Date.now();
    }
  }, []);

  // Persist client state to sessionStorage whenever data updates
  useEffect(() => {
    writeJournalCache(userId, {
      profile,
      strategies,
      trades,
      cachedAt: lastFetchedAtRef.current,
    });
  }, [userId, profile, strategies, trades]);

  // Background revalidation (no-op if data is still fresh and !force)
  const refreshData = useCallback(
    async (force = false) => {
      if (refreshingRef.current) return;
      const age = Date.now() - lastFetchedAtRef.current;
      if (!force && age < CACHE_STALE_MS) {
        return;
      }

      refreshingRef.current = true;
      setIsRefreshing(true);
      try {
        const supabase = createClient();
        const [nextProfile, nextStrategies, nextTrades] = await Promise.all([
          fetchProfile(supabase, userId).catch(() => null),
          fetchStrategies(supabase, userId),
          fetchTrades(supabase, userId),
        ]);

        if (nextProfile) {
          setProfile(nextProfile);
        }
        setStrategies(nextStrategies);
        setTrades(nextTrades);
        lastFetchedAtRef.current = Date.now();
      } catch {
        // Keep cached UI intact if background revalidation fails
      } finally {
        refreshingRef.current = false;
        setIsRefreshing(false);
      }
    },
    [userId]
  );

  // Silently revalidate when the browser tab regains focus after stale period
  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        void refreshData(false);
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [refreshData]);

  const openNewTradeModal = useCallback((strategyId?: string | ReactMouseEvent<HTMLElement>) => {
    setEditingTrade(null);
    setPreselectedStrategyId(typeof strategyId === 'string' ? strategyId : undefined);
    setModalOpen(true);
  }, []);

  const openEditTradeModal = useCallback((trade: Trade) => {
    setEditingTrade(trade);
    setPreselectedStrategyId(undefined);
    setModalOpen(true);
  }, []);

  const closeTradeModal = useCallback(() => {
    setModalOpen(false);
    setEditingTrade(null);
    setPreselectedStrategyId(undefined);
  }, []);

  return (
    <AppContext.Provider
      value={{
        userId,
        userEmail,
        profile,
        setProfile,
        strategies,
        setStrategies,
        trades,
        setTrades,
        isRefreshing,
        refreshData,
        openNewTradeModal,
        openEditTradeModal,
        closeTradeModal,
      }}
    >
      <div className="min-h-screen flex flex-col bg-[#090D0E] text-[#F3F5F4]">
        <Navbar />
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>
        {modalOpen && (
          <TradeModal
            key={editingTrade?.id ?? `new-${preselectedStrategyId ?? 'default'}`}
            isOpen={modalOpen}
            editingTrade={editingTrade}
            preselectedStrategyId={preselectedStrategyId}
            onClose={closeTradeModal}
          />
        )}
      </div>
    </AppContext.Provider>
  );
}
