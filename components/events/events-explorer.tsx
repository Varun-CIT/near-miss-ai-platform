'use client'

import { useEffect, useMemo, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import useSWR from 'swr'
import {
  ArrowDownToLine,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  SearchX,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { useFilters } from '@/components/app-providers'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState, RiskBadge, SelectField, SkeletonBlock } from '@/components/controls'
import { FilterControls } from '@/components/filter-controls'
import { EventDetailSheet } from '@/components/events/event-detail-sheet'
import { apiPaths } from '@/lib/api'
import { CONFLICT_LABELS, ROAD_SEGMENTS, ZONE_LABELS } from '@/lib/data/catalog'
import { formatClock, formatConfidence, formatDate, formatSeconds } from '@/lib/format'
import type { EventsResponse, NearMissEvent, RiskLevel } from '@/lib/types'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 12

type SortKey = 'newest' | 'risk' | 'ttc' | 'confidence'
const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'risk', label: 'Highest risk score' },
  { value: 'ttc', label: 'Lowest TTC' },
  { value: 'confidence', label: 'Highest confidence' },
]

type ConflictFilter = 'all' | 'pedestrian' | 'two_wheeler' | 'vehicle_vehicle'
const CONFLICT_FILTERS: { value: ConflictFilter; label: string }[] = [
  { value: 'all', label: 'All interactions' },
  { value: 'pedestrian', label: 'Pedestrian-related' },
  { value: 'two_wheeler', label: 'Two-wheeler-related' },
  { value: 'vehicle_vehicle', label: 'Vehicle-to-vehicle' },
]

