'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChartColumn,
  Check,
  ClipboardCheck,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import BrandLogo from '@/components/BrandLogo';
import { ThemeToggle } from '@/components/ThemeProvider';

interface AuditRuleItem {
  id: string;
  label: string;
  followed: boolean;
}

const INITIAL_AUDIT_RULES: AuditRuleItem[] = [
  { id: 'zone-retest', label: 'Wait for 1H zone retest', followed: true },
  { id: 'hard-sl', label: 'Hard stop-loss placed', followed: true },
  { id: 'no-fomo', label: 'No FOMO entry', followed: true },
];

const ENTRY_PRICE = 2330.5;
const EXIT_PRICE = 2351.5;
const PNL_PER_OZ = EXIT_PRICE - ENTRY_PRICE; // +21.00

const FEATURES = [
  {
    index: '01',
    title: 'Custom strategy builder',
    description:
      'Write your entry, exit, and risk rules as a clear checklist shaped around the way you trade.',
    icon: BookOpen,
  },
  {
    index: '02',
    title: 'Rule-adherence trade audit',
    description:
      'Check each rule on every trade. Separate a disciplined loss from a mistake you can actually prevent.',
    icon: ClipboardCheck,
  },
  {
    index: '03',
    title: 'P&L checkup, kept personal',
    description:
      'Track net P&L, win rate, and disciplined versus off-plan results in your own private account.',
    icon: ChartColumn,
  },
];

const STEPS = [
  {
    step: 'STEP 01',
    title: 'Create your account',
    description: 'Set up a private journal around your trading profile.',
    icon: ShieldCheck,
    showArrow: true,
  },
  {
    step: 'STEP 02',
    title: 'Define your strategy',
    description:
      'Turn your setup into rules you can check, trade after trade.',
    icon: BookOpen,
    showArrow: true,
  },
  {
    step: 'STEP 03',
    title: 'Log trades and audit P&L',
    description:
      'Review the numbers alongside how well you followed your plan.',
    icon: ChartColumn,
    showArrow: false,
  },
];

interface LandingPageProps {
  isAuthenticated?: boolean;
}

