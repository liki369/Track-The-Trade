import Image from 'next/image';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  subtitle?: string;
  variant?: 'app' | 'landing';
}

export default function BrandLogo({
  size = 'md',
  showText = true,
  subtitle,
  variant = 'app',
}: BrandLogoProps) {
  const imgSize = size === 'sm' ? 30 : size === 'lg' ? 44 : 36;
  const wordmarkClass =
    variant === 'landing'
      ? 'text-[#0F2430]'
      : 'text-[var(--text-primary)]';
  const subtitleClass =
    variant === 'landing'
      ? 'text-[#5C7270]'
      : 'text-[var(--text-muted)]';

  return (
    <span className="inline-flex items-center gap-2.5 shrink-0">
      <span
        className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#EDCB5C]/50 bg-[#143635] shadow-sm"
        style={{ width: imgSize, height: imgSize }}
      >
        <Image
          src="/logo.png"
          alt="Track The Trade logo"
          width={imgSize}
          height={imgSize}
          className="h-full w-full object-cover scale-125"
          preload
        />
      </span>
      {showText && (
        <span className="flex flex-col leading-tight">
          <span
            className={`text-sm sm:text-base font-bold tracking-tight whitespace-nowrap ${wordmarkClass}`}
          >
            Track The Trade
          </span>
          {subtitle && (
            <span
              className={`text-[10px] font-mono uppercase tracking-wider whitespace-nowrap ${subtitleClass}`}
            >
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
