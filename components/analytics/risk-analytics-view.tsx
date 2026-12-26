'use client'

import { useMemo, useState } from 'react'
import useSWR from 'swr'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ChartColumnBig,
  CircleCheckBig,
  Info,
  Lightbulb,
  ShieldAlert,
  TriangleAlert,
} from 'lucide-react'
import { useFilters } from '@/components/app-providers'
import { ErrorState, RiskBadge, SkeletonBlock } from '@/components/controls'
import { FilterControls } from '@/components/filter-controls'
import { Panel, PanelHeader } from '@/components/panel'
import { RiskDonut } from '@/components/dashboard/risk-donut'
import { ChartTooltip } from '@/components/charts/chart-tooltip'
import { apiPaths } from '@/lib/api'
import { AXIS_TICK, AXIS_TICK_SM, CHART } from '@/lib/chart'
import { formatNumber, formatSeconds } from '@/lib/format'
import type { RiskAnalyticsResponse } from '@/lib/types'
import { cn } from '@/lib/utils'

const TONE_STYLE = {
  info: { icon: Info, className: 'border-primary/25 bg-primary/[0.05]', iconClass: 'text-primary' },
  warning: { icon: TriangleAlert, className: 'border-risk-medium/25 bg-risk-medium/[0.05]', iconClass: 'text-risk-medium' },
  critical: { icon: ShieldAlert, className: 'border-risk-high/25 bg-risk-high/[0.05]', iconClass: 'text-risk-high' },
  positive: { icon: CircleCheckBig, className: 'border-risk-low/25 bg-risk-low/[0.05]', iconClass: 'text-risk-low' },
} as const

const SEGMENT_ORDER_KEY = 'riskScore'

