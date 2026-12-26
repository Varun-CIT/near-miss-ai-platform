'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { Activity, Database, Radio } from 'lucide-react'
import { useFilters } from '@/components/app-providers'
import { ErrorState, SkeletonBlock } from '@/components/controls'
import { FilterControls } from '@/components/filter-controls'
import { HighRiskLocations } from '@/components/dashboard/high-risk-locations'
import { KpiCard, KpiCardSkeleton } from '@/components/dashboard/kpi-card'
import { RecentCriticalEvents } from '@/components/dashboard/recent-critical-events'
import { RiskDonut } from '@/components/dashboard/risk-donut'
import { TrendPanel } from '@/components/dashboard/trend-panel'
import { UserDistribution } from '@/components/dashboard/user-distribution'
import { EventDetailSheet } from '@/components/events/event-detail-sheet'
import { Panel } from '@/components/panel'
import { apiPaths } from '@/lib/api'
import { formatDateTime, formatRelative } from '@/lib/format'
import type { DashboardOverview } from '@/lib/types'

export function DashboardView() {
  const router = useRouter()
  const { filters, region, rangeLabel } = useFilters()
  const [selectedEvent, setSelectedEvent] = useState<string | null>(null)
  const { data, error, isLoading, mutate } = useSWR<DashboardOverview>(apiPaths.overview(filters))

  return (
    <div className="pb-10">
      <header className="relative overflow-hidden border-b border-border">
        <div
          className="hairline-grid pointer-events-none absolute inset-0 opacity-70 [mask-image:linear-gradient(to_bottom,black,transparent)]"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -top-32 right-0 h-72 w-[560px] bg-[radial-gradient(ellipse_at_top,rgba(34,211,238,0.13),transparent_65%)]"
          aria-hidden
        />
        <div className="relative mx-auto w-full max-w-[1560px] px-4 pt-7 pb-6 sm:px-6 lg:px-8 lg:pt-9">
          <div className="flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-risk-low/25 bg-risk-low/[0.07] px-2 py-1 font-mono text-[10px] tracking-[0.1em] text-risk-low uppercase">
                  <span className="size-1.5 animate-pulse-dot rounded-full bg-risk-low" aria-hidden />
                  Live monitoring
                </span>
                <span className="eyebrow">{region.name}</span>
                <span className="hidden font-mono text-[10px] text-muted-foreground/70 sm:inline">
                  {region.center[0].toFixed(2)}°N · {region.center[1].toFixed(2)}°E
                </span>
              </div>

              <h1 className="mt-4 text-3xl leading-[1.08] font-semibold tracking-tight text-foreground text-balance sm:text-4xl lg:text-[42px]">
                Road Safety Intelligence
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground text-pretty sm:text-[15px]">
                Monitor dangerous interactions. Identify emerging risks. Make roads safer.
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Activity className="size-3.5 text-primary" aria-hidden />
                  {isLoading || !data ? 'Syncing analysis…' : `${data.monitoredCameras} camera locations reporting`}
                </span>
                <span>
                  Last analysis:{' '}
                  {data ? `${formatDateTime(data.lastAnalysisAt)} IST` : '—'}
                </span>
                {data && (
                  <span className="text-muted-foreground/80">
                    {formatRelative(data.lastAnalysisAt)}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2.5 lg:items-end">
              <span className="eyebrow">Monitoring scope</span>
              <FilterControls />
              <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Database className="size-3" aria-hidden />
                Demonstration dataset · {rangeLabel.toLowerCase()}
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1560px] px-4 pt-5 sm:px-6 lg:px-8">
        {error && (
          <ErrorState
            className="mb-5"
            message={error instanceof Error ? error.message : 'Unable to load the dashboard overview.'}
            onRetry={() => mutate()}
          />
        )}

        {!data && isLoading && (
          <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading dashboard">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {Array.from({ length: 5 }).map((_, index) => (
                <KpiCardSkeleton key={index} />
              ))}
            </div>
            <div className="grid gap-4 lg:grid-cols-12">
              <SkeletonBlock className="h-[340px] lg:col-span-8" />
              <SkeletonBlock className="h-[340px] lg:col-span-4" />
            </div>
            <div className="grid gap-4 lg:grid-cols-12">
              <SkeletonBlock className="h-[280px] lg:col-span-4" />
              <SkeletonBlock className="h-[280px] lg:col-span-8" />
            </div>
          </div>
        )}

        {data && (
          <>
            <section aria-label="Key performance indicators" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {data.kpis.map((kpi, index) => (
                <KpiCard key={kpi.id} kpi={kpi} index={index} />
              ))}
            </section>

            <div className="mt-4 grid gap-4 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-8">
                <TrendPanel data={data.trend} />
              </div>
              <div className="min-w-0 lg:col-span-4">
                <RiskDonut data={data.riskDistribution} />
              </div>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-4">
                <UserDistribution data={data.userDistribution} />
              </div>
              <div className="min-w-0 lg:col-span-8">
                <RecentCriticalEvents
                  events={data.recentCritical}
                  onSelect={setSelectedEvent}
                  onViewAll={() => router.push('/events')}
                />
              </div>
            </div>

            <div className="mt-4">
              <HighRiskLocations
                locations={data.highRiskLocations}
                onOpenMap={(segmentId) => router.push(`/map?segment=${segmentId}`)}
              />
            </div>

            <Panel className="mt-4 flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-primary/25 bg-primary/10 text-primary">
                  <Radio className="size-3.5" aria-hidden />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    We don&apos;t wait for accidents to happen.
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    NearMiss AI surfaces dangerous interactions before they become tragedies — every figure on this
                    page is generated demonstration data, not a verified field measurement.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => router.push('/live')}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary focus-ring"
              >
                <Activity className="size-3.5" aria-hidden />
                Open live intelligence
              </button>
            </Panel>
          </>
        )}
      </div>

      <EventDetailSheet
        eventId={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onOpenMap={(segmentId) => router.push(`/map?segment=${segmentId}`)}
        onOpenLive={() => router.push('/live')}
      />
    </div>
  )
}
