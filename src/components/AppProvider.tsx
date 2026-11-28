'use client';

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import type { Profile, Strategy, Trade } from '@/types/database';
import Navbar from '@/components/Navbar';
import TradeModal from '@/components/TradeModal';

interface AppContextValue {
  userId: string;
  userEmail: string | null;
  profile: Profile | null;
  setProfile: Dispatch<SetStateAction<Profile | null>>;
  strategies: Strategy[];
  setStrategies: Dispatch<SetStateAction<Strategy[]>>;
  trades: Trade[];
  setTrades: Dispatch<SetStateAction<Trade[]>>;
  openNewTradeModal: () => void;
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
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);

  const openNewTradeModal = useCallback(() => {
    setEditingTrade(null);
    setModalOpen(true);
  }, []);

  const openEditTradeModal = useCallback((trade: Trade) => {
    setEditingTrade(trade);
    setModalOpen(true);
  }, []);

  const closeTradeModal = useCallback(() => {
    setModalOpen(false);
    setEditingTrade(null);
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
        openNewTradeModal,
        openEditTradeModal,
        closeTradeModal,
      }}
    >
      <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
        <Navbar />
        <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>
        {modalOpen && (
          <TradeModal
            key={editingTrade?.id ?? 'new'}
            isOpen={modalOpen}
            editingTrade={editingTrade}
            onClose={closeTradeModal}
          />
        )}
      </div>
    </AppContext.Provider>
  );
}
