'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  BookOpen,
  ChevronDown,
  LayoutDashboard,
  Layers,
  LogOut,
  Plus,
  Settings,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getInitials } from '@/lib/trading';
import { clearJournalCache, useAppContext } from '@/components/AppProvider';
import BrandLogo from '@/components/BrandLogo';
import { ThemeToggle } from '@/components/ThemeProvider';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/trades', label: 'Trade Journal', icon: BookOpen },
  { href: '/strategies', label: 'Strategies', icon: Layers },
  { href: '/analytics', label: 'P&L Analytics', icon: BarChart3 },
  { href: '/profile', label: 'Settings', icon: Settings },
];

export default function Navbar() {
  const pathname = usePathname();
  const { userId, profile, userEmail, openNewTradeModal } = useAppContext();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      clearJournalCache(userId);
      setDropdownOpen(false);
      window.location.assign('/');
    } catch {
      setSigningOut(false);
      setDropdownOpen(false);
    }
  }

  const displayName = profile?.display_name || userEmail || 'Trader';
  const initials = getInitials(profile?.display_name, userEmail);

  return (
    <header className="sticky top-0 z-40 border-b border-[#1A4040]/70 bg-[#090D0E]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] w-full items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand & Nav Links */}
        <div className="flex items-center gap-6 lg:gap-8">
          <Link
            href="/dashboard"
            prefetch={true}
            className="flex items-center gap-2.5 group shrink-0"
          >
            <BrandLogo size="md" />
          </Link>

          <nav className="hidden lg:flex items-center gap-1" aria-label="Main">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? 'bg-[#172222] text-[#EDCB5C] border border-[#1A4040]'
                      : 'text-[#A3ADAC] hover:bg-[#111A1A] hover:text-[#F3F5F4] border border-transparent'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right Actions: Theme Toggle, + Log Trade & Profile Avatar Dropdown */}
        <div className="flex items-center gap-2.5">
          <ThemeToggle />
          <button
            type="button"
            onClick={openNewTradeModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#EDCB5C] hover:bg-[#F29F05] px-3.5 py-2 text-sm font-semibold text-[#090D0E] shadow-sm transition cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Log Trade</span>
          </button>

          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setDropdownOpen((prev) => !prev)}
              aria-expanded={dropdownOpen}
              aria-haspopup="menu"
              aria-label="User menu"
              className="flex items-center gap-2 rounded-full p-0.5 pr-2 border border-[#1A4040] bg-[#111A1A] hover:border-[#EDCB5C]/50 transition cursor-pointer"
            >
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={displayName}
                  className="h-8 w-8 rounded-full object-cover bg-[#172222]"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1A4040] text-xs font-bold text-[#EDCB5C]">
                  {initials}
                </div>
              )}
              <ChevronDown
                className={`h-3.5 w-3.5 text-[#A3ADAC] transition-transform ${
                  dropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {dropdownOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-60 rounded-xl border border-[#1A4040] bg-[#111A1A] py-1.5 shadow-2xl shadow-black/70 z-50"
              >
                <div className="border-b border-[#1A4040]/70 px-4 py-2.5">
                  <p className="truncate text-sm font-semibold text-[#F3F5F4]">
                    {displayName}
                  </p>
                  {userEmail && (
                    <p className="truncate text-xs text-[#697776]">
                      {userEmail}
                    </p>
                  )}
                </div>

                <div className="py-1">
                  <Link
                    href="/profile"
                    prefetch={true}
                    role="menuitem"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#A3ADAC] hover:bg-[#172222] hover:text-[#F3F5F4] transition"
                  >
                    <Settings className="h-4 w-4 text-[#697776]" />
                    Settings &amp; Profile
                  </Link>
                  <Link
                    href="/strategies"
                    prefetch={true}
                    role="menuitem"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#A3ADAC] hover:bg-[#172222] hover:text-[#F3F5F4] transition"
                  >
                    <Layers className="h-4 w-4 text-[#697776]" />
                    Strategy Library
                  </Link>
                </div>

                <div className="border-t border-[#1A4040]/70 pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={signingOut}
                    onClick={handleSignOut}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    {signingOut ? 'Signing out...' : 'Sign Out'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Nav Bar */}
      <nav
        className="flex lg:hidden border-t border-[#1A4040]/60 px-2 py-1.5 gap-1 overflow-x-auto"
        aria-label="Mobile"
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
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                isActive
                  ? 'bg-[#172222] text-[#EDCB5C] border border-[#1A4040]'
                  : 'text-[#A3ADAC] hover:text-[#F3F5F4]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
