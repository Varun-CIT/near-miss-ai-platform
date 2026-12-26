'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import useSWR from 'swr'
import L from 'leaflet'
import {
  Circle,
  CircleMarker,
  MapContainer,
  Polyline,
  TileLayer,
  Tooltip,
  ZoomControl,
  useMap,
} from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  Crosshair,
  Layers,
  MapPin,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  TriangleAlert,
} from 'lucide-react'
import { useFilters } from '@/components/app-providers'
import { ErrorState, RiskBadge, SkeletonBlock } from '@/components/controls'
import { FilterControls } from '@/components/filter-controls'
import { EventDetailSheet } from '@/components/events/event-detail-sheet'
import { apiPaths } from '@/lib/api'
import { CHART } from '@/lib/chart'
import { ZONE_LABELS } from '@/lib/data/catalog'
import { formatNumber, formatSeconds, formatShortClock } from '@/lib/format'
import type {
  HotspotsResponse,
  NearMissEvent,
  RiskLevel,
  RoadSegment,
  SegmentRiskSummary,
} from '@/lib/types'
import { cn } from '@/lib/utils'

const RISK_HEX: Record<RiskLevel, string> = {
  low: CHART.low,
  medium: CHART.medium,
  high: CHART.high,
}

const KILOMETRE_PER_DEG_LAT = 110.574

