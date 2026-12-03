import Image from 'next/image';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  subtitle?: string;
}

export default function BrandLogo({
  size = 'md',
  showText = true,
  subtitle,
}: BrandLogoProps) {
  const imgSize = size === 'sm' ? 30 : size === 'lg' ? 44 : 36;

  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E89B2D]/45 bg-[#143635] shadow-sm"
        style={{ width: imgSize, height: imgSize }}
      >
        <Image
          src="/logo.png"
          alt="Track the Trade logo"
          width={imgSize}
          height={imgSize}
          className="h-full w-full object-cover scale-125"
          priority
        />
      </span>
      {showText && (
        <span className="flex flex-col leading-tight">
          <span className="text-sm sm:text-base font-bold tracking-tight">
            Track the Trade
          </span>
          {subtitle && (
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
