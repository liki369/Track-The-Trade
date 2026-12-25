'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  BookOpen,
  ChevronDown,
  Compass,
  Globe,
  LayoutDashboard,
  Layers,
  Loader2,
  LogOut,
  Menu,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getInitials } from '@/lib/trading';
import { clearJournalCache, useAppContext } from '@/components/AppProvider';
import BrandLogo from '@/components/BrandLogo';
import { ThemeToggle } from '@/components/ThemeProvider';
import { Button, Dropdown, useToast } from '@/components/ui';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/trades', label: 'Trade Journal', icon: BookOpen },
  { href: '/strategies', label: 'Strategies', icon: Layers },
  { href: '/analytics', label: 'P&L Analytics', icon: BarChart3 },
  { href: '/research', label: 'Market Research', icon: Compass },
  { href: '/macro', label: 'Macro Feed', icon: Globe },
  { href: '/profile', label: 'Settings', icon: Settings },
];

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const { userId, profile, userEmail, isRefreshing, openNewTradeModal } =
    useAppContext();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);

  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeDrawerButtonRef = useRef<HTMLButtonElement>(null);
  const wasDrawerOpenRef = useRef(false);

  // Manage mobile drawer keyboard dismissal and focus restoration
  useEffect(() => {
    if (drawerOpen) {
      wasDrawerOpenRef.current = true;
      closeDrawerButtonRef.current?.focus();

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          setDrawerOpen(false);
        }
      };

      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      document.addEventListener('keydown', handleKeyDown);

      return () => {
        document.body.style.overflow = prevOverflow;
        document.removeEventListener('keydown', handleKeyDown);
      };
    } else if (wasDrawerOpenRef.current) {
      wasDrawerOpenRef.current = false;
      menuButtonRef.current?.focus();
    }
  }, [drawerOpen]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        throw error;
      }
      clearJournalCache(userId);
      setDrawerOpen(false);
      router.push('/');
      router.refresh();
    } catch (err) {
      setSigningOut(false);
      toast.error(
        'Sign out failed',
        err instanceof Error ? err.message : 'Unable to sign out right now.'
      );
    }
  }

  const displayName = profile?.display_name || userEmail || 'Trader';
  const initials = getInitials(profile?.display_name, userEmail);
  const avatarUrl =
    profile?.avatar_url && profile.avatar_url !== failedAvatarUrl
      ? profile.avatar_url
      : null;

  const activeNav = NAV_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  const renderAvatar = (sizePx = 32) =>
    avatarUrl ? (
      <Image
        src={avatarUrl}
        alt={displayName}
        width={sizePx}
        height={sizePx}
        onError={() => setFailedAvatarUrl(avatarUrl)}
        className="h-8 w-8 rounded-full object-cover bg-[var(--bg-elevated)] shrink-0"
      />
    ) : (
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--accent-primary)]">
        {initials}
      </div>
    );

  return (
    <>
      {/* Desktop Persistent Left Sidebar (lg+) */}
      <aside
        aria-label="Primary Sidebar"
        className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:w-60 lg:flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
      >
        <div className="flex h-16 items-center px-5 border-b border-[var(--border-subtle)]">
          <Link
            href="/dashboard"
            prefetch={true}
            className="inline-flex items-center rounded-lg focus-visible:outline-2"
          >
            <BrandLogo size="md" />
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                aria-current={isActive ? 'page' : undefined}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[var(--bg-surface)] text-[var(--accent-primary)] border border-[var(--border-subtle)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[var(--border-subtle)] p-3 space-y-2.5">
          <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
            {renderAvatar(32)}
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {displayName}
              </p>
              {userEmail && (
                <p className="truncate text-[11px] text-[var(--text-muted)]">
                  {userEmail}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOut}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--status-loss-bg)] hover:text-[var(--status-loss)] transition-colors cursor-pointer disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
          </button>
        </div>
      </aside>

      {/* Sticky Top Utility Bar (Desktop + Mobile) */}
      <header className="sticky top-0 z-30 h-16 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1440px] w-full items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          {/* Left Slot: Mobile Hamburger + BrandLogo (< lg), Route Context (lg+) */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls="mobile-nav-drawer"
              className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <Link
              href="/dashboard"
              prefetch={true}
              className="lg:hidden inline-flex items-center min-w-0"
            >
              <BrandLogo size="sm" />
            </Link>

            <div className="hidden lg:flex items-center gap-2.5 min-w-0">
              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {activeNav?.label ?? 'Trading Desk'}
              </span>
              {isRefreshing && (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]"
                  aria-live="polite"
                >
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Syncing
                </span>
              )}
            </div>
          </div>

          {/* Right Slot: + Log Trade, ThemeToggle, User Dropdown (lg+) */}
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="primary"
              size="sm"
              onClick={() => openNewTradeModal()}
              leftIcon={<Plus className="h-3.5 w-3.5 stroke-[2.5]" />}
              className="sm:h-9 sm:px-3.5 sm:text-xs"
            >
              <span className="hidden sm:inline">Log Trade</span>
              <span className="sm:hidden">Log</span>
            </Button>

            <ThemeToggle />

            <div className="hidden lg:block">
              <Dropdown
                align="right"
                header={
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {displayName}
                    </p>
                    {userEmail && (
                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                        {userEmail}
                      </p>
                    )}
                  </div>
                }
                trigger={({ isOpen, toggle, triggerProps }) => (
                  <button
                    type="button"
                    onClick={toggle}
                    aria-label="User menu"
                    className="flex items-center gap-2 rounded-full p-0.5 pr-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                    {...triggerProps}
                  >
                    {renderAvatar(32)}
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-[var(--text-secondary)] transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                )}
                items={[
                  {
                    id: 'profile',
                    label: 'Settings & Profile',
                    icon: <Settings className="h-4 w-4 text-[var(--text-muted)]" />,
                    onSelect: () => router.push('/profile'),
                  },
                  {
                    id: 'strategies',
                    label: 'Strategy Library',
                    icon: <Layers className="h-4 w-4 text-[var(--text-muted)]" />,
                    onSelect: () => router.push('/strategies'),
                  },
                  {
                    id: 'signout',
                    label: signingOut ? 'Signing out...' : 'Sign Out',
                    icon: <LogOut className="h-4 w-4" />,
                    danger: true,
                    disabled: signingOut,
                    onSelect: () => {
                      void handleSignOut();
                    },
                  },
                ]}
              />
            </div>
          </div>
        </div>
      </header>

      {/* Mobile / Tablet Slide-Over Navigation Drawer (< lg) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Backdrop */}
          <div
            aria-hidden="true"
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
          />

          {/* Drawer Panel */}
          <div
            id="mobile-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
          >
            <div className="flex h-16 items-center justify-between px-4 border-b border-[var(--border-subtle)]">
              <Link
                href="/dashboard"
                prefetch={true}
                onClick={() => setDrawerOpen(false)}
                className="inline-flex items-center"
              >
                <BrandLogo size="sm" />
              </Link>
              <button
                ref={closeDrawerButtonRef}
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <nav
              className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
              aria-label="Mobile Navigation"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    onClick={() => setDrawerOpen(false)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[var(--bg-elevated)] text-[var(--accent-primary)] border border-[var(--border-subtle)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] border border-transparent'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="border-t border-[var(--border-subtle)] p-4 space-y-3 bg-[var(--bg-secondary)]">
              <Button
                variant="primary"
                size="md"
                className="w-full"
                leftIcon={<Plus className="h-4 w-4 stroke-[2.5]" />}
                onClick={() => {
                  setDrawerOpen(false);
                  openNewTradeModal();
                }}
              >
                Log New Trade
              </Button>

              <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5">
                {renderAvatar(32)}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {displayName}
                  </p>
                  {userEmail && (
                    <p className="truncate text-[11px] text-[var(--text-muted)]">
                      {userEmail}
                    </p>
                  )}
                </div>
              </div>

              <Button
                variant="danger"
                size="sm"
                className="w-full"
                loading={signingOut}
                leftIcon={<LogOut className="h-3.5 w-3.5" />}
                onClick={handleSignOut}
              >
                {signingOut ? 'Signing out...' : 'Sign Out'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
