'use client'

import { useState } from 'react'
import useSWR from 'swr'
import {
  Activity,
  Check,
  Clock,
  Crosshair,
  Download,
  FileJson,
  Gauge,
  MapPin,
  ScanEye,
  ShieldAlert,
  Video,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { SkeletonBlock } from '@/components/controls'
import { RiskBadge } from '@/components/controls'
import { TrajectorySnapshot } from '@/components/events/trajectory-snapshot'
import { apiPaths } from '@/lib/api'
import { CONFLICT_LABELS, ROAD_USER_LABELS, ZONE_LABELS } from '@/lib/data/catalog'
import { formatClock, formatDate, formatDateTime, formatSeconds } from '@/lib/format'
import { exportJson } from '@/lib/report'
import type { NearMissEventDetail } from '@/lib/types'
import { cn } from '@/lib/utils'

function MetricTile({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Activity
  label: string
  value: string
  hint?: string
}) {
  return (
    <div className="rounded-lg border border-border bg-background/40 p-3">
      <div className="flex items-center gap-1.5 text-muted-foreground">
        <Icon className="size-3.5" aria-hidden />
        <span className="font-mono text-[9px] tracking-[0.12em] uppercase">{label}</span>
      </div>
      <p className="mt-2 font-mono text-lg leading-none font-medium tabular text-foreground">{value}</p>
      {hint && <p className="mt-1.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

function DetailBody({
  detail,
  onOpenMap,
  onOpenLive,
}: {
  detail: NearMissEventDetail
  onOpenMap?: (segmentId: string) => void
  onOpenLive?: () => void
}) {
  const [reviewed, setReviewed] = useState(detail.reviewed)
  const [showAllTimeline, setShowAllTimeline] = useState(false)
  const timeline = showAllTimeline ? detail.timeline : detail.timeline.slice(0, 4)

  const download = () => {
    exportJson(detail, `${detail.id}.json`)
    toast.success('Event record exported', { description: `${detail.id}.json downloaded` })
  }

  return (
    <div className="flex flex-col gap-5 px-4 pb-8 sm:px-5">
      <section aria-label="Trajectory reconstruction" className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="eyebrow">Reconstructed trajectories</span>
          <span className="font-mono text-[10px] text-muted-foreground">normalised tracker space</span>
        </div>
        <TrajectorySnapshot
          objects={detail.objects}
          minDistanceM={detail.minDistanceM}
          riskLevel={detail.riskLevel}
        />
      </section>

      <section aria-label="Collision risk indicators" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <MetricTile
          icon={Crosshair}
          label="Predicted TTC"
          value={formatSeconds(detail.ttc)}
          hint={detail.ttc < 1.5 ? 'Below 1.5 s reaction margin' : 'Moderate reaction margin'}
        />
        <MetricTile
          icon={Clock}
          label="PET"
          value={detail.pet === null ? 'n/a' : formatSeconds(detail.pet)}
          hint={detail.pet === null ? 'Not measurable for this pass' : 'Post-encroachment time'}
        />
        <MetricTile
          icon={ShieldAlert}
          label="Risk score"
          value={`${detail.riskScore}/100`}
          hint={`${detail.riskLevel} risk classification`}
        />
        <MetricTile
          icon={Gauge}
          label="Min separation"
          value={`${detail.minDistanceM.toFixed(1)} m`}
          hint="Closest approach between tracks"
        />
        <MetricTile
          icon={ScanEye}
          label="Model confidence"
          value={`${Math.round(detail.confidence * 100)}%`}
          hint="Detection + tracking confidence"
        />
        <MetricTile
          icon={Video}
          label="Clip offset"
          value={`${detail.videoOffsetSec.toFixed(1)} s`}
          hint={`${detail.clipDurationSec}s evidence clip`}
        />
      </section>

      <section aria-label="Analytical explanation" className="rounded-xl border border-border bg-background/40 p-4">
        <div className="flex items-center gap-2">
          <span className="eyebrow">Why this was flagged</span>
        </div>
        <p className="mt-2.5 text-sm leading-relaxed text-foreground/90 text-pretty">
          {detail.explanation}
        </p>
        <div className="mt-4">
          <p className="eyebrow">Contributing factors</p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {detail.factors.map((factor) => (
              <li key={factor} className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" aria-hidden />
                {factor}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-label="Object tracking" className="flex flex-col gap-2">
        <span className="eyebrow">Object tracking</span>
        <div className="overflow-hidden rounded-lg border border-border">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Track</th>
                <th scope="col" className="px-3 py-2 font-medium">Class</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Speed</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Peak risk</th>
              </tr>
            </thead>
            <tbody>
              {detail.objects.map((object, index) => (
                <tr key={object.trackId} className={cn('border-t border-border/70', index === 0 && 'bg-risk-high/[0.03]')}>
                  <td className="px-3 py-2 font-mono text-foreground">{object.trackId}</td>
                  <td className="px-3 py-2 text-muted-foreground">{ROAD_USER_LABELS[object.type]}</td>
                  <td className="px-3 py-2 text-right font-mono tabular text-foreground/90">
                    {object.speedKmh} km/h
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular text-foreground/90">
                    {object.maxRiskScore}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-label="Event timeline" className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="eyebrow">Event timeline</span>
          <span className="font-mono text-[10px] text-muted-foreground">seconds relative to flag</span>
        </div>
        <ol className="relative ml-1 flex flex-col gap-0 border-l border-border pl-4">
          {timeline.map((step, index) => (
            <li key={step.label} className="relative pb-4 last:pb-0">
              <span
                className={cn(
                  'absolute top-1 -left-[21px] size-2.5 rounded-full border-2 border-card',
                  index === detail.timeline.findIndex((s) => s.offsetSec === 0)
                    ? 'bg-risk-high'
                    : 'bg-primary/70',
                )}
                aria-hidden
              />
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-xs font-medium text-foreground">{step.label}</p>
                <span className="font-mono text-[10px] text-muted-foreground tabular">
                  {step.offsetSec > 0 ? '+' : ''}
                  {step.offsetSec.toFixed(1)} s
                </span>
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{step.detail}</p>
            </li>
          ))}
        </ol>
        {detail.timeline.length > 4 && (
          <button
            type="button"
            onClick={() => setShowAllTimeline((value) => !value)}
            className="self-start text-[11px] font-medium text-primary transition-opacity hover:opacity-80 focus-ring"
          >
            {showAllTimeline ? 'Show fewer steps' : `Show all ${detail.timeline.length} steps`}
          </button>
        )}
      </section>

      <section aria-label="Video evidence" className="rounded-xl border border-border bg-background/40 p-4">
        <span className="eyebrow">Video evidence</span>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
          <div>
            <dt className="text-muted-foreground">Camera</dt>
            <dd className="mt-0.5 font-mono text-foreground">{detail.cameraId}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Video ID</dt>
            <dd className="mt-0.5 font-mono text-[11px] break-all text-foreground">{detail.videoId}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Recorded</dt>
            <dd className="mt-0.5 text-foreground">{formatDate(detail.timestamp)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Local time</dt>
            <dd className="mt-0.5 font-mono text-foreground">{formatClock(detail.timestamp)} IST</dd>
          </div>
        </dl>
        <p className="mt-3 rounded-lg border border-dashed border-border px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
          Evidence clips stream from the inference backend when connected. This workspace renders the
          tracker reconstruction and metadata from the demonstration dataset.
        </p>
        {onOpenLive && (
          <Button variant="outline" size="sm" className="mt-3 h-8" onClick={onOpenLive}>
            <Activity className="size-3.5" aria-hidden />
            Open in Live Intelligence
          </Button>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <Button
          variant={reviewed ? 'secondary' : 'default'}
          size="sm"
          className="h-9"
          onClick={() => {
            setReviewed((value) => !value)
            toast.success(reviewed ? 'Review mark removed' : 'Event marked as reviewed', {
              description: detail.id,
            })
          }}
        >
          <Check className="size-3.5" aria-hidden />
          {reviewed ? 'Reviewed' : 'Mark as reviewed'}
        </Button>
        <Button variant="outline" size="sm" className="h-9" onClick={download}>
          <FileJson className="size-3.5" aria-hidden />
          Export JSON
        </Button>
        {onOpenMap && (
          <Button
            variant="ghost"
            size="sm"
            className="h-9"
            onClick={() => onOpenMap(detail.segmentId)}
          >
            <MapPin className="size-3.5" aria-hidden />
            View corridor on map
          </Button>
        )}
      </div>
    </div>
  )
}

export function EventDetailSheet({
  eventId,
  onClose,
  onOpenMap,
  onOpenLive,
}: {
  eventId: string | null
  onClose: () => void
  onOpenMap?: (segmentId: string) => void
  onOpenLive?: () => void
}) {
  const { data, error, isLoading, mutate } = useSWR<NearMissEventDetail>(
    eventId ? apiPaths.eventDetail(eventId) : null,
  )

  return (
    <Sheet open={Boolean(eventId)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto border-l border-border bg-card p-0 sm:max-w-[560px]"
      >
        {isLoading && (
          <div className="flex flex-col gap-4 p-5" aria-busy="true" aria-label="Loading event detail">
            <SkeletonBlock className="h-4 w-28" />
            <SkeletonBlock className="h-7 w-64" />
            <SkeletonBlock className="h-44 w-full" />
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 6 }).map((_, index) => (
                <SkeletonBlock key={index} className="h-20" />
              ))}
            </div>
            <SkeletonBlock className="h-28 w-full" />
          </div>
        )}

        {error && !isLoading && (
          <div className="flex flex-col gap-3 p-5">
            <SheetTitle className="text-base">Event unavailable</SheetTitle>
            <SheetDescription className="text-sm text-muted-foreground">
              {error instanceof Error ? error.message : 'The event record could not be loaded.'}
            </SheetDescription>
            <Button variant="outline" size="sm" className="self-start" onClick={() => mutate()}>
              Retry lookup
            </Button>
          </div>
        )}

        {data && (
          <>
            <header className="sticky top-0 z-10 border-b border-border bg-card/95 px-4 pt-5 pb-4 backdrop-blur sm:px-5">
              <div className="flex items-center gap-2 pr-8">
                <span className="font-mono text-[11px] tracking-[0.08em] text-primary">{data.id}</span>
                <RiskBadge level={data.riskLevel} label={`${data.riskLevel} risk`} />
                {data.reviewed && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    <Check className="size-2.5" aria-hidden />
                    Reviewed
                  </span>
                )}
              </div>
              <SheetTitle className="mt-2 text-xl font-semibold tracking-tight text-foreground">
                {data.interactionLabel}
              </SheetTitle>
              <SheetDescription className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3" aria-hidden />
                  {data.roadName}
                </span>
                <span>{data.segmentName}</span>
                <span className="font-mono">{formatDateTime(data.timestamp)} IST</span>
                <span>{ZONE_LABELS[data.zone]} zone</span>
              </SheetDescription>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                  {CONFLICT_LABELS[data.conflictType]}
                </span>
                {data.users.map((user, index) => (
                  <span key={`${user}-${index}`} className="rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                    {ROAD_USER_LABELS[user]}
                  </span>
                ))}
              </div>
            </header>
            <DetailBody detail={data} onOpenMap={onOpenMap} onOpenLive={onOpenLive} />
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