const RISK_FILTERS: { value: 'all' | RiskLevel; label: string }[] = [
  { value: 'all', label: 'All risk' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
]

function matchesConflict(event: NearMissEvent, filter: ConflictFilter) {
  if (filter === 'all') return true
  if (filter === 'pedestrian') return event.users.includes('pedestrian')
  if (filter === 'two_wheeler') return event.users.includes('two_wheeler')
  return event.conflictType === 'vehicle_vehicle'
}

function sortEvents(events: NearMissEvent[], sort: SortKey) {
  const list = events.slice()
  switch (sort) {
    case 'risk':
      return list.sort((a, b) => b.riskScore - a.riskScore || b.timestamp.localeCompare(a.timestamp))
    case 'ttc':
      return list.sort((a, b) => a.ttc - b.ttc)
    case 'confidence':
      return list.sort((a, b) => b.confidence - a.confidence)
    default:
      return list.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
  }
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'h-8 rounded-lg border px-2.5 font-mono text-[10px] tracking-[0.06em] uppercase transition-colors focus-ring',
        active
          ? 'border-primary/40 bg-primary/10 text-primary'
          : 'border-border bg-card/60 text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}

export function EventsExplorer() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { filters, region, rangeLabel, rangeDays } = useFilters()

  const initialRisk = (searchParams.get('risk') as RiskLevel | null) ?? 'all'
  const initialSegment = searchParams.get('segment') ?? 'all'

  const [query, setQuery] = useState(searchParams.get('q') ?? '')
  const [risk, setRisk] = useState<'all' | RiskLevel>(
    ['high', 'medium', 'low'].includes(initialRisk) ? initialRisk : 'all',
  )
  const [conflict, setConflict] = useState<ConflictFilter>('all')
  const [segmentId, setSegmentId] = useState(initialSegment)
  const [sort, setSort] = useState<SortKey>('newest')
  const [page, setPage] = useState(1)
  const [selectedEvent, setSelectedEvent] = useState<string | null>(searchParams.get('event'))

  const { data, error, isLoading, isValidating, mutate } = useSWR<EventsResponse>(
    apiPaths.events(filters),
  )

  const regionSegments = useMemo(
    () =>
      ROAD_SEGMENTS.filter((segment) => region.zone === 'all' || segment.zone === region.zone),
    [region.zone],
  )

  useEffect(() => {
    const eventParam = searchParams.get('event')
    if (eventParam) setSelectedEvent(eventParam)
  }, [searchParams])

  useEffect(() => {
    setPage(1)
  }, [query, risk, conflict, segmentId, sort, filters.region, filters.range])

  const filtered = useMemo(() => {
    if (!data) return []
    const needle = query.trim().toLowerCase()
    return sortEvents(
      data.events.filter((event) => {
        if (risk !== 'all' && event.riskLevel !== risk) return false
        if (!matchesConflict(event, conflict)) return false
        if (segmentId !== 'all' && event.segmentId !== segmentId) return false
        if (
          needle &&
          !`${event.id} ${event.roadName} ${event.segmentName} ${event.interactionLabel} ${event.cameraId}`
            .toLowerCase()
            .includes(needle)
        )
          return false
        return true
      }),
      sort,
    )
  }, [data, query, risk, conflict, segmentId, sort])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageEvents = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const filtersActive =
    query.trim() !== '' || risk !== 'all' || conflict !== 'all' || segmentId !== 'all'

  const resetFilters = () => {
    setQuery('')
    setRisk('all')
    setConflict('all')
    setSegmentId('all')
    setSort('newest')
  }

  const closeDetail = () => {
    setSelectedEvent(null)
    if (searchParams.get('event') || searchParams.get('risk')) {
      router.replace(pathname, { scroll: false })
    }
  }

  const handleExport = () => {
    if (filtered.length === 0) {
      toast.warning('Nothing to export', { description: 'No events match the current filters.' })
      return
    }
    exportFilteredCsv(filtered)
  }

  return (
    <div className="mx-auto w-full max-w-[1560px] px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <span className="eyebrow">Event intelligence</span>
          <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Near-Miss Events
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground text-pretty">
            Search, filter and investigate flagged vehicle and pedestrian interactions across{' '}
            {region.name.toLowerCase()}. Showing the {rangeLabel.toLowerCase()} window.
          </p>
        </div>
        <FilterControls />
      </header>

      <section
        aria-label="Event filters"
        className="surface mt-6 flex flex-col gap-3 rounded-xl border border-border p-3 sm:p-4"
      >
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search event ID, corridor, junction, camera…"
              aria-label="Search near-miss events"
              className="h-9 w-full rounded-lg border border-border bg-background/50 pr-9 pl-9 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-ring"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SelectField
              ariaLabel="Filter by corridor"
              icon={SlidersHorizontal}
              value={segmentId}
              onChange={setSegmentId}
              options={[
                { value: 'all', label: 'All corridors' },
                ...regionSegments.map((segment) => ({ value: segment.id, label: segment.name })),
              ]}
              className="min-w-[190px] flex-1 xl:flex-none"
            />
            <SelectField
              ariaLabel="Sort events"
              value={sort}
              onChange={(value) => setSort(value as SortKey)}
              options={SORT_OPTIONS}
              className="min-w-[166px]"
            />
            <Button
              variant="outline"
              size="lg"
              className="h-9"
              onClick={handleExport}
              title="Export filtered events as CSV"
            >
              <ArrowDownToLine className="size-3.5" aria-hidden />
              Export CSV
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 border-t border-border/60 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-border bg-background/40 p-0.5" role="group" aria-label="Risk level filter">
              {RISK_FILTERS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setRisk(option.value)}
                  aria-pressed={risk === option.value}
                  className={cn(
                    'h-7 rounded-md px-2.5 font-mono text-[10px] tracking-[0.06em] uppercase transition-colors focus-ring',
                    risk === option.value
                      ? option.value === 'all'
                        ? 'bg-primary/15 text-primary'
                        : option.value === 'high'
                          ? 'bg-risk-high/15 text-risk-high'
                          : option.value === 'medium'
                            ? 'bg-risk-medium/15 text-risk-medium'
                            : 'bg-risk-low/15 text-risk-low'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {CONFLICT_FILTERS.map((option) => (
                <FilterChip
                  key={option.value}
                  active={conflict === option.value}
                  onClick={() => setConflict(option.value)}
                >
                  {option.label}
                </FilterChip>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px] text-muted-foreground tabular">
              {data ? `${filtered.length} of ${data.total} events` : '—'}
            </span>
            {filtersActive && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-[11px] text-primary transition-opacity hover:opacity-80 focus-ring"
              >
                <RotateCcw className="size-3" aria-hidden />
                Reset filters
              </button>
            )}
          </div>
        </div>
      </section>

      {error && (
        <ErrorState
          className="mt-4"
          message={error instanceof Error ? error.message : 'Unable to load near-miss events.'}
          onRetry={() => mutate()}
        />
      )}

      <section aria-label="Event results" className="mt-4">
        {isLoading && !data && (
          <div className="surface overflow-hidden rounded-xl border border-border" aria-busy="true">
            <div className="hidden grid-cols-[1.4fr_1fr_1fr_auto_auto] gap-4 border-b border-border px-4 py-3 sm:grid">
              {Array.from({ length: 5 }).map((_, index) => (
                <SkeletonBlock key={index} className="h-3 w-20" />
              ))}
            </div>
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="flex items-center gap-4 border-b border-border/50 px-4 py-4 last:border-0">
                <SkeletonBlock className="h-4 w-28" />
                <SkeletonBlock className="h-4 flex-1" />
                <SkeletonBlock className="h-4 w-20" />
                <SkeletonBlock className="h-4 w-14" />
              </div>
            ))}
          </div>
        )}

        {data && filtered.length === 0 && (
          <EmptyState
            icon={SearchX}
            title="No near-miss events match these filters"
            description="Adjust the risk tier, conflict type, corridor or search term, or widen the date range to see more of the demonstration dataset."
            action={
              <Button variant="outline" size="sm" onClick={resetFilters}>
                <RotateCcw className="size-3.5" aria-hidden />
                Reset filters
              </Button>
            }
            className="bg-card/40 py-14"
          />
        )}

        {data && filtered.length > 0 && (
          <>
            <div className={cn('surface overflow-hidden rounded-xl border border-border transition-opacity', isValidating && 'opacity-70')}>
              {/* Desktop table */}
              <div className="relative hidden overflow-x-auto md:block">
                <table className="w-full min-w-[1040px] text-left">
                  <thead>
                    <tr className="border-b border-border bg-background/30 font-mono text-[10px] tracking-[0.1em] text-muted-foreground uppercase">
                      <th scope="col" className="px-4 py-3 font-medium">Event</th>
                      <th scope="col" className="px-3 py-3 font-medium">Date &amp; time (IST)</th>
                      <th scope="col" className="px-3 py-3 font-medium">Location</th>
                      <th scope="col" className="px-3 py-3 font-medium">Road users</th>
                      <th scope="col" className="px-3 py-3 font-medium">Risk</th>
                      <th scope="col" className="px-3 py-3 text-right font-medium">TTC</th>
                      <th scope="col" className="px-3 py-3 text-right font-medium">PET</th>
                      <th scope="col" className="px-3 py-3 text-right font-medium">Confidence</th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">
                        <span className="sr-only">Evidence</span>
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {pageEvents.map((event) => (
                      <tr
                        key={event.id}
                        onClick={() => setSelectedEvent(event.id)}
                        className="group cursor-pointer transition-colors hover:bg-accent/35"
                      >
                        <td className="px-4 py-3">
                          <span className="font-mono text-[11px] text-primary">{event.id}</span>
                          <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">
                            {event.cameraId}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <span className="block font-mono text-xs tabular text-foreground">
                            {formatClock(event.timestamp)}
                          </span>
                          <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">
                            {formatDate(event.timestamp)}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <span className="block max-w-[230px] truncate text-xs font-medium text-foreground">
                            {event.roadName}
                          </span>
                          <span className="mt-0.5 block max-w-[230px] truncate text-[11px] text-muted-foreground">
                            {event.segmentName}
                            <span className="mx-1 text-muted-foreground/40">·</span>
                            {ZONE_LABELS[event.zone]}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <span className="block text-xs text-foreground/90">{event.interactionLabel}</span>
                          <span className="mt-0.5 block text-[11px] text-muted-foreground">
                            {CONFLICT_LABELS[event.conflictType]}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <RiskBadge level={event.riskLevel} label={event.riskLevel} />
                          <span className="mt-1 block font-mono text-[10px] text-muted-foreground tabular">
                            score {event.riskScore}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs tabular text-foreground">
                          {formatSeconds(event.ttc)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs tabular text-muted-foreground">
                          {event.pet === null ? '—' : formatSeconds(event.pet)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs tabular text-foreground/90">
                          {formatConfidence(event.confidence)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={(clickEvent) => {
                              clickEvent.stopPropagation()
                              setSelectedEvent(event.id)
                            }}
                            className="inline-flex h-7 items-center rounded-md border border-border px-2 text-[11px] font-medium text-foreground/85 transition-colors group-hover:border-primary/40 group-hover:text-primary focus-ring"
                          >
                            Investigate
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile cards */}
              <ul className="divide-y divide-border/60 md:hidden">
                {pageEvents.map((event) => (
                  <li key={event.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedEvent(event.id)}
                      className="flex w-full flex-col gap-2.5 px-4 py-4 text-left transition-colors active:bg-accent/40 focus-ring"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-primary">{event.id}</span>
                        <RiskBadge level={event.riskLevel} label={event.riskLevel} />
                      </span>
                      <span className="text-sm font-medium text-foreground">{event.interactionLabel}</span>
                      <span className="text-xs text-muted-foreground">
                        {event.roadName}
                        <span className="mx-1.5 text-muted-foreground/40">·</span>
                        {event.segmentName}
                      </span>
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-muted-foreground">
                        <span>{formatDate(event.timestamp)} {formatClock(event.timestamp)}</span>
                        <span>TTC {formatSeconds(event.ttc)}</span>
                        <span>PET {event.pet === null ? '—' : formatSeconds(event.pet)}</span>
                        <span>conf {formatConfidence(event.confidence)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-3 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <p className="font-mono text-[11px] text-muted-foreground tabular">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of{' '}
                {filtered.length} events
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                  disabled={safePage <= 1}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40 focus-ring"
                >
                  <ChevronLeft className="size-3.5" aria-hidden />
                  Previous
                </button>
                <span className="px-2 font-mono text-[11px] text-muted-foreground tabular">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                  disabled={safePage >= totalPages}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40 focus-ring"
                >
                  Next
                  <ChevronRight className="size-3.5" aria-hidden />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <p className="mt-6 text-[11px] leading-relaxed text-muted-foreground/80">
        Sample dataset · {rangeDays}-day window ending {formatDate(new Date())}. {filtersActive
          ? 'Counts reflect the filters applied above.'
          : 'Click any row to open the investigation panel with reconstructed trajectories, risk indicators and an analytical explanation.'}
      </p>

      <EventDetailSheet
        eventId={selectedEvent}
        onClose={closeDetail}
        onOpenMap={(id) => router.push(`/map?segment=${id}`)}
        onOpenLive={() => router.push('/live')}
      />
    </div>
  )
}

function exportFilteredCsv(events: NearMissEvent[]) {
  // Lazy import keeps the PDF engine out of the initial events bundle.
  import('@/lib/report').then(({ exportEventsCsv }) => {
    const ok = exportEventsCsv(events, `nearmiss-events-${Date.now()}.csv`)
    if (ok) {
      toast.success('CSV export ready', { description: `${events.length} event records downloaded` })
    } else {
      toast.error('Export failed', { description: 'No event records were available.' })
    }
  })
}