export function RiskAnalyticsView() {
  const { filters, region, rangeLabel } = useFilters()
  const { data, error, isLoading, isValidating, mutate } = useSWR<RiskAnalyticsResponse>(
    apiPaths.analytics(filters),
  )
  const [showAllSegments, setShowAllSegments] = useState(false)

  const severityData = useMemo(
    () =>
      data
        ? data.severity.map((entry) => ({
            key: entry.level,
            label: entry.label,
            value: entry.count,
            share: entry.share,
          }))
        : [],
    [data],
  )

  const timeOfDayData = useMemo(
    () =>
      data
        ? data.timeOfDay.map((bucket) => ({
            ...bucket,
            other: Math.max(0, bucket.total - bucket.high),
          }))
        : [],
    [data],
  )

  const segments = useMemo(() => {
    if (!data) return []
    const list = data.segmentComparison
      .slice()
      .sort((a, b) => b[SEGMENT_ORDER_KEY] - a[SEGMENT_ORDER_KEY] || b.nearMisses - a.nearMisses)
    return showAllSegments ? list : list.slice(0, 7)
  }, [data, showAllSegments])

  const maxNearMiss = useMemo(
    () => Math.max(1, ...(data?.segmentComparison.map((row) => row.nearMisses) ?? [1])),
    [data],
  )

  const ttcCallout = useMemo(() => {
    if (!data || data.ttcDistribution.length === 0) return null
    const peak = data.ttcDistribution.reduce((best, bucket) =>
      bucket.high > best.high ? bucket : best,
    )
    const highTotal = data.severity.find((entry) => entry.level === 'high')?.count ?? 0
    if (highTotal === 0) {
      return 'No high-risk events were classified in this selection, so TTC alone does not identify a dominant bucket.'
    }
    const share = Math.round((peak.high / highTotal) * 100)
    return `Most high-risk events in this sample fall in the ${peak.bucket} TTC bucket — ${peak.high} of ${highTotal} high-risk events (${share}%). Lower TTC values leave less time for either road user to react.`
  }, [data])

  return (
    <div className="mx-auto w-full max-w-[1560px] px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <span className="eyebrow">Intelligence</span>
          <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Risk Analytics
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground text-pretty">
            Explore conflict frequency, severity, TTC distribution, corridor comparisons and
            time-of-day patterns across {region.name.toLowerCase()} · {rangeLabel.toLowerCase()}.
          </p>
        </div>
        <FilterControls />
      </header>

      {error && (
        <ErrorState
          className="mt-5"
          message={error instanceof Error ? error.message : 'Unable to load risk analytics.'}
          onRetry={() => mutate()}
        />
      )}

      {!data && isLoading && (
        <div className="mt-6 flex flex-col gap-4" aria-busy="true">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <SkeletonBlock key={index} className="h-28" />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-12">
            <SkeletonBlock className="h-[330px] lg:col-span-8" />
            <SkeletonBlock className="h-[330px] lg:col-span-4" />
          </div>
          <div className="grid gap-4 lg:grid-cols-12">
            <SkeletonBlock className="h-[300px] lg:col-span-6" />
            <SkeletonBlock className="h-[300px] lg:col-span-6" />
          </div>
        </div>
      )}

      {data && (
        <div className={cn('flex flex-col gap-4 transition-opacity', isValidating && 'opacity-80')}>
          <section aria-label="Analytical insights" className="mt-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lightbulb className="size-4 text-primary" aria-hidden />
                <h2 className="text-sm font-medium text-foreground">Analytical Insights</h2>
              </div>
              <span className="font-mono text-[10px] text-muted-foreground">
                derived from {formatNumber(data.sampleSize)} sample events
              </span>
            </div>
            {data.insights.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-border px-4 py-5 text-xs text-muted-foreground">
                No insights can be derived — the selected window has no flagged sample events.
              </p>
            ) : (
              <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {data.insights.map((insight, index) => {
                  const tone = TONE_STYLE[insight.tone]
                  const Icon = tone.icon
                  return (
                    <article
                      key={insight.id}
                      className={cn(
                        'rounded-xl border p-4',
                        tone.className,
                        index === 0 && 'md:col-span-2 xl:col-span-1',
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <Icon className={cn('mt-0.5 size-4 shrink-0', tone.iconClass)} aria-hidden />
                        <div>
                          <h3 className="text-sm leading-snug font-medium text-foreground">
                            {insight.title}
                          </h3>
                          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground text-pretty">
                            {insight.body}
                          </p>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>

          <div className="grid gap-4 lg:grid-cols-12">
            <Panel className="min-w-0 lg:col-span-8">
              <PanelHeader
                title="Near-Miss Frequency Over Time"
                description={data.frequency.length > 40 || data.rangeKey === '90d' ? 'Weekly flagged events by risk tier' : 'Daily flagged events by risk tier'}
                actions={
                  <div className="hidden items-center gap-3 text-[11px] text-muted-foreground sm:flex">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-sm bg-primary/50" aria-hidden /> All flagged
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-0.5 w-3 rounded bg-risk-high" aria-hidden /> High risk
                    </span>
                  </div>
                }
              />
              <div className="px-3 pt-5 pb-3 sm:px-4">
                <div className="h-[270px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data.frequency} margin={{ top: 8, right: 10, left: -14, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke={CHART.grid} />
                      <XAxis
                        dataKey="label"
                        tickLine={false}
                        axisLine={false}
                        tick={AXIS_TICK}
                        minTickGap={26}
                        interval="preserveStartEnd"
                      />
                      <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={AXIS_TICK} width={40} />
                      <Tooltip
                        content={<ChartTooltip />}
                        cursor={{ fill: 'rgba(148,163,184,0.06)', stroke: CHART.cursor }}
                      />
                      <Bar
                        dataKey="total"
                        name="All flagged"
                        fill={CHART.signal}
                        fillOpacity={0.32}
                        radius={[3, 3, 0, 0]}
                        maxBarSize={26}
                      />
                      <Line
                        type="monotone"
                        dataKey="high"
                        name="High risk"
                        stroke={CHART.high}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 3.5, strokeWidth: 0, fill: CHART.high }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </Panel>

            <div className="min-w-0 lg:col-span-4">
              <RiskDonut data={severityData} />
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <Panel className="min-w-0 lg:col-span-6">
              <PanelHeader
                title="TTC Distribution"
                description="Flagged events by predicted time-to-collision at the conflict point"
                actions={
                  <span className="hidden items-center gap-3 text-[11px] text-muted-foreground sm:flex">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-sm bg-primary/40" aria-hidden /> All
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-sm bg-risk-high" aria-hidden /> High risk
                    </span>
                  </span>
                }
              />
              <div className="px-3 pt-5 pb-3 sm:px-4">
                <div className="h-[248px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.ttcDistribution} margin={{ top: 8, right: 8, left: -14, bottom: 0 }} barGap={2}>
                      <CartesianGrid vertical={false} stroke={CHART.grid} />
                      <XAxis dataKey="bucket" tickLine={false} axisLine={false} tick={AXIS_TICK_SM} interval={0} />
                      <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={AXIS_TICK} width={40} />
                      <Tooltip
                        content={<ChartTooltip />}
                        cursor={{ fill: 'rgba(148,163,184,0.06)' }}
                      />
                      <Bar dataKey="count" name="All flagged" fill={CHART.signal} fillOpacity={0.36} radius={[3, 3, 0, 0]} maxBarSize={20} />
                      <Bar dataKey="high" name="High risk" fill={CHART.high} fillOpacity={0.9} radius={[3, 3, 0, 0]} maxBarSize={20} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-2 px-1 text-[11px] leading-relaxed text-muted-foreground">{ttcCallout}</p>
              </div>
            </Panel>

            <Panel className="min-w-0 lg:col-span-6">
              <PanelHeader
                title="Conflict Type Trends"
                description="Pedestrian vs two-wheeler vs vehicle–vehicle interactions over time"
                actions={
                  <div className="hidden flex-wrap items-center gap-3 text-[11px] text-muted-foreground lg:flex">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-0.5 w-3 rounded bg-primary" aria-hidden /> Pedestrian
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-0.5 w-3 rounded bg-risk-medium" aria-hidden /> Two-wheeler
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-0.5 w-3 rounded bg-slate-400" aria-hidden /> Vehicle–vehicle
                    </span>
                  </div>
                }
              />
              <div className="px-3 pt-5 pb-3 sm:px-4">
                <div className="h-[248px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.conflictTrend} margin={{ top: 8, right: 10, left: -14, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke={CHART.grid} />
                      <XAxis
                        dataKey="label"
                        tickLine={false}
                        axisLine={false}
                        tick={AXIS_TICK}
                        minTickGap={22}
                        interval="preserveStartEnd"
                      />
                      <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={AXIS_TICK} width={40} />
                      <Tooltip content={<ChartTooltip />} cursor={{ stroke: CHART.cursor }} />
                      <Line
                        type="monotone"
                        dataKey="pedestrian"
                        name="Pedestrian conflicts"
                        stroke={CHART.signal}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 3.5, strokeWidth: 0 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="twoWheeler"
                        name="Two-wheeler–vehicle"
                        stroke={CHART.medium}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 3.5, strokeWidth: 0 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="vehicleVehicle"
                        name="Vehicle–vehicle"
                        stroke="#94a3b8"
                        strokeWidth={1.8}
                        dot={false}
                        activeDot={{ r: 3.5, strokeWidth: 0 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-2 px-1 text-[11px] text-muted-foreground">
                  Shows how the mix of conflict types shifts across the selected window.
                </p>
              </div>
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <Panel className="min-w-0 lg:col-span-6">
              <PanelHeader
                title="Road Segment Comparison"
                description="Corridors ranked by composite risk score"
                actions={
                  data.segmentComparison.length > 7 ? (
                    <button
                      type="button"
                      onClick={() => setShowAllSegments((value) => !value)}
                      className="text-[11px] text-primary transition-opacity hover:opacity-80 focus-ring"
                    >
                      {showAllSegments ? 'Show top 7' : `Show all ${data.segmentComparison.length}`}
                    </button>
                  ) : undefined
                }
              />
              <div className="flex flex-col gap-3.5 px-4 py-4 sm:px-5">
                {segments.map((segment) => (
                  <div key={segment.segmentId}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="flex min-w-0 items-baseline gap-2">
                        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">{segment.code}</span>
                        <span className="truncate text-xs font-medium text-foreground">{segment.name}</span>
                      </span>
                      <span className="flex shrink-0 items-baseline gap-2 font-mono text-[11px] tabular">
                        <span className="text-foreground">{segment.nearMisses} ev</span>
                        <span className="text-muted-foreground">TTC {formatSeconds(segment.avgTtc)}</span>
                        <span
                          className={cn(
                            'w-7 text-right font-medium',
                            segment.riskScore >= 68
                              ? 'text-risk-high'
                              : segment.riskScore >= 40
                                ? 'text-risk-medium'
                                : 'text-risk-low',
                          )}
                        >
                          {segment.riskScore}
                        </span>
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted/80">
                        <div
                          className={cn(
                            'h-full rounded-full transition-[width] duration-500',
                            segment.riskScore >= 68
                              ? 'bg-risk-high'
                              : segment.riskScore >= 40
                                ? 'bg-risk-medium'
                                : 'bg-risk-low',
                          )}
                          style={{ width: `${Math.max(4, (segment.nearMisses / maxNearMiss) * 100)}%` }}
                        />
                      </div>
                      <span className="w-24 shrink-0 text-right font-mono text-[10px] whitespace-nowrap text-muted-foreground">
                        {segment.highRisk} high · {segment.nearMisses} ev
                      </span>
                    </div>
                  </div>
                ))}
                {segments.length === 0 && (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No corridor activity in this selection.
                  </p>
                )}
                <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <ChartColumnBig className="size-3.5" aria-hidden />
                  Bar length = event volume · colour = segment risk tier · score on right.
                </p>
              </div>
            </Panel>

            <Panel className="min-w-0 lg:col-span-6">
              <PanelHeader
                title="Time-of-Day Risk Patterns"
                description="Flagged events by two-hour monitoring bucket"
                actions={
                  <span className="hidden items-center gap-3 text-[11px] text-muted-foreground sm:flex">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-sm bg-risk-high" aria-hidden /> High risk
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2 rounded-sm bg-primary/40" aria-hidden /> Medium / low
                    </span>
                  </span>
                }
              />
              <div className="px-3 pt-5 pb-3 sm:px-4">
                <div className="h-[248px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={timeOfDayData} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke={CHART.grid} />
                      <XAxis dataKey="hour" tickLine={false} axisLine={false} tick={AXIS_TICK_SM} interval={0} angle={-35} textAnchor="end" height={46} />
                      <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={AXIS_TICK} width={40} />
                      <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(148,163,184,0.06)' }} />
                      <Bar dataKey="other" name="Medium / low risk" stackId="a" fill={CHART.signal} fillOpacity={0.34} radius={[0, 0, 0, 0]} maxBarSize={24} />
                      <Bar dataKey="high" name="High risk" stackId="a" fill={CHART.high} fillOpacity={0.9} radius={[3, 3, 0, 0]} maxBarSize={24} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-2 px-1 text-[11px] text-muted-foreground">
                  Insight text above calls out the peak monitoring window and pedestrian evening
                  concentration for this selection. All times are IST.
                </p>
              </div>
            </Panel>
          </div>

          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground/80">
            Sample dataset · {formatNumber(data.sampleSize)} events in the {rangeLabel.toLowerCase()} window.
            Insights are computed from the displayed sample data and do not describe verified road
            conditions.
          </p>
        </div>
      )}
    </div>
  )
}
