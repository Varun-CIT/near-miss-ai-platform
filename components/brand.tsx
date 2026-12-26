import { cn } from '@/lib/utils'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={cn('size-8 shrink-0', className)}
      role="img"
      aria-label="NearMiss AI"
    >
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#0B1420" stroke="rgba(34,211,238,0.35)" />
      <path d="M7.5 25.5 L13.5 8.5" stroke="#22D3EE" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M24.5 25.5 L18.5 8.5"
        stroke="#94A3B8"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.5"
      />
      <circle cx="16" cy="21" r="5.2" stroke="#22D3EE" strokeOpacity="0.35" strokeWidth="1" />
      <circle cx="16" cy="21" r="2.2" fill="#22D3EE" />
    </svg>
  )
}

export function BrandWordmark({
  compact = false,
  className,
}: {
  compact?: boolean
  className?: string
}) {
  if (compact) return <LogoMark className={className} />
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <LogoMark />
      <div className="flex flex-col leading-none">
        <span className="text-[15px] font-semibold tracking-tight text-foreground">
          NearMiss<span className="text-primary"> AI</span>
        </span>
        <span className="mt-1 font-mono text-[9px] tracking-[0.18em] text-muted-foreground uppercase">
          Road Safety Intelligence
        </span>
      </div>
    </div>
  )
}
