import type { LucideIcon } from 'lucide-react'
import { Footprints, Route, ShieldAlert, TriangleAlert, Video } from 'lucide-react'
import { DeltaBadge } from '@/components/controls'
import { formatNumber } from '@/lib/format'
import type { KpiMetric } from '@/lib/types'

const KPI_ICONS: Record<string, LucideIcon> = {
  videos: Video,
  near_miss: TriangleAlert,
  high_risk: ShieldAlert,
  pedestrian: Footprints,
  high_segments: Route,
}

function Sparkline({ values, id, tone }: { values: number[]; id: string; tone: string }) {
  if (values.length < 2) return null
  const width = 132
  const height = 40
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * width
    const y = height - 4 - ((value - min) / span) * (height - 10)
    return { x, y }
  })
  const line = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
  const area = `${points[0].x},${height} ${line} ${points[points.length - 1].x},${height}`
  const last = points[points.length - 1]

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-10 w-full"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={tone} stopOpacity="0.28" />
          <stop offset="100%" stopColor={tone} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill={`url(#spark-${id})`} />
      <polyline
        points={line}
        fill="none"
        stroke={tone}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={last.x} cy={last.y} r="2" fill={tone} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function KpiCard({ kpi, index }: { kpi: KpiMetric; index: number }) {
  const Icon = KPI_ICONS[kpi.id] ?? Video
  const isRiskMetric = kpi.positiveWhen === 'down'
  const sparkTone =
    kpi.direction === 'flat'
      ? '#22D3EE'
      : (kpi.direction === 'up') === (kpi.positiveWhen === 'up')
        ? '#10B981'
        : kpi.id === 'videos'
          ? '#22D3EE'
          : '#EF4444'

  return (
    <article
      className="surface group relative flex flex-col overflow-hidden rounded-xl border border-border p-4 transition-colors hover:border-primary/25"
      style={{ animationDelay: `${index * 45}ms` }}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-mono text-[10px] leading-relaxed tracking-[0.12em] text-muted-foreground uppercase">
          {kpi.label}
        </h3>
        <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-background/50 text-primary">
          <Icon className="size-3.5" aria-hidden />
        </span>
      </div>

      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="text-[30px] leading-none font-semibold tracking-tight tabular text-foreground">
          {formatNumber(kpi.value)}
        </span>
        {kpi.unit && <span className="text-xs text-muted-foreground">{kpi.unit}</span>}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <DeltaBadge
          deltaPct={kpi.deltaPct}
          positiveWhen={kpi.positiveWhen}
          suffix=""
        />
        <span className="font-mono text-[10px] text-muted-foreground tabular">
          prev {formatNumber(kpi.previous)}
        </span>
      </div>

      <div className="mt-2 -mx-1">
        <Sparkline values={kpi.spark} id={kpi.id} tone={sparkTone} />
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        {kpi.comparisonLabel}
        <span className="mx-1 text-muted-foreground/40">·</span>
        {isRiskMetric ? kpi.footnote : kpi.footnote}
      </p>
    </article>
  )
}

export function KpiCardSkeleton() {
  return (
    <div className="surface flex flex-col rounded-xl border border-border p-4">
      <div className="flex justify-between">
        <div className="h-3 w-28 animate-pulse rounded bg-muted" />
        <div className="size-7 animate-pulse rounded-md bg-muted" />
      </div>
      <div className="mt-4 h-8 w-20 animate-pulse rounded bg-muted" />
      <div className="mt-3 h-3 w-32 animate-pulse rounded bg-muted" />
      <div className="mt-4 h-10 w-full animate-pulse rounded bg-muted/70" />
      <div className="mt-3 h-3 w-full animate-pulse rounded bg-muted/60" />
    </div>
  )
}
