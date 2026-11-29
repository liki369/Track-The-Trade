'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowRight, Volume2 } from 'lucide-react';

interface LandingIntroOverlayProps {
  onComplete: () => void;
}

export default function LandingIntroOverlay({
  onComplete,
}: LandingIntroOverlayProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [needsSoundTap, setNeedsSoundTap] = useState<boolean>(false);
  const [isExiting, setIsExiting] = useState<boolean>(false);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;

    async function startPlayback() {
      if (!video) return;
      try {
        video.currentTime = 0;
        video.muted = false;
        await video.play();
        if (!cancelled) {
          setIsMuted(false);
          setNeedsSoundTap(false);
        }
      } catch {
        if (cancelled) return;
        video.muted = true;
        setIsMuted(true);
        setNeedsSoundTap(true);
        video.play().catch(() => {});
      }
    }

    startPlayback();

    return () => {
      cancelled = true;
    };
  }, []);

  function triggerExit() {
    if (isExiting) return;
    setIsExiting(true);
    if (videoRef.current) {
      videoRef.current.pause();
    }
    window.setTimeout(() => {
      onComplete();
    }, 650);
  }

  function handleEnableSound() {
    const video = videoRef.current;
    if (!video) return;
    video.muted = false;
    setIsMuted(false);
    setNeedsSoundTap(false);
    video.play().catch(() => {});
  }

  return (
    <div
      role="dialog"
      aria-label="Track The Trade title reveal"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#1A4040] transition-all duration-700 ease-out ${
        isExiting
          ? 'opacity-0 -translate-y-4 pointer-events-none'
          : 'opacity-100 translate-y-0'
      }`}
    >
      {/* Full-viewport video reveal */}
      <video
        ref={videoRef}
        src="/hero-video.mp4"
        playsInline
        muted={isMuted}
        onEnded={triggerExit}
        className="absolute inset-0 h-full w-full object-contain"
      />

      {/* Centered Deep Teal Title Reveal Branding */}
      <div className="pointer-events-none relative z-10 flex flex-col items-center text-center px-6">
        <div className="mb-4 flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border border-[#E89B2D]/45 bg-[#1A4040]/90 shadow-2xl">
          <Image
            src="/logo.png"
            alt="Track The Trade T emblem"
            width={80}
            height={80}
            className="h-full w-full object-cover scale-125"
            priority
          />
        </div>
        <h2 className="text-2xl sm:text-4xl font-bold tracking-[0.22em] text-[#F2CE5B] drop-shadow">
          TRACK THE TRADE
        </h2>
        <p className="mt-2 font-mono text-xs sm:text-sm tracking-[0.3em] text-[#E89B2D]">
          ANALYZE. TRACK. TRADE.
        </p>
      </div>

      {/* Bottom-Right Controls */}
      <div className="absolute bottom-6 right-6 z-20 flex items-center gap-3">
        {needsSoundTap && (
          <button
            type="button"
            onClick={handleEnableSound}
            className="inline-flex items-center gap-2 rounded-full border border-[#E89B2D]/60 bg-[#143635]/95 px-4 py-2 text-xs font-semibold text-[#F2CE5B] shadow-lg backdrop-blur transition hover:bg-[#143635] cursor-pointer"
          >
            <Volume2 className="size-4" />
            <span>Tap for Music</span>
          </button>
        )}
        <button
          type="button"
          onClick={triggerExit}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/60 px-4 py-2 text-xs font-semibold text-white/95 backdrop-blur transition hover:border-[#E89B2D]/70 hover:text-[#F2CE5B] cursor-pointer"
        >
          <span>Skip Intro</span>
          <ArrowRight className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
