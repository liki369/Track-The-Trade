'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Database,
  FileSpreadsheet,
  GitBranch,
  Lock,
  Menu,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import BrandLogo from '@/components/BrandLogo';
import {
  computeAdherenceScore,
  computePositionPnl,
  formatSignedCurrency,
} from '@/lib/trading';
import type { RuleAuditItem, RuleAuditStatus } from '@/types/journal';

interface LandingPageProps {
  isAuthenticated?: boolean;
}

const NAV_LINKS = [
  { href: '#features', label: 'Features' },
  { href: '#strategy-builder', label: 'Strategy Builder' },
  { href: '#analytics', label: 'Analytics' },
  { href: '#how-it-works', label: 'How It Works' },
  { href: '#privacy', label: 'Privacy' },
];

const CORE_FEATURES = [
  {
    title: 'Structured Trade Journal',
    description:
      'Log entries, exits, tags, and execution notes in seconds.',
    icon: BookOpen,
  },
  {
    title: 'Visual Strategy Builder',
    description:
      'Define clear rules and pre-trade checklists for every setup.',
    icon: GitBranch,
  },
  {
    title: 'Rule-Adherence Analytics',
    description:
      'Correlate discipline scores directly with your net P&L.',
    icon: BarChart3,
  },
];

const HERO_CHECKLIST = [
  'Higher-timeframe bias aligned',
  'Risk capped at 1.0%',
  'Confirmed volume breakout',
];

const INITIAL_SAMPLE_AUDIT: RuleAuditItem[] = [
  {
    id: 'htf-bias',
    label: 'Higher-timeframe bias aligned (4H bullish structure)',
    followed: true,
    status: 'followed',
    required: true,
    kind: 'if',
  },
  {
    id: 'zone-retest',
    label: 'Wait for London session key zone retest',
    followed: true,
    status: 'followed',
    required: true,
    kind: 'wait',
  },
  {
    id: 'risk-cap',
    label: 'Risk capped at 1.0% with hard stop-loss placed',
    followed: true,
    status: 'followed',
    required: true,
    kind: 'risk',
  },
  {
    id: 'news-clear',
    label: 'No high-impact macro news within 30 minutes',
    followed: false,
    status: 'na',
    required: true,
    kind: 'invalidate',
  },
];

const SAMPLE_ENTRY_PRICE = 2330.5;
const SAMPLE_EXIT_PRICE = 2351.5;

const STRATEGY_STEPS = [
  {
    step: '01',
    title: 'Setup Metadata',
    detail: 'Instrument, market category, session window, HTF & entry timeframe.',
  },
  {
    step: '02',
    title: 'Market Conditions',
    detail: 'Define trend structure, volatility regime, and key liquidity levels.',
  },
  {
    step: '03',
    title: 'Entry Triggers',
    detail: 'Combine required confirmations and optional confluences cleanly.',
  },
  {
    step: '04',
    title: 'Risk & Exit Rules',
    detail: 'Enforce max risk %, stop placement, partial exits, and targets.',
  },
  {
    step: '05',
    title: 'Invalidation Guardrails',
    detail: 'Explicit stand-down conditions that prevent low-quality entries.',
  },
];

const CONDITIONAL_LOGIC_PREVIEW = [
  {
    badge: 'IF',
    badgeClass: 'bg-[#DFF5EC] text-[#118C77] border-[#BEE0D4]',
    title: '4H Trend & Session Bias',
    rule: 'Price holds above prior session VWAP with bullish structure',
  },
  {
    badge: 'AND',
    badgeClass: 'bg-[#E6F0F5] text-[#1E4B63] border-[#C9DCE6]',
    title: 'Zone Confirmation',
    rule: '15m pullback taps demand zone with volume expansion',
  },
  {
    badge: 'OR',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
    title: 'Optional Confluence',
    rule: 'London open sweep OR NY continuation retest confirms',
  },
  {
    badge: 'THEN',
    badgeClass: 'bg-[#DFF5EC] text-[#0F766E] border-[#BEE0D4]',
    title: 'Execution Action',
    rule: 'Enter Long limit at zone midpoint; target 2.0R liquidity high',
  },
  {
    badge: 'RISK',
    badgeClass: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
    title: 'Hard Risk Boundary',
    rule: 'Max 1.0% account risk · Stop below swing low · Max 2 trades/day',
  },
];

const ANALYTICS_BREAKDOWN_ROWS = [
  {
    name: 'London Breakout',
    category: 'Strategy',
    trades: 34,
    winRate: '67.6%',
    adherence: '94%',
    netPnl: '+$9,640',
    positive: true,
  },
  {
    name: 'NY VWAP Pullback',
    category: 'Strategy',
    trades: 28,
    winRate: '60.7%',
    adherence: '89%',
    netPnl: '+$5,180',
    positive: true,
  },
  {
    name: 'XAUUSD',
    category: 'Instrument',
    trades: 41,
    winRate: '65.9%',
    adherence: '93%',
    netPnl: '+$10,420',
    positive: true,
  },
  {
    name: 'Impulse / Counter-Trend',
    category: 'Off-Plan',
    trades: 11,
    winRate: '27.3%',
    adherence: '42%',
    netPnl: '-$2,140',
    positive: false,
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Create your private account',
    description:
      'Sign up in under a minute. Your journal is isolated to your own authenticated workspace by default.',
    icon: ShieldCheck,
  },
  {
    step: '02',
    title: 'Build your strategy rules',
    description:
      'Turn your trading setups into structured checklists or IF/AND/OR conditional playbooks.',
    icon: BookOpen,
  },
  {
    step: '03',
    title: 'Log trades & audit P&L',
    description:
      'Grade each rule after execution and uncover how discipline impacts your win rate and equity curve.',
    icon: BarChart3,
  },
];