export default function LandingPage({
  isAuthenticated = false,
}: LandingPageProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [videoEnded, setVideoEnded] = useState<boolean>(false);
  const [auditRules, setAuditRules] =
    useState<AuditRuleItem[]>(INITIAL_AUDIT_RULES);
  const [positionOz, setPositionOz] = useState<number>(20);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;

    async function startMobileSafePlayback() {
      if (!video) return;
      try {
        video.muted = true;
        await video.play();
        if (!cancelled) {
          setIsPaused(false);
        }
      } catch {
        if (!cancelled) {
          setIsPaused(true);
        }
      }
    }

    startMobileSafePlayback();

    return () => {
      cancelled = true;
    };
  }, []);

  function toggleAudio() {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !isMuted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    if (video.paused) {
      video.play().then(() => setIsPaused(false)).catch(() => {});
    }
  }

  function handlePlayVideo() {
    const video = videoRef.current;
    if (!video) return;
    video.muted = false;
    setIsMuted(false);
    video
      .play()
      .then(() => setIsPaused(false))
      .catch(() => {
        video.muted = true;
        setIsMuted(true);
        video.play().then(() => setIsPaused(false)).catch(() => {});
      });
  }

  function handleReplayVideo() {
    const video = videoRef.current;
    if (!video) return;
    setVideoEnded(false);
    setIsPaused(false);
    video.currentTime = 0;
    video.muted = isMuted;
    video.play().catch(() => {});
  }

  const followedCount = auditRules.filter((r) => r.followed).length;
  const adherenceScore = Math.round((followedCount / auditRules.length) * 100);
  const isFullAdherence = adherenceScore === 100;
  const netPnl = positionOz * PNL_PER_OZ;

  function toggleRule(id: string) {
    setAuditRules((prev) =>
      prev.map((rule) =>
        rule.id === id ? { ...rule, followed: !rule.followed } : rule
      )
    );
  }

  function adjustPosition(delta: number) {
    setPositionOz((prev) => Math.max(1, Math.min(200, prev + delta)));
  }

  return (
    <div className="landing-theme min-h-screen flex flex-col">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--lp-border)]/70 bg-[var(--lp-bg)]/85 backdrop-blur-xl">
        <div className="mx-auto flex min-h-16 w-full items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5 group">
            <BrandLogo size="md" />
          </Link>

          <nav
            aria-label="Main navigation"
            className="flex items-center gap-2 sm:gap-3"
          >
            <div className="hidden md:flex items-center gap-6 mr-3 text-sm text-[var(--lp-muted-fg)]">
              <a
                href="#features"
                className="hover:text-[var(--lp-fg)] transition-colors"
              >
                Features
              </a>
              <a
                href="#how-it-works"
                className="hover:text-[var(--lp-fg)] transition-colors"
              >
                How It Works
              </a>
            </div>

            <ThemeToggle />

            {isAuthenticated ? (
              <Link
                href="/dashboard"
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[var(--lp-primary)] px-4 text-sm font-semibold text-[var(--lp-primary-fg)] transition hover:brightness-110"
              >
                <span>Open Dashboard</span>
                <ArrowUpRight className="size-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex h-9 items-center rounded-md border border-[var(--lp-input)] bg-[var(--lp-bg)] px-3.5 text-sm font-medium text-[var(--lp-fg)] transition hover:bg-[var(--lp-secondary)]"
                >
                  Log In
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[var(--lp-primary)] px-3.5 text-sm font-semibold text-[var(--lp-primary-fg)] transition hover:brightness-110"
                >
                  <span>Sign Up</span>
                  <ArrowUpRight className="size-4" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* First Section: Title Reveal Video Banner */}
        <section className="relative w-full overflow-hidden border-b border-[var(--lp-border)]/60 bg-[#1A4040]">
          <video
            ref={videoRef}
            src="/hero-video.mp4"
            poster="/dashboard-banner.jpg"
            autoPlay
            playsInline
            preload="auto"
            muted={isMuted}
            onPlay={() => setIsPaused(false)}
            onEnded={() => setVideoEnded(true)}
            className="block w-full max-h-[82vh] object-cover bg-[#1A4040]"
          />

          <div className="absolute bottom-5 right-5 flex items-center gap-2.5">
            {isPaused && !videoEnded ? (
              <button
                type="button"
                onClick={handlePlayVideo}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E89B2D]/60 bg-[#143635]/95 px-4 py-2 text-xs font-semibold text-[#F2CE5B] shadow-lg backdrop-blur transition hover:bg-[#143635] cursor-pointer"
              >
                <Volume2 className="size-3.5" />
                <span>Play Video</span>
              </button>
            ) : videoEnded ? (
              <button
                type="button"
                onClick={handleReplayVideo}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E89B2D]/60 bg-[#143635]/95 px-4 py-2 text-xs font-semibold text-[#F2CE5B] shadow-lg backdrop-blur transition hover:bg-[#143635] cursor-pointer"
              >
                <RotateCcw className="size-3.5" />
                <span>Replay Video</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={toggleAudio}
                aria-label={
                  isMuted ? 'Unmute video music' : 'Mute video music'
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E89B2D]/60 bg-[#143635]/95 px-4 py-2 text-xs font-semibold text-[#F2CE5B] shadow-lg backdrop-blur transition hover:bg-[#143635] cursor-pointer"
              >
                {isMuted ? (
                  <>
                    <VolumeX className="size-3.5" />
                    <span>Tap for Music</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="size-3.5" />
                    <span>Music On</span>
                  </>
                )}
              </button>
            )}
          </div>
        </section>

        {/* Hero Section */}
        <section className="landing-hero relative isolate overflow-hidden border-b border-[var(--lp-border)]/50">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-12 lg:px-8 lg:py-24">
            {/* Left Copy */}
            <div className="space-y-6">
              <div
                className="entrance inline-flex items-center gap-2 rounded-full border border-[var(--lp-cyan)]/20 bg-[var(--lp-cyan)]/5 px-3 py-1.5 landing-mono text-[10px] uppercase tracking-wider text-[var(--lp-cyan)] sm:text-[11px]"
                style={{ animationDelay: '80ms' }}
              >
                <span className="size-1.5 rounded-full bg-[var(--lp-cyan)]" />
                <span>Strategy-first trading journal</span>
              </div>

              <h1
                className="entrance text-3xl font-semibold tracking-tight text-[var(--lp-fg)] sm:text-5xl xl:text-6xl leading-[1.08]"
                style={{ animationDelay: '170ms' }}
              >
                Stop guessing.
                <span className="mt-2 block text-[var(--lp-primary)]">
                  Audit every trade against your strategy.
                </span>
              </h1>

              <p
                className="entrance max-w-xl text-base leading-relaxed text-[var(--lp-muted-fg)] sm:text-lg"
                style={{ animationDelay: '260ms' }}
              >
                Build your rules, audit each trade, and see when your
                process—not the market—cost you.
              </p>

              <div
                className="entrance flex flex-wrap items-center gap-3 pt-1"
                style={{ animationDelay: '350ms' }}
              >
                <Link
                  href={isAuthenticated ? '/dashboard' : '/signup'}
                  className="inline-flex h-11 items-center gap-2 rounded-md bg-[var(--lp-primary)] px-5 text-sm font-semibold text-[var(--lp-primary-fg)] transition hover:brightness-110"
                >
                  <span>
                    {isAuthenticated ? 'Go to Dashboard' : 'Sign Up Free'}
                  </span>
                  <ArrowUpRight className="size-4" />
                </Link>
                {!isAuthenticated && (
                  <Link
                    href="/login"
                    className="inline-flex h-11 items-center rounded-md border border-[var(--lp-input)] bg-[var(--lp-bg)] px-5 text-sm font-medium text-[var(--lp-fg)] transition hover:bg-[var(--lp-secondary)]"
                  >
                    Log In
                  </Link>
                )}
              </div>

              <p
                className="entrance hidden sm:block landing-mono text-[11px] uppercase tracking-wider text-[var(--lp-muted-fg)] pt-1"
                style={{ animationDelay: '420ms' }}
              >
                YOUR RULES. YOUR JOURNAL. YOUR ACCOUNT.
              </p>
            </div>

            {/* Right Interactive Trade Audit Preview Card */}
            <div className="relative mx-auto w-full max-w-xl">
              <div
                aria-hidden="true"
                className="audit-card-glow pointer-events-none absolute -inset-6 -z-10 rounded-3xl blur-3xl"
              />

              <div className="audit-preview rounded-lg border border-[var(--lp-border)] bg-[var(--lp-card)]/95 p-4 sm:p-5">
                {/* Card Header */}
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--lp-border)]/70">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-md border border-[var(--lp-cyan)]/20 bg-[var(--lp-cyan)]/10 text-[var(--lp-cyan)]">
                      <Sparkles className="size-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[var(--lp-fg)]">
                        Trade audit
                      </p>
                      <p className="landing-mono text-[11px] text-[var(--lp-muted-fg)]">
                        LOG #0241 · TODAY 10:42
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--lp-primary)]/20 bg-[var(--lp-primary)]/10 px-2.5 py-1 landing-mono text-[10px] uppercase tracking-wider text-[var(--lp-primary)]">
                    <span className="size-1.5 rounded-full bg-[var(--lp-primary)]" />
                    LIVE LOG
                  </span>
                </div>

                {/* Instrument & P&L Row */}
                <div className="flex items-start justify-between gap-4 py-4">
                  <div>
                    <p className="landing-mono text-[10px] uppercase tracking-wider text-[var(--lp-muted-fg)]">
                      INSTRUMENT
                    </p>
                    <p className="mt-0.5 text-xl font-semibold text-[var(--lp-fg)]">
                      XAUUSD{' '}
                      <span className="text-base font-normal text-[var(--lp-muted-fg)]">
                        · Long
                      </span>
                    </p>
                    <p className="text-xs text-[var(--lp-muted-fg)]">
                      Gold · London session
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="landing-mono text-[10px] uppercase tracking-wider text-[var(--lp-muted-fg)]">
                      NET P&amp;L
                    </p>
                    <p className="mt-0.5 landing-mono text-xl font-semibold text-[var(--lp-primary)]">
                      +${netPnl.toFixed(2)}
                    </p>
                  </div>
                </div>

                {/* 3-Column Stats Strip */}
                <div className="grid grid-cols-3 divide-x divide-[var(--lp-border)] rounded-md border border-[var(--lp-border)]/80 bg-[var(--lp-bg)]/60 py-3">
                  <div className="px-3">
                    <p className="landing-mono text-[10px] uppercase tracking-wider text-[var(--lp-muted-fg)]">
                      ENTRY
                    </p>
                    <p className="mt-0.5 landing-mono text-sm font-medium text-[var(--lp-fg)]">
                      2,330.50
                    </p>
                  </div>
                  <div className="px-3">
                    <p className="landing-mono text-[10px] uppercase tracking-wider text-[var(--lp-muted-fg)]">
                      EXIT
                    </p>
                    <p className="mt-0.5 landing-mono text-sm font-medium text-[var(--lp-fg)]">
                      2,351.50
                    </p>
                  </div>
                  <div className="px-3">
                    <p className="landing-mono text-[10px] uppercase tracking-wider text-[var(--lp-muted-fg)]">
                      POSITION
                    </p>
                    <p className="mt-0.5 landing-mono text-sm font-medium text-[var(--lp-fg)]">
                      {positionOz} oz
                    </p>
                  </div>
                </div>

                {/* Strategy Checklist */}
                <div className="mt-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="landing-mono text-[10px] uppercase tracking-wider text-[var(--lp-muted-fg)]">
                        STRATEGY CHECKLIST
                      </span>
                      <span className="text-xs font-medium text-[var(--lp-fg)]">
                        London pullback setup
                      </span>
                    </div>

                    <span
                      className={`rounded-full border px-2.5 py-0.5 landing-mono text-[10px] uppercase tracking-wider ${
                        isFullAdherence
                          ? 'border-[var(--lp-primary)]/25 bg-[var(--lp-primary)]/10 text-[var(--lp-primary)]'
                          : 'border-[var(--lp-rose)]/30 bg-[var(--lp-rose)]/10 text-[var(--lp-rose)]'
                      }`}
                    >
                      {isFullAdherence ? '100% RULE ADHERENCE' : 'RULE BROKEN'}
                    </span>
                  </div>

                  <div className="divide-y divide-[var(--lp-border)]/70 rounded-md border border-[var(--lp-border)]/80 bg-[var(--lp-bg)]/50 px-3">
                    {auditRules.map((rule) => (
                      <button
                        key={rule.id}
                        type="button"
                        aria-pressed={rule.followed}
                        onClick={() => toggleRule(rule.id)}
                        className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition hover:opacity-90 cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <span
                            className={`flex size-5 items-center justify-center rounded border transition ${
                              rule.followed
                                ? 'border-[var(--lp-primary)]/40 bg-[var(--lp-primary)]/15 text-[var(--lp-primary)]'
                                : 'border-[var(--lp-rose)]/40 bg-[var(--lp-rose)]/10 text-transparent'
                            }`}
                          >
                            <Check className="size-3.5" />
                          </span>
                          <span className="text-sm text-[var(--lp-fg)]">
                            {rule.label}
                          </span>
                        </span>

                        <span
                          className={`landing-mono text-[10px] uppercase tracking-wider ${
                            rule.followed
                              ? 'text-[var(--lp-primary)]'
                              : 'text-[var(--lp-rose)]'
                          }`}
                        >
                          {rule.followed ? 'VERIFIED' : 'REVIEW'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Card Footer: Adherence Bar + Stepper */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[var(--lp-border)]/70">
                  <div className="flex-1 min-w-[180px] space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--lp-muted-fg)]">
                        Adherence score
                      </span>
                      <span
                        className={`landing-mono font-semibold ${
                          isFullAdherence
                            ? 'text-[var(--lp-primary)]'
                            : 'text-[var(--lp-rose)]'
                        }`}
                      >
                        {adherenceScore}%
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-valuenow={adherenceScore}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--lp-secondary)]"
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isFullAdherence
                            ? 'bg-[var(--lp-primary)]'
                            : 'bg-[var(--lp-rose)]'
                        }`}
                        style={{ width: `${adherenceScore}%` }}
                      />
                    </div>
                  </div>

                  <div className="inline-flex items-center rounded-md border border-[var(--lp-border)] bg-[var(--lp-bg)]/80">
                    <button
                      type="button"
                      aria-label="Decrease position size"
                      onClick={() => adjustPosition(-1)}
                      className="flex h-8 w-8 items-center justify-center text-[var(--lp-muted-fg)] hover:text-[var(--lp-fg)] transition cursor-pointer"
                    >
                      <Minus className="size-3.5" />
                    </button>
                    <span className="px-2.5 landing-mono text-xs text-[var(--lp-fg)]">
                      {positionOz} oz
                    </span>
                    <button
                      type="button"
                      aria-label="Increase position size"
                      onClick={() => adjustPosition(1)}
                      className="flex h-8 w-8 items-center justify-center text-[var(--lp-muted-fg)] hover:text-[var(--lp-fg)] transition cursor-pointer"
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <p className="mt-3 hidden sm:block text-center landing-mono text-[10px] uppercase tracking-widest text-[var(--lp-muted-fg)]/80">
                Discipline is measurable.
              </p>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="py-16 sm:py-20 lg:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="landing-mono text-xs uppercase tracking-wider text-[var(--lp-cyan)]">
                A clearer read on your process
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--lp-fg)] sm:text-4xl">
                Trade the plan. Learn from the numbers.
              </h2>
              <p className="mt-3 text-base leading-7 text-[var(--lp-muted-fg)]">
                One place to define what a good trade looks like, then check
                whether you followed through.
              </p>
            </div>

            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.index}
                    className="group rounded-lg border border-[var(--lp-border)] bg-[var(--lp-card)]/55 p-5 sm:p-6 transition duration-200 hover:-translate-y-1 hover:border-[var(--lp-primary)]/40 hover:bg-[var(--lp-card)]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex size-10 items-center justify-center rounded-md border border-[var(--lp-cyan)]/20 bg-[var(--lp-cyan)]/10 text-[var(--lp-cyan)] transition group-hover:border-[var(--lp-primary)]/25 group-hover:bg-[var(--lp-primary)]/10 group-hover:text-[var(--lp-primary)]">
                        <Icon className="size-5" />
                      </span>
                      <span className="landing-mono text-xs text-[var(--lp-muted-fg)]">
                        {feature.index}
                      </span>
                    </div>
                    <h3 className="mt-5 text-lg font-semibold text-[var(--lp-fg)]">
                      {feature.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--lp-muted-fg)]">
                      {feature.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section
          id="how-it-works"
          className="border-y border-[var(--lp-border)]/70 bg-[var(--lp-card)]/20 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="landing-mono text-xs uppercase tracking-wider text-[var(--lp-cyan)]">
                  How it works
                </p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--lp-fg)] sm:text-4xl">
                  A simple loop. Better feedback.
                </h2>
              </div>
              <p className="max-w-md text-sm text-[var(--lp-muted-fg)]">
                Turn each trade into useful information about the strategy you
                actually followed.
              </p>
            </div>

            <div className="mt-10 grid divide-y divide-[var(--lp-border)] md:grid-cols-3 md:divide-x md:divide-y-0">
              {STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="py-6 first:pt-0 last:pb-0 md:px-6 md:py-2 md:first:pl-0 md:last:pr-0 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="flex size-10 items-center justify-center rounded-md bg-[var(--lp-secondary)] text-[var(--lp-cyan)]">
                          <Icon className="size-5" />
                        </span>
                        <span className="landing-mono text-xs text-[var(--lp-muted-fg)]">
                          {item.step}
                        </span>
                      </div>
                      <h3 className="mt-5 text-lg font-semibold text-[var(--lp-fg)]">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[var(--lp-muted-fg)]">
                        {item.description}
                      </p>
                    </div>
                    {item.showArrow && (
                      <div className="mt-5 hidden md:block text-[var(--lp-primary)]/70">
                        <ArrowRight className="size-4" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom CTA Banner */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-lg border border-[var(--lp-primary)]/20 bg-[var(--lp-card)] px-6 py-9 sm:px-10 sm:py-12">
              <div
                aria-hidden="true"
                className="cta-glow pointer-events-none absolute inset-y-0 right-0 w-2/3"
              />
              <div className="relative grid gap-8 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                <div>
                  <p className="landing-mono text-xs uppercase tracking-wider text-[var(--lp-primary)]">
                    Make your next trade count twice
                  </p>
                  <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--lp-fg)] sm:text-4xl">
                    Create your free account.
                  </h2>
                  <p className="mt-2 text-sm text-[var(--lp-muted-fg)] sm:text-base">
                    Start with your rules. Build a journal that helps you stick
                    to them.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href={isAuthenticated ? '/dashboard' : '/signup'}
                    className="inline-flex h-11 items-center gap-2 rounded-md bg-[var(--lp-primary)] px-5 text-sm font-semibold text-[var(--lp-primary-fg)] transition hover:brightness-110"
                  >
                    <span>
                      {isAuthenticated
                        ? 'Open Your Dashboard'
                        : 'Create Your Free Account'}
                    </span>
                    <ArrowUpRight className="size-4" />
                  </Link>
                  {!isAuthenticated && (
                    <Link
                      href="/login"
                      className="inline-flex h-11 items-center rounded-md border border-[var(--lp-input)] bg-[var(--lp-bg)] px-5 text-sm font-medium text-[var(--lp-fg)] transition hover:bg-[var(--lp-secondary)]"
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

      {/* Footer */}
      <footer className="border-t border-[var(--lp-border)]/70">
        <div className="mx-auto flex w-full flex-col gap-3 px-4 py-6 text-xs text-[var(--lp-muted-fg)] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-[var(--lp-fg)] font-medium"
          >
            <BrandLogo size="sm" />
          </Link>
          <div className="flex items-center gap-4">
            <p>Trade with a plan. Review with clarity.</p>
            <button
              type="button"
              onClick={handleReplayVideo}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--lp-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--lp-muted-fg)] hover:border-[var(--lp-primary)] hover:text-[var(--lp-fg)] transition cursor-pointer"
            >
              <RotateCcw className="size-3" />
              <span>Replay Video</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