function hashString(value: string) {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/** Spread co-located events around their corridor so density reads as a cluster, not one dot. */
function eventPoint(event: NearMissEvent): [number, number] {
  const hash = hashString(event.id)
  const angle = ((hash % 360) * Math.PI) / 180
  const radius = 0.0005 + (((hash >>> 9) % 1000) / 1000) * 0.0026
  return [event.lat + Math.cos(angle) * radius, event.lng + Math.sin(angle) * radius]
}

/** Approximate corridor endpoints from its centroid, bearing and length. */
function segmentLine(segment: RoadSegment): [number, number][] {
  const half = segment.lengthKm / 2
  const bearing = (segment.approachBearing * Math.PI) / 180
  const dLat = (half * Math.cos(bearing)) / KILOMETRE_PER_DEG_LAT
  const dLng =
    (half * Math.sin(bearing)) /
    (KILOMETRE_PER_DEG_LAT * Math.max(0.2, Math.cos((segment.lat * Math.PI) / 180)))
  return [
    [segment.lat - dLat, segment.lng - dLng],
    [segment.lat + dLat, segment.lng + dLng],
  ]
}

function scoreIcon(score: number, level: RiskLevel, selected: boolean) {
  const color = RISK_HEX[level]
  return L.divIcon({
    className: 'map-marker',
    html: `<div style="display:flex;align-items:center;justify-content:center;min-width:34px;height:22px;padding:0 6px;border-radius:7px;background:rgba(9,13,20,0.9);border:1px solid ${color};color:${color};font:600 11px ui-monospace,SFMono-Regular,Menlo,monospace;box-shadow:${selected ? `0 0 0 3px ${color}33, 0 0 18px ${color}66` : '0 6px 16px rgba(0,0,0,0.45)'};transform:scale(${selected ? 1.08 : 1});">${score}</div>`,
    iconSize: [34, 22],
    iconAnchor: [17, 11],
  })
}

type ConflictFilter = 'all' | 'pedestrian' | 'two_wheeler' | 'vehicle_vehicle'
const CONFLICT_OPTIONS: { value: ConflictFilter; label: string }[] = [
  { value: 'all', label: 'All conflicts' },
  { value: 'pedestrian', label: 'Pedestrian conflict zones' },
  { value: 'two_wheeler', label: 'Two-wheeler conflict zones' },
  { value: 'vehicle_vehicle', label: 'Vehicle-to-vehicle' },
]

function matchesConflict(event: NearMissEvent, filter: ConflictFilter) {
  if (filter === 'all') return true
  if (filter === 'pedestrian') return event.users.includes('pedestrian')
  if (filter === 'two_wheeler') return event.users.includes('two_wheeler')
  return event.conflictType === 'vehicle_vehicle'
}

function MapFocus({
  center,
  zoom,
  focus,
}: {
  center: [number, number]
  zoom: number
  focus: { lat: number; lng: number; key: string } | null
}) {
  const map = useMap()
  useEffect(() => {
    if (focus) {
      map.flyTo([focus.lat, focus.lng], 14, { duration: 0.7 })
    } else {
      map.flyTo(center, zoom, { duration: 0.6 })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.key, center[0], center[1], zoom])
  return null
}

function DistributionBar({ summary }: { summary: SegmentRiskSummary }) {
  const total = Math.max(1, summary.nearMisses)
  const items: { level: RiskLevel; value: number }[] = [
    { level: 'high', value: summary.riskDistribution.high },
    { level: 'medium', value: summary.riskDistribution.medium },
    { level: 'low', value: summary.riskDistribution.low },
  ]
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
      {items.map((item) => (
        <span
          key={item.level}
          style={{ width: `${(item.value / total) * 100}%`, backgroundColor: RISK_HEX[item.level] }}
          title={`${item.value} ${item.level} risk`}
        />
      ))}
    </div>
  )
}

function LayerChip({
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
        'inline-flex h-7 items-center gap-1.5 rounded-md border px-2 font-mono text-[10px] tracking-[0.05em] uppercase transition-colors focus-ring',
        active
          ? 'border-primary/40 bg-primary/10 text-primary'
          : 'border-border bg-card/70 text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}

export function HotspotMapView() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { filters, region, rangeLabel } = useFilters()
  const { data, error, isLoading, isValidating, mutate } = useSWR<HotspotsResponse>(
    apiPaths.hotspots(filters),
  )

  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('segment'))
  const [panelOpen, setPanelOpen] = useState(false)
  const [selectedEvent, setSelectedEvent] = useState<string | null>(null)
  const [riskFilter, setRiskFilter] = useState<'all' | RiskLevel>('all')
  const [conflictFilter, setConflictFilter] = useState<ConflictFilter>('all')
  const [layers, setLayers] = useState({
    segments: true,
    heat: true,
    zones: true,
    events: true,
  })

  useEffect(() => {
    const param = searchParams.get('segment')
    if (param) setSelectedId(param)
  }, [searchParams])

  useEffect(() => {
    // Open the corridor panel by default where there is room beside the map.
    if (window.matchMedia('(min-width: 1024px)').matches || searchParams.get('segment')) {
      setPanelOpen(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filteredEvents = useMemo(() => {
    if (!data) return []
    return data.events.filter((event) => {
      if (riskFilter !== 'all' && event.riskLevel !== riskFilter) return false
      if (!matchesConflict(event, conflictFilter)) return false
      return true
    })
  }, [data, riskFilter, conflictFilter])

  const filteredZones = useMemo(() => {
    if (!data) return []
    return data.zones.filter((zone) => {
      if (conflictFilter === 'two_wheeler' && zone.type !== 'two_wheeler') return false
      if (conflictFilter === 'pedestrian' && zone.type !== 'pedestrian') return false
      if (conflictFilter === 'vehicle_vehicle') return false
      return true
    })
  }, [data, conflictFilter])

  const selectedSummary = useMemo(
    () => data?.segments.find((summary) => summary.segment.id === selectedId) ?? null,
    [data, selectedId],
  )

  const segmentEvents = useMemo(() => {
    if (!selectedId) return []
    return filteredEvents
      .filter((event) => event.segmentId === selectedId)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
  }, [filteredEvents, selectedId])

  const focus = useMemo(() => {
    if (!selectedSummary) return null
    return {
      lat: selectedSummary.segment.lat,
      lng: selectedSummary.segment.lng,
      key: selectedSummary.segment.id,
    }
  }, [selectedSummary])

  const selectSegment = (segmentId: string | null) => {
    setSelectedId(segmentId)
    setPanelOpen(true)
    const next = segmentId ? `/map?segment=${segmentId}` : '/map'
    router.replace(next, { scroll: false })
  }

  const totalEvents = filteredEvents.length

  return (
    <div className="relative flex h-[calc(100svh-3.5rem)] min-h-[600px] w-full overflow-hidden bg-[#070b12]">
      {/* Side panel */}
      <aside
        className={cn(
          'flex shrink-0 flex-col overflow-hidden border-border bg-card/95 backdrop-blur-md transition-[width] duration-200',
          'max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-[1000] max-lg:max-h-[66%] max-lg:rounded-t-2xl max-lg:border-t',
          'lg:relative lg:z-[500] lg:h-full lg:border-r',
          panelOpen ? 'lg:w-[384px]' : 'lg:w-0 lg:border-r-0',
          panelOpen ? '' : 'max-lg:hidden',
        )}
        aria-label="Corridor intelligence panel"
      >
        <div className="flex w-full shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3 lg:min-w-[384px]">
          <div className="flex items-center gap-2">
            {selectedSummary && (
              <button
                type="button"
                onClick={() => selectSegment(null)}
                className="flex size-7 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:text-foreground focus-ring"
                aria-label="Back to corridor ranking"
              >
                <ChevronLeft className="size-3.5" aria-hidden />
              </button>
            )}
            <div>
              <p className="eyebrow">{selectedSummary ? 'Selected corridor' : 'Hotspot intelligence'}</p>
              <p className="mt-1 text-sm font-medium text-foreground">
                {selectedSummary ? selectedSummary.segment.code : region.shortName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPanelOpen(false)}
            aria-label="Collapse panel"
            className="hidden size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-ring lg:flex"
          >
            <PanelLeftClose className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => setPanelOpen(false)}
            aria-label="Close panel"
            className="inline-flex h-7 items-center rounded-md border border-border px-2 text-[11px] text-muted-foreground lg:hidden"
          >
            Close
          </button>
        </div>

        <div className="w-full flex-1 overflow-y-auto lg:min-w-[384px]">
          {isLoading && !data && (
            <div className="flex flex-col gap-3 p-4" aria-busy="true">
              <SkeletonBlock className="h-6 w-2/3" />
              <SkeletonBlock className="h-4 w-1/2" />
              <SkeletonBlock className="h-24 w-full" />
              <SkeletonBlock className="h-32 w-full" />
              <SkeletonBlock className="h-24 w-full" />
            </div>
          )}

          {error && (
            <ErrorState
              className="m-4"
              message={error instanceof Error ? error.message : 'Unable to load hotspot data.'}
              onRetry={() => mutate()}
            />
          )}

          {data && !selectedSummary && (
            <div className="flex flex-col gap-4 p-4">
              <div>
                <h2 className="text-base leading-snug font-semibold tracking-tight text-foreground">
                  {region.name}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {rangeLabel} · {formatNumber(totalEvents)} sample events across{' '}
                  {data.segments.filter((item) => item.nearMisses > 0).length} monitored corridors.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(['high', 'medium', 'low'] as RiskLevel[]).map((level) => {
                  const count = data.segments.filter((item) => item.riskLevel === level).length
                  return (
                    <div key={level} className="rounded-lg border border-border bg-background/40 p-2.5">
                      <span className="flex items-center gap-1.5 font-mono text-[9px] tracking-[0.1em] text-muted-foreground uppercase">
                        <span className="size-1.5 rounded-full" style={{ backgroundColor: RISK_HEX[level] }} aria-hidden />
                        {level}
                      </span>
                      <p className="mt-1.5 font-mono text-xl leading-none tabular text-foreground">{count}</p>
                      <p className="mt-1 text-[10px] text-muted-foreground">corridors</p>
                    </div>
                  )
                })}
              </div>

              <div>
                <p className="eyebrow">Corridors by risk score</p>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {data.segments.map((summary) => (
                    <li key={summary.segment.id}>
                      <button
                        type="button"
                        onClick={() => selectSegment(summary.segment.id)}
                        className="group flex w-full items-center gap-3 rounded-lg border border-border/70 bg-background/30 px-3 py-2.5 text-left transition-colors hover:border-primary/30 hover:bg-accent/40 focus-ring"
                      >
                        <span
                          className="flex size-8 shrink-0 items-center justify-center rounded-md border font-mono text-xs tabular"
                          style={{
                            borderColor: `${RISK_HEX[summary.riskLevel]}55`,
                            backgroundColor: `${RISK_HEX[summary.riskLevel]}14`,
                            color: RISK_HEX[summary.riskLevel],
                          }}
                        >
                          {summary.riskScore}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium text-foreground">
                            {summary.segment.name}
                          </span>
                          <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">
                            {summary.segment.code} · {summary.nearMisses} events ·{' '}
                            {summary.topConflict?.label ?? 'No conflicts'}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'inline-flex items-center gap-0.5 font-mono text-[10px] tabular',
                            summary.trendPct > 2
                              ? 'text-risk-high'
                              : summary.trendPct < -2
                                ? 'text-risk-low'
                                : 'text-muted-foreground',
                          )}
                        >
                          {summary.trendPct > 2 ? (
                            <ArrowUpRight className="size-3" aria-hidden />
                          ) : summary.trendPct < -2 ? (
                            <ArrowDownRight className="size-3" aria-hidden />
                          ) : (
                            <Minus className="size-3" aria-hidden />
                          )}
                          {Math.abs(summary.trendPct)}%
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <p className="rounded-lg border border-dashed border-border px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
                Select a corridor or cluster on the map to inspect its risk profile, recent incidents
                and recommended safety interventions. Geography is sample data around Chennai.
              </p>
            </div>
          )}

          {data && selectedSummary && (
            <div className="flex flex-col gap-4 p-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base leading-snug font-semibold tracking-tight text-foreground">
                    {selectedSummary.segment.name}
                  </h2>
                  <RiskBadge level={selectedSummary.riskLevel} label={`${selectedSummary.riskLevel} risk`} className="mt-0.5 shrink-0" />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{selectedSummary.segment.landmark}</p>
                <p className="mt-1.5 font-mono text-[10px] text-muted-foreground">
                  {ZONE_LABELS[selectedSummary.segment.zone]} zone · {selectedSummary.segment.roadClass} ·{' '}
                  {selectedSummary.segment.lanes} lanes · {selectedSummary.segment.lengthKm} km
                </p>
              </div>

              <div className="rounded-xl border border-border bg-background/40 p-3.5">
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <p className="eyebrow">Composite risk score</p>
                    <p className="mt-1.5 font-mono text-3xl leading-none font-medium tabular" style={{ color: RISK_HEX[selectedSummary.riskLevel] }}>
                      {selectedSummary.riskScore}
                      <span className="text-sm text-muted-foreground">/100</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="eyebrow">Trend vs first half</p>
                    <p
                      className={cn(
                        'mt-1.5 inline-flex items-center gap-0.5 font-mono text-sm tabular',
                        selectedSummary.trendPct > 2
                          ? 'text-risk-high'
                          : selectedSummary.trendPct < -2
                            ? 'text-risk-low'
                            : 'text-muted-foreground',
                      )}
                    >
                      {selectedSummary.trendPct > 2 ? (
                        <ArrowUpRight className="size-3.5" aria-hidden />
                      ) : selectedSummary.trendPct < -2 ? (
                        <ArrowDownRight className="size-3.5" aria-hidden />
                      ) : (
                        <Minus className="size-3.5" aria-hidden />
                      )}
                      {selectedSummary.trendPct >= 0 ? '+' : ''}
                      {selectedSummary.trendPct}%
                    </p>
                  </div>
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${selectedSummary.riskScore}%`, backgroundColor: RISK_HEX[selectedSummary.riskLevel] }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-border bg-background/40 p-3">
                  <p className="font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase">
                    Observed near-misses
                  </p>
                  <p className="mt-1.5 font-mono text-xl leading-none tabular text-foreground">
                    {formatNumber(selectedSummary.nearMisses)}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-background/40 p-3">
                  <p className="font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase">
                    Average TTC
                  </p>
                  <p className="mt-1.5 font-mono text-xl leading-none tabular text-foreground">
                    {selectedSummary.nearMisses ? formatSeconds(selectedSummary.avgTtc) : '—'}
                  </p>
                </div>
              </div>

              <div>
                <p className="eyebrow">Risk distribution</p>
                <div className="mt-2">
                  <DistributionBar summary={selectedSummary} />
                </div>
                <ul className="mt-2 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  {(['high', 'medium', 'low'] as RiskLevel[]).map((level) => (
                    <li key={level} className="inline-flex items-center gap-1.5">
                      <span className="size-1.5 rounded-full" style={{ backgroundColor: RISK_HEX[level] }} aria-hidden />
                      {level} · {selectedSummary.riskDistribution[level]}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-border bg-background/40 p-3">
                <p className="eyebrow">Most frequent conflict type</p>
                <p className="mt-1.5 text-sm font-medium text-foreground">
                  {selectedSummary.topConflict?.label ?? 'No conflicts in window'}
                </p>
                {selectedSummary.topConflict && (
                  <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                    {selectedSummary.topConflict.count} of {selectedSummary.nearMisses} events ·{' '}
                    {Math.round((selectedSummary.topConflict.count / Math.max(1, selectedSummary.nearMisses)) * 100)}% share
                  </p>
                )}
              </div>

              <div>
                <p className="eyebrow">Recent incidents</p>
                {segmentEvents.length === 0 ? (
                  <p className="mt-2 rounded-lg border border-dashed border-border px-3 py-3 text-[11px] text-muted-foreground">
                    No incidents on this corridor match the active risk/conflict filters.
                  </p>
                ) : (
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {segmentEvents.slice(0, 4).map((event) => (
                      <li key={event.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedEvent(event.id)}
                          className="flex w-full items-center gap-2.5 rounded-lg border border-border/70 bg-background/30 px-3 py-2 text-left transition-colors hover:border-primary/30 hover:bg-accent/40 focus-ring"
                        >
                          <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: RISK_HEX[event.riskLevel] }} aria-hidden />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-medium text-foreground">
                              {event.interactionLabel}
                            </span>
                            <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">
                              {formatShortClock(event.timestamp)} IST · TTC {formatSeconds(event.ttc)} · {event.id}
                            </span>
                          </span>
                          <ChevronLeft className="size-3.5 rotate-180 text-muted-foreground" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <p className="eyebrow">Recommended safety interventions</p>
                <ul className="mt-2 flex flex-col gap-2">
                  {selectedSummary.segment.interventions.map((intervention) => (
                    <li key={intervention.title} className="rounded-lg border border-border bg-background/40 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-medium text-foreground">{intervention.title}</p>
                        <span
                          className={cn(
                            'shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[9px] tracking-wide uppercase',
                            intervention.horizon === 'Immediate'
                              ? 'border-risk-high/30 bg-risk-high/10 text-risk-high'
                              : intervention.horizon === 'Short term'
                                ? 'border-risk-medium/30 bg-risk-medium/10 text-risk-medium'
                                : 'border-primary/30 bg-primary/10 text-primary',
                          )}
                        >
                          {intervention.horizon}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                        {intervention.detail}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                <button
                  type="button"
                  onClick={() =>
                    router.push(`/events?segment=${encodeURIComponent(selectedSummary.segment.id)}`)
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary focus-ring"
                >
                  <TriangleAlert className="size-3.5" aria-hidden />
                  All events here
                </button>
                <span className="ml-auto self-center font-mono text-[10px] text-muted-foreground">
                  {selectedSummary.segment.trafficVolume.toLocaleString('en-US')} veh/day
                </span>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Map area */}
      <div className="relative isolate z-0 min-w-0 flex-1">
        <MapContainer
          center={region.center}
          zoom={region.zoom}
          zoomControl={false}
          className="h-full w-full"
          scrollWheelZoom
          attributionControl
        >
          <TileLayer
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
            attribution="Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ"
            maxZoom={18}
          />
          <TileLayer
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
            maxZoom={18}
            opacity={0.85}
          />
          <ZoomControl position="topright" />
          <MapFocus center={region.center} zoom={region.zoom} focus={focus} />

          {data && layers.zones &&
            filteredZones.map((zone) => {
              const isSelected = zone.segmentId === selectedId
              const color = zone.type === 'pedestrian' ? '#22D3EE' : '#34D399'
              return (
                <Circle
                  key={zone.id}
                  center={[zone.lat, zone.lng]}
                  radius={zone.radiusM}
                  pathOptions={{
                    color,
                    weight: isSelected ? 2 : 1.2,
                    opacity: isSelected ? 0.95 : 0.65,
                    fillColor: color,
                    fillOpacity: isSelected ? 0.14 : 0.07,
                    dashArray: zone.type === 'pedestrian' ? '5 6' : '2 5',
                  }}
                  eventHandlers={{ click: () => selectSegment(zone.segmentId) }}
                >
                  <Tooltip direction="top" opacity={1}>
                    <span className="text-[11px]">
                      {zone.type === 'pedestrian' ? 'Pedestrian conflict zone' : 'Two-wheeler conflict zone'} ·{' '}
                      {zone.events} events
                    </span>
                  </Tooltip>
                </Circle>
              )
            })}

          {data && layers.segments &&
            data.segments.map((summary) => {
              const line = segmentLine(summary.segment)
              const isSelected = summary.segment.id === selectedId
              const dimmed = riskFilter !== 'all' && summary.riskLevel !== riskFilter
              const color = RISK_HEX[summary.riskLevel]
              const midpoint: [number, number] = [line[0][0] + (line[1][0] - line[0][0]) * 0.5, line[0][1] + (line[1][1] - line[0][1]) * 0.5]
              return (
                <Fragment key={summary.segment.id}>
                  <Polyline
                    positions={line}
                    pathOptions={{ color: '#04070c', weight: 14, opacity: dimmed ? 0.2 : 0.8, lineCap: 'round' }}
                  />
                  <Polyline
                    positions={line}
                    pathOptions={{
                      color,
                      weight: isSelected ? 6 : 4,
                      opacity: dimmed ? 0.25 : 0.95,
                      lineCap: 'round',
                    }}
                  />
                  <Polyline
                    positions={line}
                    pathOptions={{ color, weight: 22, opacity: 0 }}
                    eventHandlers={{ click: () => selectSegment(summary.segment.id) }}
                  >
                    <Tooltip direction="top" opacity={1}>
                      <span className="text-[11px]">
                        <strong>{summary.segment.name}</strong>
                        <br />
                        {summary.nearMisses} events · risk {summary.riskScore}/100 · {summary.topConflict?.label ?? '—'}
                      </span>
                    </Tooltip>
                  </Polyline>
                  <CircleMarker
                    center={midpoint}
                    radius={2}
                    pathOptions={{ color, opacity: 0, fillOpacity: 0 }}
                    eventHandlers={{ click: () => selectSegment(summary.segment.id) }}
                  />
                </Fragment>
              )
            })}

          {data && layers.heat &&
            filteredEvents
              .filter((event) => event.riskScore >= 40)
              .map((event) => (
                <CircleMarker
                  key={`heat-${event.id}`}
                  center={eventPoint(event)}
                  radius={9 + (event.riskScore / 100) * 20}
                  pathOptions={{
                    stroke: false,
                    fillColor: RISK_HEX[event.riskLevel],
                    fillOpacity: event.riskLevel === 'high' ? 0.11 : 0.065,
                  }}
                  interactive={false}
                />
              ))}

          {data && layers.events &&
            filteredEvents.slice(0, 420).map((event) => {
              const isSelectedSegment = event.segmentId === selectedId
              return (
                <CircleMarker
                  key={event.id}
                  center={eventPoint(event)}
                  radius={isSelectedSegment ? 5 : 3.6}
                  pathOptions={{
                    color: '#04070c',
                    weight: 1,
                    fillColor: RISK_HEX[event.riskLevel],
                    fillOpacity: isSelectedSegment ? 0.95 : 0.72,
                  }}
                  eventHandlers={{
                    click: () => {
                      selectSegment(event.segmentId)
                      setSelectedEvent(event.id)
                    },
                  }}
                >
                  <Tooltip direction="top" opacity={1}>
                    <span className="text-[11px]">
                      <strong>{event.id}</strong> · {event.interactionLabel}
                      <br />
                      {event.segmentName} · TTC {formatSeconds(event.ttc)} · {event.riskLevel} risk
                    </span>
                  </Tooltip>
                </CircleMarker>
              )
            })}
        </MapContainer>

        {/* Floating title + map filters */}
        <div
          className={cn(
            'pointer-events-none absolute left-3 z-[900] flex max-w-[calc(100%-4.5rem)] flex-col gap-2',
            panelOpen ? 'top-3' : 'top-16',
          )}
        >
          <div className="pointer-events-auto inline-flex w-fit max-w-full flex-wrap items-center gap-2 rounded-xl border border-border bg-card/90 px-3 py-2 backdrop-blur-md">
            <MapPin className="size-3.5 text-primary" aria-hidden />
            <span className="text-xs font-medium text-foreground">{region.name}</span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {rangeLabel} · sample data
            </span>
          </div>

          <div className="pointer-events-auto w-fit max-w-full">
            <FilterControls className="rounded-xl border border-border bg-card/90 p-1.5 backdrop-blur-md" />
          </div>

          <div className="pointer-events-auto flex w-fit max-w-full flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card/90 p-1.5 backdrop-blur-md">
            <div className="flex items-center gap-0.5 rounded-lg border border-border/70 bg-background/40 p-0.5" role="group" aria-label="Risk filter">
              {(['all', 'high', 'medium', 'low'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setRiskFilter(level)}
                  aria-pressed={riskFilter === level}
                  className={cn(
                    'h-6.5 rounded-md px-2 font-mono text-[10px] tracking-[0.06em] uppercase transition-colors focus-ring',
                    riskFilter === level
                      ? level === 'all'
                        ? 'bg-primary/15 text-primary'
                        : level === 'high'
                          ? 'bg-risk-high/15 text-risk-high'
                          : level === 'medium'
                            ? 'bg-risk-medium/15 text-risk-medium'
                            : 'bg-risk-low/15 text-risk-low'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {level}
                </button>
              ))}
            </div>
            <select
              aria-label="Conflict type filter"
              value={conflictFilter}
              onChange={(event) => setConflictFilter(event.target.value as ConflictFilter)}
              className="h-7 cursor-pointer rounded-md border border-border bg-background/50 px-2 text-[11px] text-foreground outline-none focus:border-primary/50"
            >
              {CONFLICT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value} className="bg-popover">
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Layer toggles */}
        <div className="absolute top-16 right-3 z-[900] hidden max-w-[272px] flex-wrap items-center justify-end gap-1.5 md:flex">
          <span className="flex h-7 items-center gap-1.5 rounded-md border border-border bg-card/90 px-2 font-mono text-[10px] text-muted-foreground backdrop-blur-md">
            <Layers className="size-3" aria-hidden />
            Layers
          </span>
          <LayerChip active={layers.segments} onClick={() => setLayers((value) => ({ ...value, segments: !value.segments }))}>
            Segments
          </LayerChip>
          <LayerChip active={layers.heat} onClick={() => setLayers((value) => ({ ...value, heat: !value.heat }))}>
            Heatmap
          </LayerChip>
          <LayerChip active={layers.zones} onClick={() => setLayers((value) => ({ ...value, zones: !value.zones }))}>
            Zones
          </LayerChip>
          <LayerChip active={layers.events} onClick={() => setLayers((value) => ({ ...value, events: !value.events }))}>
            Events
          </LayerChip>
        </div>

        {/* Open panel button (desktop collapsed / mobile closed) */}
        {!panelOpen && (
          <button
            type="button"
            onClick={() => setPanelOpen(true)}
            className="absolute top-3 left-3 z-[950] inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card/95 px-3 text-xs font-medium text-foreground shadow-lg backdrop-blur-md transition-colors hover:border-primary/40 hover:text-primary focus-ring"
          >
            <PanelLeftOpen className="size-4" aria-hidden />
            Corridor panel
          </button>
        )}

        {/* Legend */}
        <div className="pointer-events-none absolute bottom-4 left-3 z-[850] hidden flex-col gap-2 rounded-xl border border-border bg-card/90 px-3 py-2.5 backdrop-blur-md sm:flex">
          <span className="font-mono text-[9px] tracking-[0.14em] text-muted-foreground uppercase">
            Corridor risk
          </span>
          <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
            {(['low', 'medium', 'high'] as RiskLevel[]).map((level) => (
              <span key={level} className="inline-flex items-center gap-1.5">
                <span className="h-1 w-4 rounded-full" style={{ backgroundColor: RISK_HEX[level] }} aria-hidden />
                {level}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-3 border-t border-border/60 pt-1.5 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full border border-dashed border-[#22D3EE]" aria-hidden />
              Pedestrian zone
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full border border-dotted border-[#34D399]" aria-hidden />
              Two-wheeler zone
            </span>
          </div>
        </div>

        {/* Status / loading overlays */}
        {isLoading && !data && (
          <div className="absolute inset-0 z-[700] flex items-center justify-center bg-[#070b12]/70 backdrop-blur-sm" aria-busy="true">
            <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 font-mono text-[11px] text-muted-foreground">
              <Crosshair className="size-3.5 animate-spin text-primary" aria-hidden />
              Loading geospatial intelligence…
            </div>
          </div>
        )}
        {data && (
          <div className="pointer-events-none absolute right-3 bottom-4 z-[850] rounded-md border border-border bg-card/90 px-2 py-1 font-mono text-[10px] text-muted-foreground backdrop-blur-md">
            {formatNumber(totalEvents)} events · {filteredZones.length} zones · {data.segments.length} corridors
            {isValidating && <span className="ml-1.5 text-primary">syncing…</span>}
          </div>
        )}
      </div>

      <EventDetailSheet
        eventId={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onOpenMap={(segmentId) => selectSegment(segmentId)}
        onOpenLive={() => router.push('/live')}
      />
    </div>
  )
}
