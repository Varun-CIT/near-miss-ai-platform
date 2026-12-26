'use client'

import type { LucideIcon } from 'lucide-react'
import { ArrowDownRight, ArrowUpRight, ChevronDown, Minus, RefreshCw, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { RISK_BG, RISK_BORDER, RISK_DOT, RISK_TEXT } from '@/lib/format'
import type { RiskLevel } from '@/lib/types'

export interface SelectOption<T extends string = string> {
  value: T
  label: string
}

export function SelectField<T extends string = string>({
  value,
  onChange,
  options,
  ariaLabel,
  icon: Icon,
  className,
  selectClassName,
}: {
  value: T
  onChange: (value: T) => void
  options: SelectOption<T>[]
  ariaLabel: string
  icon?: LucideIcon
  className?: string
  selectClassName?: string
}) {
  return (
    <div
      className={cn(
        'relative inline-flex h-9 items-center rounded-lg border border-border bg-card/80 text-sm transition-colors focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/20 hover:border-border/80',
        className,
      )}
    >
      {Icon && (
        <Icon className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" aria-hidden />
      )}
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className={cn(
          'h-full w-full cursor-pointer appearance-none rounded-lg bg-transparent pr-8 text-sm text-foreground outline-none',
          Icon ? 'pl-8' : 'pl-3',
          selectClassName,
        )}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} className="bg-popover text-popover-foreground">
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2.5 size-3.5 text-muted-foreground"
        aria-hidden
      />
    </div>
  )
}

export function RiskBadge({
  level,
  label,
  className,
  showDot = true,
}: {
  level: RiskLevel
  label?: string
  className?: string
  showDot?: boolean
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium tracking-[0.08em] uppercase',
        RISK_TEXT[level],
        RISK_BG[level],
        RISK_BORDER[level],
        className,
      )}
    >
      {showDot && (
        <span className={cn('size-1.5 rounded-full', RISK_DOT[level])} aria-hidden />
      )}
      {label ?? level}
    </span>
  )
}

export function DeltaBadge({
  deltaPct,
  positiveWhen,
  className,
  suffix = 'vs prev.',
}: {
  deltaPct: number
  positiveWhen: 'up' | 'down'
  className?: string
  suffix?: string
}) {
  const direction = deltaPct > 0.4 ? 'up' : deltaPct < -0.4 ? 'down' : 'flat'
  const isGood =
    direction === 'flat' ? null : direction === positiveWhen ? true : false
  const Icon = direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : Minus
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 font-mono text-[11px] tabular',
        isGood === true && 'text-risk-low',
        isGood === false && 'text-risk-high',
        isGood === null && 'text-muted-foreground',
        className,
      )}
    >
      <span className="inline-flex items-center gap-0.5">
        <Icon className="size-3" aria-hidden />
        {direction === 'flat' ? '0%' : `${Math.abs(deltaPct).toFixed(1)}%`}
      </span>
      <span className="font-sans text-muted-foreground">{suffix}</span>
    </span>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border px-6 py-10 text-center',
        className,
      )}
    >
      {Icon && (
        <span className="flex size-9 items-center justify-center rounded-lg border border-border bg-muted/60 text-muted-foreground">
          <Icon className="size-4" aria-hidden />
        </span>
      )}
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description && <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function ErrorState({
  message,
  onRetry,
  className,
}: {
  message: string
  onRetry?: () => void
  className?: string
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-start gap-3 rounded-xl border border-risk-high/25 bg-risk-high/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-risk-high" aria-hidden />
        <div>
          <p className="text-sm font-medium text-foreground">Signal interrupted</p>
          <p className="text-xs text-muted-foreground">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-ring"
        >
          <RefreshCw className="size-3.5" aria-hidden />
          Retry
        </button>
      )}
    </div>
  )
}

export function SkeletonBlock({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-muted/70', className)} />
}

export function SectionLabel({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return <span className={cn('eyebrow', className)}>{children}</span>
}