const PRIVACY_PILLARS = [
  {
    title: 'Supabase Row-Level Security',
    description:
      'Every database query for profiles, strategies, and trades is enforced at the row level so only your authenticated session can access your records.',
    icon: Database,
  },
  {
    title: 'Private Journal by Default',
    description:
      'No public profiles, social leaderboards, or ad tracking. Your execution notes, mistakes, and edge stay strictly yours.',
    icon: Lock,
  },
  {
    title: 'Full Excel Export Ownership',
    description:
      'Export your filtered trade history, rule-audit breakdowns, and notes to a clean .xlsx workbook whenever you need offline backups.',
    icon: FileSpreadsheet,
  },
];

export default function LandingPage({
  isAuthenticated = false,
}: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [auditRules, setAuditRules] =
    useState<RuleAuditItem[]>(INITIAL_SAMPLE_AUDIT);
  const [positionSize, setPositionSize] = useState<number>(20);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  const adherenceScore = computeAdherenceScore(auditRules);
  const isFullAdherence = adherenceScore === 100;
  const samplePnl = computePositionPnl({
    direction: 'Long',
    entryPrice: SAMPLE_ENTRY_PRICE,
    exitPrice: SAMPLE_EXIT_PRICE,
    positionSize,
  });

  function updateRuleStatus(id: string, nextStatus: RuleAuditStatus) {
    setAuditRules((prev) =>
      prev.map((rule) =>
        rule.id === id
          ? {
              ...rule,
              status: nextStatus,
              followed: nextStatus === 'followed',
            }
          : rule
      )
    );
  }

  function adjustPosition(delta: number) {
    setPositionSize((prev) => Math.max(1, Math.min(200, prev + delta)));
  }

  function resetSampleAudit() {
    setAuditRules(INITIAL_SAMPLE_AUDIT);
    setPositionSize(20);
  }

  return (
    <div className="landing-surface min-h-screen flex flex-col">
      {/* Sticky Single-Row Header */}
      <header className="sticky top-0 z-50 border-b border-[#DCEEE7]/90 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex items-center shrink-0 rounded-xl"
            aria-label="Track The Trade home"
          >
            <span className="sm:hidden">
              <BrandLogo size="sm" variant="landing" />
            </span>
            <span className="hidden sm:inline-flex">
              <BrandLogo size="md" variant="landing" />
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-6 lg:gap-7 text-sm font-medium text-[#475E6B]"
          >
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="whitespace-nowrap hover:text-[#0F2430] transition-colors"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {isAuthenticated ? (
              <Link
                href="/dashboard"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#118C77] px-3.5 sm:px-4 text-xs sm:text-sm font-semibold text-white whitespace-nowrap shadow-sm transition hover:bg-[#0D7462]"
              >
                <span>Open Dashboard</span>
                <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden sm:inline-flex h-9 items-center rounded-xl border border-[#DCEEE7] bg-white px-4 text-sm font-semibold text-[#0F2430] whitespace-nowrap transition hover:border-[#BEE0D4] hover:bg-[#F8FCFA]"
                >
                  Log In
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex h-9 items-center rounded-xl bg-[#118C77] px-3.5 sm:px-4 text-xs sm:text-sm font-semibold text-white whitespace-nowrap shadow-sm transition hover:bg-[#0D7462]"
                >
                  Start Free
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="landing-mobile-menu"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#DCEEE7] bg-white text-[#0F2430] hover:bg-[#ECF8F3] transition lg:hidden cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Accessible Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          id="landing-mobile-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          className="fixed inset-x-0 top-16 bottom-0 z-40 lg:hidden"
        >
          <div
            className="fixed inset-x-0 top-16 bottom-0 z-40 bg-[#0F2430]/35 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="fixed inset-x-0 top-16 z-50 border-b border-[#DCEEE7] bg-white p-5 shadow-xl">
            <nav aria-label="Mobile links" className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#0F2430] hover:bg-[#ECF8F3] transition-colors"
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#DCEEE7] pt-4">
              {isAuthenticated ? (
                <Link
                  href="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="col-span-2 inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#118C77] px-4 text-sm font-semibold text-white transition hover:bg-[#0D7462]"
                >
                  <span>Open Dashboard</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="inline-flex h-10 items-center justify-center rounded-xl border border-[#DCEEE7] bg-white px-4 text-sm font-semibold text-[#0F2430] transition hover:bg-[#F8FCFA]"
                  >
                    Log In
                  </Link>
                  <Link
                    href="/signup"
                    onClick={() => setMobileMenuOpen(false)}
                    className="inline-flex h-10 items-center justify-center rounded-xl bg-[#118C77] px-4 text-sm font-semibold text-white transition hover:bg-[#0D7462]"
                  >
                    Start Free
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <main className="flex-1">
        {/* Hero Section */}
        <section className="landing-hero-glow relative overflow-hidden">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 pt-12 pb-14 sm:px-6 sm:pt-16 sm:pb-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.06fr)] lg:gap-12 lg:px-8 lg:pt-20 lg:pb-20">
            {/* Left Column */}
            <div className="space-y-6">
              <div className="entrance inline-flex items-center rounded-full bg-[#DFF5EC] px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#126E5B]">
                STRATEGY-FIRST TRADING JOURNAL
              </div>

              <h1
                className="entrance text-3xl font-extrabold tracking-tight text-[#0F2430] sm:text-5xl lg:text-[52px] leading-[1.08]"
                style={{ animationDelay: '70ms' }}
              >
                Measure your discipline.{' '}
                <span className="block">Master your edge.</span>
              </h1>

              <p
                className="entrance max-w-xl text-base leading-relaxed text-[#475E6B] sm:text-lg"
                style={{ animationDelay: '130ms' }}
              >
                Build repeatable setups with pre-trade strategy checklists, score
                your rule adherence, and uncover real P&amp;L analytics.
              </p>

              <div
                className="entrance flex flex-wrap items-center gap-3 pt-1"
                style={{ animationDelay: '190ms' }}
              >
                <Link
                  href={isAuthenticated ? '/dashboard' : '/signup'}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#118C77] px-5 text-sm font-semibold text-white whitespace-nowrap shadow-sm transition hover:bg-[#0D7462]"
                >
                  <span>
                    {isAuthenticated ? 'Open Dashboard' : 'Create Free Account'}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Link>
                <a
                  href="#demo-preview"
                  className="inline-flex h-11 items-center rounded-xl border border-[#DCEEE7] bg-white px-5 text-sm font-semibold text-[#0F2430] whitespace-nowrap shadow-xs transition hover:border-[#BEE0D4] hover:bg-[#F8FCFA]"
                >
                  View Demo Preview
                </a>
              </div>

              <p
                className="entrance flex items-center gap-2 text-xs font-medium text-[#5C7270]"
                style={{ animationDelay: '240ms' }}
              >
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-[#118C77]"
                  aria-hidden="true"
                />
                <span>Private by default · RLS-isolated account</span>
              </p>
            </div>

            {/* Right Column: Framed Dark Preview Card */}
            <div className="relative mx-auto w-full max-w-xl">
              <div className="relative rounded-2xl border border-[#DCEEE7] bg-white p-3 sm:p-3.5 shadow-[0_24px_60px_-20px_rgba(15,36,48,0.18)]">
                {/* Floating Illustrative Preview Pill */}
                <span className="absolute -top-3 right-5 z-10 inline-flex items-center rounded-full border border-[#DCEEE7] bg-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#475E6B] shadow-sm">
                  ILLUSTRATIVE PREVIEW
                </span>

                {/* Sleek Dark App Preview Surface */}
                <div className="rounded-xl border border-[#1A4040]/80 bg-[#090D0E] p-4 sm:p-5 text-[#F3F5F4]">
                  {/* Preview Header */}
                  <div className="flex items-center justify-between pb-3.5">
                    <span className="text-sm font-semibold tracking-tight text-[#F3F5F4]">
                      Track The Trade
                    </span>
                    <span className="landing-mono text-[10px] uppercase tracking-wider text-[#697776]">
                      Sample Workspace
                    </span>
                  </div>

                  {/* 3 KPI Mini-Cards */}
                  <div className="grid grid-cols-3 gap-2.5">
                    {/* Net P&L */}
                    <div className="rounded-xl border border-[#1A4040]/80 bg-[#111A1A] p-3">
                      <p className="text-[11px] font-medium text-[#A3ADAC]">
                        Net P&amp;L
                      </p>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <span className="landing-mono text-sm sm:text-base font-bold text-[#34D399]">
                          +$14,820
                        </span>
                        <TrendingUp
                          className="h-3.5 w-3.5 shrink-0 text-[#34D399]"
                          aria-hidden="true"
                        />
                      </div>
                    </div>

                    {/* Win Rate with SVG Ring */}
                    <div className="rounded-xl border border-[#1A4040]/80 bg-[#111A1A] p-3">
                      <p className="text-[11px] font-medium text-[#A3ADAC]">
                        Win Rate
                      </p>
                      <div className="mt-1.5 flex items-center justify-between gap-1.5">
                        <span className="landing-mono text-sm sm:text-base font-bold text-[#F3F5F4]">
                          64.2%
                        </span>
                        <svg
                          viewBox="0 0 32 32"
                          className="h-6 w-6 shrink-0 -rotate-90"
                          aria-hidden="true"
                        >
                          <circle
                            cx="16"
                            cy="16"
                            r="12"
                            fill="none"
                            stroke="#1A4040"
                            strokeWidth="3.5"
                          />
                          <circle
                            cx="16"
                            cy="16"
                            r="12"
                            fill="none"
                            stroke="#34D399"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                            strokeDasharray="75.4"
                            strokeDashoffset="27"
                          />
                        </svg>
                      </div>
                    </div>

                    {/* Adherence Score with Gold Bar */}
                    <div className="rounded-xl border border-[#1A4040]/80 bg-[#111A1A] p-3">
                      <p className="text-[11px] font-medium text-[#A3ADAC] truncate">
                        Adherence Score
                      </p>
                      <p className="mt-1.5 landing-mono text-sm sm:text-base font-bold text-[#EDCB5C]">
                        92%
                      </p>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#172222]">
                        <div className="h-full w-[92%] rounded-full bg-[#EDCB5C]" />
                      </div>
                    </div>
                  </div>

                  {/* Glowing Emerald Equity Curve SVG */}
                  <div className="mt-3 rounded-xl border border-[#1A4040]/70 bg-[#0E1415] p-3">
                    <svg
                      viewBox="0 0 420 120"
                      className="h-28 w-full overflow-visible"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="heroCurveFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#10B981" stopOpacity="0.32" />
                          <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
                        </linearGradient>
                      </defs>

                      {/* Gridlines */}
                      <line x1="0" y1="24" x2="420" y2="24" stroke="#1A4040" strokeOpacity="0.45" strokeWidth="1" />
                      <line x1="0" y1="54" x2="420" y2="54" stroke="#1A4040" strokeOpacity="0.45" strokeWidth="1" />
                      <line x1="0" y1="84" x2="420" y2="84" stroke="#1A4040" strokeOpacity="0.45" strokeWidth="1" />
                      <line x1="70" y1="6" x2="70" y2="112" stroke="#1A4040" strokeOpacity="0.3" strokeWidth="1" />
                      <line x1="160" y1="6" x2="160" y2="112" stroke="#1A4040" strokeOpacity="0.3" strokeWidth="1" />
                      <line x1="250" y1="6" x2="250" y2="112" stroke="#1A4040" strokeOpacity="0.3" strokeWidth="1" />
                      <line x1="340" y1="6" x2="340" y2="112" stroke="#1A4040" strokeOpacity="0.3" strokeWidth="1" />

                      {/* Area fill */}
                      <path
                        d="M 8 106 C 32 94, 48 82, 68 82 C 88 82, 102 88, 124 76 C 146 64, 158 58, 182 58 C 204 58, 218 54, 240 50 C 264 46, 282 26, 304 26 C 326 26, 340 34, 364 24 C 382 16, 398 10, 412 6 L 412 114 L 8 114 Z"
                        fill="url(#heroCurveFill)"
                      />

                      {/* Equity Curve Line */}
                      <path
                        d="M 8 106 C 32 94, 48 82, 68 82 C 88 82, 102 88, 124 76 C 146 64, 158 58, 182 58 C 204 58, 218 54, 240 50 C 264 46, 282 26, 304 26 C 326 26, 340 34, 364 24 C 382 16, 398 10, 412 6"
                        fill="none"
                        stroke="#34D399"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />

                      {/* Data nodes */}
                      {[
                        [8, 106],
                        [68, 82],
                        [124, 76],
                        [182, 58],
                        [240, 50],
                        [304, 26],
                        [364, 24],
                        [412, 6],
                      ].map(([cx, cy], idx) => (
                        <circle
                          key={idx}
                          cx={cx}
                          cy={cy}
                          r="3"
                          fill="#34D399"
                          stroke="#090D0E"
                          strokeWidth="1.5"
                        />
                      ))}
                    </svg>
                  </div>

                  {/* Pre-Trade Checklist Card */}
                  <div className="mt-3 rounded-xl border border-[#1A4040]/80 bg-[#111A1A] p-3.5">
                    <p className="text-xs font-semibold text-[#F3F5F4]">
                      Pre-Trade Checklist
                    </p>
                    <ul className="mt-2.5 space-y-2">
                      {HERO_CHECKLIST.map((item) => (
                        <li
                          key={item}
                          className="flex items-center gap-2 text-xs text-[#A3ADAC]"
                        >
                          <Check
                            className="h-3.5 w-3.5 shrink-0 text-[#34D399]"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 3-Column Feature Strip Directly Below Hero */}
          <section id="features" className="pb-16 sm:pb-20">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="grid gap-5 md:grid-cols-3">
                {CORE_FEATURES.map((feature) => {
                  const Icon = feature.icon;
                  return (
                    <div
                      key={feature.title}
                      className="rounded-2xl border border-[#DCEEE7] bg-white p-6 shadow-[0_14px_34px_-18px_rgba(15,36,48,0.12)] transition duration-200 hover:-translate-y-0.5 hover:border-[#BEE0D4]"
                    >
                      <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#DFF5EC] text-[#118C77]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h2 className="mt-4 text-lg font-bold text-[#0F2430]">
                        {feature.title}
                      </h2>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#475E6B]">
                        {feature.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </section>

        {/* Interactive Sample Trade Audit & Journal Explanation */}
        <section
          id="demo-preview"
          className="border-t border-[#DCEEE7] bg-white/80 py-16 sm:py-20"
        >
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14 lg:px-8">
            <div className="space-y-5">
              <span className="inline-flex items-center rounded-full bg-[#DFF5EC] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#126E5B]">
                STRUCTURED RULE AUDITING
              </span>
              <h2 className="text-3xl font-extrabold tracking-tight text-[#0F2430] sm:text-4xl">
                Separate a disciplined loss from an avoidable mistake.
              </h2>
              <p className="text-base leading-relaxed text-[#475E6B]">
                Every logged trade links directly to a strategy checklist. Grade
                each rule as <strong className="text-[#0F2430]">Followed</strong>,{' '}
                <strong className="text-[#0F2430]">Violated</strong>, or{' '}
                <strong className="text-[#0F2430]">N/A</strong>—so non-applicable
                market conditions never distort your real discipline score.
              </p>

              <div className="grid gap-3 pt-2 sm:grid-cols-3">
                <div className="rounded-xl border border-[#DCEEE7] bg-[#F8FCFA] p-3.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#059669]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Followed
                  </span>
                  <p className="mt-1 text-xs text-[#5C7270]">
                    Counted toward 100% plan adherence.
                  </p>
                </div>
                <div className="rounded-xl border border-[#DCEEE7] bg-[#F8FCFA] p-3.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#DC2626]">
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Violated
                  </span>
                  <p className="mt-1 text-xs text-[#5C7270]">
                    Lowers adherence and surfaces leaks.
                  </p>
                </div>
                <div className="rounded-xl border border-[#DCEEE7] bg-[#F8FCFA] p-3.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#475E6B]">
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    N/A
                  </span>
                  <p className="mt-1 text-xs text-[#5C7270]">
                    Excluded fairly when rule doesn&apos;t apply.
                  </p>
                </div>
              </div>
            </div>

            {/* Interactive Sample Trade Audit Card */}
            <div className="rounded-2xl border border-[#DCEEE7] bg-white p-5 sm:p-6 shadow-[0_20px_50px_-18px_rgba(15,36,48,0.12)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCEEE7] pb-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DFF5EC] text-[#118C77]">
                    <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#0F2430]">
                      Interactive Sample Trade Audit
                    </p>
                    <p className="landing-mono text-[11px] text-[#5C7270]">
                      London Breakout · Sample #0241
                    </p>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BEE0D4] bg-[#ECF8F3] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#126E5B]">
                  Illustrative Example — Not Live Account Data
                </span>
              </div>

              {/* Instrument & Live Calculated P&L */}
              <div className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C7270]">
                    Instrument
                  </p>
                  <p className="mt-0.5 text-xl font-bold text-[#0F2430]">
                    XAUUSD{' '}
                    <span className="text-sm font-medium text-[#5C7270]">
                      · Long
                    </span>
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C7270]">
                    Simulated Net P&amp;L
                  </p>
                  <p className="mt-0.5 landing-mono text-xl font-bold text-[#059669]">
                    {formatSignedCurrency(samplePnl.netPnl, 'USD')}
                  </p>
                </div>
              </div>

              {/* Stats Strip */}
              <div className="grid grid-cols-3 divide-x divide-[#DCEEE7] rounded-xl border border-[#DCEEE7] bg-[#F8FCFA] py-3">
                <div className="px-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5C7270]">
                    Entry
                  </p>
                  <p className="mt-0.5 landing-mono text-sm font-semibold text-[#0F2430]">
                    2,330.50
                  </p>
                </div>
                <div className="px-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5C7270]">
                    Exit
                  </p>
                  <p className="mt-0.5 landing-mono text-sm font-semibold text-[#0F2430]">
                    2,351.50
                  </p>
                </div>
                <div className="px-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5C7270]">
                    Size
                  </p>
                  <p className="mt-0.5 landing-mono text-sm font-semibold text-[#0F2430]">
                    {positionSize} oz
                  </p>
                </div>
              </div>

              {/* Interactive Checklist */}
              <div className="mt-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#475E6B]">
                    Toggle Rules to Test Adherence
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                      isFullAdherence
                        ? 'bg-[#DFF5EC] text-[#118C77]'
                        : 'bg-[#FEE2E2] text-[#DC2626]'
                    }`}
                  >
                    {isFullAdherence ? '100% Rule Adherence' : 'Rules Broken'}
                  </span>
                </div>

                <div className="divide-y divide-[#DCEEE7] rounded-xl border border-[#DCEEE7] bg-[#F8FCFA]">
                  {auditRules.map((rule) => {
                    const currentStatus = rule.status ?? (rule.followed ? 'followed' : 'violated');
                    return (
                      <div
                        key={rule.id}
                        className="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <span className="text-xs sm:text-sm font-medium text-[#0F2430]">
                          {rule.label}
                        </span>
                        <div
                          role="group"
                          aria-label={`Audit status for ${rule.label}`}
                          className="inline-flex shrink-0 items-center rounded-lg border border-[#DCEEE7] bg-white p-0.5 text-[11px] font-semibold"
                        >
                          {(['followed', 'violated', 'na'] as RuleAuditStatus[]).map(
                            (statusOption) => {
                              const active = currentStatus === statusOption;
                              const activeClass =
                                statusOption === 'followed'
                                  ? 'bg-[#118C77] text-white'
                                  : statusOption === 'violated'
                                  ? 'bg-[#DC2626] text-white'
                                  : 'bg-[#475E6B] text-white';
                              const labelText =
                                statusOption === 'followed'
                                  ? 'Followed'
                                  : statusOption === 'violated'
                                  ? 'Violated'
                                  : 'N/A';

                              return (
                                <button
                                  key={statusOption}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => updateRuleStatus(rule.id, statusOption)}
                                  className={`rounded-md px-2 py-1 transition cursor-pointer ${
                                    active
                                      ? activeClass
                                      : 'text-[#5C7270] hover:text-[#0F2430]'
                                  }`}
                                >
                                  {labelText}
                                </button>
                              );
                            }
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Footer Bar: Live Adherence + Position Stepper */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-[#DCEEE7] pt-4">
                <div className="min-w-[170px] flex-1 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#5C7270]">
                      Adherence Score
                    </span>
                    <span
                      className={`landing-mono font-bold ${
                        isFullAdherence ? 'text-[#118C77]' : 'text-[#DC2626]'
                      }`}
                    >
                      {adherenceScore}%
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Sample adherence score"
                    aria-valuenow={adherenceScore}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-2 w-full overflow-hidden rounded-full bg-[#ECF8F3]"
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isFullAdherence ? 'bg-[#118C77]' : 'bg-[#DC2626]'
                      }`}
                      style={{ width: `${adherenceScore}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center rounded-xl border border-[#DCEEE7] bg-[#F8FCFA]">
                    <button
                      type="button"
                      aria-label="Decrease sample position size"
                      onClick={() => adjustPosition(-5)}
                      className="flex h-8 w-8 items-center justify-center text-[#475E6B] hover:text-[#0F2430] transition cursor-pointer"
                    >
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span className="px-2.5 landing-mono text-xs font-semibold text-[#0F2430]">
                      {positionSize} oz
                    </span>
                    <button
                      type="button"
                      aria-label="Increase sample position size"
                      onClick={() => adjustPosition(5)}
                      className="flex h-8 w-8 items-center justify-center text-[#475E6B] hover:text-[#0F2430] transition cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={resetSampleAudit}
                    aria-label="Reset sample trade audit"
                    className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#DCEEE7] bg-white px-2.5 text-xs font-medium text-[#475E6B] hover:border-[#BEE0D4] hover:text-[#0F2430] transition cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Strategy Builder Demonstration */}
        <section id="strategy-builder" className="py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <span className="inline-flex items-center rounded-full bg-[#DFF5EC] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#126E5B]">
                VISUAL STRATEGY BUILDER
              </span>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0F2430] sm:text-4xl">
                Build checklists or conditional logic playbooks.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[#475E6B]">
                Structure each setup in a 5-step checklist or compose nested{' '}
                <span className="landing-mono font-semibold text-[#0F2430]">
                  IF / AND / OR / THEN / RISK
                </span>{' '}
                blocks—with zero rigid templates forcing how you trade.
              </p>
            </div>

            <div className="mt-10 grid gap-6 lg:grid-cols-2">
              {/* Left Card: 5-Step Simple Checklist Workflow */}
              <div className="rounded-2xl border border-[#DCEEE7] bg-white p-6 shadow-[0_14px_34px_-18px_rgba(15,36,48,0.10)]">
                <div className="flex items-center justify-between border-b border-[#DCEEE7] pb-4">
                  <div>
                    <p className="text-sm font-bold text-[#0F2430]">
                      5-Step Structured Checklist
                    </p>
                    <p className="text-xs text-[#5C7270]">
                      Clean guided setup for repeatable execution
                    </p>
                  </div>
                  <span className="rounded-full bg-[#ECF8F3] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#118C77]">
                    Simple Mode
                  </span>
                </div>

                <ol className="mt-4 space-y-3">
                  {STRATEGY_STEPS.map((item) => (
                    <li
                      key={item.step}
                      className="flex items-start gap-3 rounded-xl border border-[#DCEEE7] bg-[#F8FCFA] p-3.5"
                    >
                      <span className="landing-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#DFF5EC] text-xs font-bold text-[#118C77]">
                        {item.step}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-[#0F2430]">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#475E6B]">
                          {item.detail}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Right Card: Conditional Logic Tree */}
              <div className="rounded-2xl border border-[#DCEEE7] bg-white p-6 shadow-[0_14px_34px_-18px_rgba(15,36,48,0.10)]">
                <div className="flex items-center justify-between border-b border-[#DCEEE7] pb-4">
                  <div>
                    <p className="text-sm font-bold text-[#0F2430]">
                      Conditional Logic Playbook
                    </p>
                    <p className="text-xs text-[#5C7270]">
                      Illustrative multi-condition setup tree
                    </p>
                  </div>
                  <span className="rounded-full bg-[#ECF8F3] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#118C77]">
                    Advanced Mode
                  </span>
                </div>

                <div className="mt-4 space-y-3">
                  {CONDITIONAL_LOGIC_PREVIEW.map((block) => (
                    <div
                      key={block.badge}
                      className="flex items-start gap-3 rounded-xl border border-[#DCEEE7] bg-[#F8FCFA] p-3.5"
                    >
                      <span
                        className={`landing-mono inline-flex h-7 w-14 shrink-0 items-center justify-center rounded-lg border text-[11px] font-bold ${block.badgeClass}`}
                      >
                        {block.badge}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#0F2430]">
                          {block.title}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#475E6B]">
                          {block.rule}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* P&L Analytics Demonstration */}
        <section
          id="analytics"
          className="border-t border-[#DCEEE7] bg-white/80 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <span className="inline-flex items-center rounded-full bg-[#DFF5EC] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#126E5B]">
                  P&amp;L &amp; DISCIPLINE ANALYTICS
                </span>
                <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0F2430] sm:text-4xl">
                  See exactly what following your plan is worth.
                </h2>
                <p className="mt-2 text-base text-[#475E6B]">
                  Compare rule-adherent trades against off-plan impulses alongside
                  drawdown, profit factor, and strategy-level performance.
                </p>
              </div>
              <span className="inline-flex self-start rounded-full border border-[#DCEEE7] bg-[#F8FCFA] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#475E6B]">
                Illustrative Example
              </span>
            </div>

            {/* Adherent vs Non-Adherent Comparison */}
            <div className="mt-8 grid gap-5 md:grid-cols-2">
              <div className="rounded-2xl border border-[#BEE0D4] bg-[#ECF8F3]/75 p-6">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#126E5B]">
                    100% Rule-Adherent Trades
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#118C77]">
                    62 Trades
                  </span>
                </div>
                <p className="mt-3 landing-mono text-3xl font-extrabold text-[#059669]">
                  +$18,450.00
                </p>
                <div className="mt-4 grid grid-cols-3 gap-3 border-t border-[#BEE0D4]/70 pt-4 text-xs">
                  <div>
                    <p className="text-[#5C7270]">Win Rate</p>
                    <p className="mt-0.5 landing-mono font-bold text-[#0F2430]">
                      68.4%
                    </p>
                  </div>
                  <div>
                    <p className="text-[#5C7270]">Profit Factor</p>
                    <p className="mt-0.5 landing-mono font-bold text-[#0F2430]">
                      2.42
                    </p>
                  </div>
                  <div>
                    <p className="text-[#5C7270]">Avg Trade</p>
                    <p className="mt-0.5 landing-mono font-bold text-[#059669]">
                      +$297.58
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-[#DCEEE7] bg-white p-6">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#B91C1C]">
                    Off-Plan / Rule-Broken Trades
                  </span>
                  <span className="rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-bold text-[#DC2626]">
                    14 Trades
                  </span>
                </div>
                <p className="mt-3 landing-mono text-3xl font-extrabold text-[#DC2626]">
                  -$3,630.00
                </p>
                <div className="mt-4 grid grid-cols-3 gap-3 border-t border-[#DCEEE7] pt-4 text-xs">
                  <div>
                    <p className="text-[#5C7270]">Win Rate</p>
                    <p className="mt-0.5 landing-mono font-bold text-[#0F2430]">
                      31.0%
                    </p>
                  </div>
                  <div>
                    <p className="text-[#5C7270]">Profit Factor</p>
                    <p className="mt-0.5 landing-mono font-bold text-[#0F2430]">
                      0.64
                    </p>
                  </div>
                  <div>
                    <p className="text-[#5C7270]">Avg Trade</p>
                    <p className="mt-0.5 landing-mono font-bold text-[#DC2626]">
                      -$259.29
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Key Summary Strip + Breakdown Table */}
            <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#DCEEE7] bg-[#F8FCFA] p-5">
                <div className="rounded-xl border border-[#DCEEE7] bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C7270]">
                    Profit Factor
                  </p>
                  <p className="mt-1 landing-mono text-2xl font-bold text-[#0F2430]">
                    2.18
                  </p>
                </div>
                <div className="rounded-xl border border-[#DCEEE7] bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C7270]">
                    Max Drawdown
                  </p>
                  <p className="mt-1 landing-mono text-2xl font-bold text-[#DC2626]">
                    $1,420
                  </p>
                </div>
                <div className="rounded-xl border border-[#DCEEE7] bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C7270]">
                    Realized Avg R:R
                  </p>
                  <p className="mt-1 landing-mono text-2xl font-bold text-[#118C77]">
                    1.94R
                  </p>
                </div>
                <div className="rounded-xl border border-[#DCEEE7] bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C7270]">
                    Expectancy
                  </p>
                  <p className="mt-1 landing-mono text-2xl font-bold text-[#059669]">
                    +$195
                  </p>
                </div>
              </div>

              <div className="min-w-0 overflow-x-auto rounded-2xl border border-[#DCEEE7] bg-white">
                <table className="w-full min-w-[460px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCEEE7] bg-[#F8FCFA] text-[11px] font-bold uppercase tracking-wider text-[#5C7270]">
                      <th className="px-4 py-3">Segment</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3 text-right">Trades</th>
                      <th className="px-4 py-3 text-right">Win %</th>
                      <th className="px-4 py-3 text-right">Adherence</th>
                      <th className="px-4 py-3 text-right">Net P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCEEE7]">
                    {ANALYTICS_BREAKDOWN_ROWS.map((row) => (
                      <tr key={row.name} className="hover:bg-[#F8FCFA]">
                        <td className="px-4 py-3 font-semibold text-[#0F2430]">
                          {row.name}
                        </td>
                        <td className="px-4 py-3 text-[#5C7270]">{row.category}</td>
                        <td className="px-4 py-3 text-right landing-mono text-[#0F2430]">
                          {row.trades}
                        </td>
                        <td className="px-4 py-3 text-right landing-mono text-[#0F2430]">
                          {row.winRate}
                        </td>
                        <td className="px-4 py-3 text-right landing-mono text-[#118C77]">
                          {row.adherence}
                        </td>
                        <td
                          className={`px-4 py-3 text-right landing-mono font-bold ${
                            row.positive ? 'text-[#059669]' : 'text-[#DC2626]'
                          }`}
                        >
                          {row.netPnl}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works (3 Steps) */}
        <section id="how-it-works" className="py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <span className="inline-flex items-center rounded-full bg-[#DFF5EC] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#126E5B]">
                HOW IT WORKS
              </span>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0F2430] sm:text-4xl">
                Three steps from setup rules to cleaner execution.
              </h2>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {HOW_IT_WORKS_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="rounded-2xl border border-[#DCEEE7] bg-white p-6 shadow-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#DFF5EC] text-[#118C77]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="landing-mono text-xs font-bold text-[#5C7270]">
                        STEP {item.step}
                      </span>
                    </div>
                    <h3 className="mt-4 text-lg font-bold text-[#0F2430]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#475E6B]">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Account & Privacy Information */}
        <section
          id="privacy"
          className="border-t border-[#DCEEE7] bg-white/80 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <span className="inline-flex items-center rounded-full bg-[#DFF5EC] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#126E5B]">
                ACCOUNT &amp; PRIVACY
              </span>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0F2430] sm:text-4xl">
                Built for private, row-isolated record keeping.
              </h2>
              <p className="mt-2 text-base text-[#475E6B]">
                Your strategies, trade history, and notes remain strictly private
                inside your authenticated Supabase workspace.
              </p>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {PRIVACY_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.title}
                    className="rounded-2xl border border-[#DCEEE7] bg-[#F8FCFA] p-6"
                  >
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-[#DCEEE7] text-[#118C77]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="mt-4 text-base font-bold text-[#0F2430]">
                      {pillar.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#475E6B]">
                      {pillar.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Registration CTA */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="rounded-3xl border border-[#BEE0D4] bg-white px-6 py-10 sm:px-10 sm:py-12 shadow-[0_24px_60px_-24px_rgba(17,140,119,0.22)]">
              <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
                <div className="max-w-xl">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#118C77]">
                    Start auditing your edge
                  </p>
                  <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0F2430] sm:text-4xl">
                    Create your free trading journal.
                  </h2>
                  <p className="mt-2 text-sm sm:text-base text-[#475E6B]">
                    Define your rules, grade every execution, and let real P&amp;L
                    data show what works.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <Link
                    href={isAuthenticated ? '/dashboard' : '/signup'}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#118C77] px-5 text-sm font-semibold text-white whitespace-nowrap shadow-sm transition hover:bg-[#0D7462]"
                  >
                    <span>
                      {isAuthenticated ? 'Open Dashboard' : 'Create Free Account'}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  {!isAuthenticated && (
                    <Link
                      href="/login"
                      className="inline-flex h-11 items-center rounded-xl border border-[#DCEEE7] bg-[#F8FCFA] px-5 text-sm font-semibold text-[#0F2430] whitespace-nowrap transition hover:border-[#BEE0D4] hover:bg-white"
                    >
                      Log In
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Professional Footer */}
      <footer className="border-t border-[#DCEEE7] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="flex flex-col gap-2">
            <Link href="/" className="inline-flex items-center self-start">
              <BrandLogo size="sm" variant="landing" />
            </Link>
            <p className="text-xs text-[#5C7270]">
              Private by default · RLS-isolated Supabase storage · Excel (.xlsx) export anytime
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#475E6B]"
          >
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="hover:text-[#0F2430] transition-colors"
              >
                {item.label}
              </a>
            ))}
            <Link
              href={isAuthenticated ? '/dashboard' : '/login'}
              className="font-semibold text-[#118C77] hover:text-[#0D7462] transition-colors"
            >
              {isAuthenticated ? 'Dashboard' : 'Log In'}
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
