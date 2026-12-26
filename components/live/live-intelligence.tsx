'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Activity,
  Bike,
  Car,
  CircleAlert,
  Footprints,
  Pause,
  Play,
  RotateCcw,
  ScanSearch,
  ShieldAlert,
  Truck,
  Upload,
  Video,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { EmptyState, RiskBadge } from '@/components/controls'
import { Panel, PanelHeader } from '@/components/panel'
import { DemoFeedCanvas, type FeedOptions } from '@/components/live/demo-feed-canvas'
import { ROAD_USER_LABELS } from '@/lib/data/catalog'
import { formatBytes, formatClock } from '@/lib/format'
import {
  SCENE_DURATION,
  getSceneIncidents,
  sampleScene,
  type SceneIncident,
} from '@/lib/live/simulator'
import type { RoadUserType } from '@/lib/types'
import { cn } from '@/lib/utils'

const USER_ICONS: Record<RoadUserType, typeof Car> = {
  car: Car,
  two_wheeler: Bike,
  heavy_vehicle: Truck,
  pedestrian: Footprints,
}

const RISK_TEXT_CLASS = {
  low: 'text-risk-low',
  medium: 'text-risk-medium',
  high: 'text-risk-high',
} as const

const RISK_BG_CLASS = {
  low: 'bg-risk-low',
  medium: 'bg-risk-medium',
  high: 'bg-risk-high',
} as const

function sceneTime(seconds: number) {
  const safe = Math.max(0, seconds)
  const mins = Math.floor(safe / 60)
  const secs = safe - mins * 60
  return `${String(mins).padStart(2, '0')}:${secs.toFixed(1).padStart(4, '0')}`
}

function ToggleChip({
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
        'h-7 rounded-md border px-2.5 font-mono text-[10px] tracking-[0.06em] uppercase transition-colors focus-ring',
        active
          ? 'border-primary/40 bg-primary/10 text-primary'
          : 'border-border bg-background/40 text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}

function TimelineTrack({
  time,
  incidents,
  onSeek,
}: {
  time: number
  incidents: SceneIncident[]
  onSeek: (time: number) => void
}) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const handlePointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect) return
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    onSeek(ratio * SCENE_DURATION)
  }

  return (
    <div className="px-4 pt-4 pb-2 sm:px-5">
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Scene timeline"
        aria-valuemin={0}
        aria-valuemax={SCENE_DURATION}
        aria-valuenow={Number(time.toFixed(1))}
        aria-valuetext={`${sceneTime(time)} of ${sceneTime(SCENE_DURATION)}`}
        onPointerDown={handlePointer}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') onSeek(Math.min(SCENE_DURATION, time + 1))
          if (event.key === 'ArrowLeft') onSeek(Math.max(0, time - 1))
        }}
        className="relative h-11 w-full cursor-pointer touch-none select-none rounded-lg border border-border/70 bg-background/50 focus-ring"
      >
        <div className="absolute inset-x-2 top-1/2 h-1 -translate-y-1/2 rounded-full bg-muted" />
        {incidents.map((incident) => (
          <button
            key={incident.id}
            type="button"
            title={`${incident.id} · ${sceneTime(incident.peakTime)} · ${incident.level} risk`}
            aria-label={`Jump to ${incident.id} at ${sceneTime(incident.peakTime)}`}
            onPointerDown={(event) => {
              event.stopPropagation()
              onSeek(incident.start)
            }}
            className={cn(
              'absolute top-1/2 h-5 -translate-y-1/2 rounded-sm border opacity-80 transition-opacity hover:opacity-100',
              incident.level === 'high'
                ? 'border-risk-high/60 bg-risk-high/30'
                : incident.level === 'medium'
                  ? 'border-risk-medium/60 bg-risk-medium/30'
                  : 'border-risk-low/60 bg-risk-low/25',
            )}
            style={{
              left: `${(incident.start / SCENE_DURATION) * 100}%`,
              width: `${Math.max(1.6, ((incident.end - incident.start) / SCENE_DURATION) * 100)}%`,
            }}
          />
        ))}
        <div
          className="pointer-events-none absolute top-1 bottom-1 w-0.5 -translate-x-1/2 rounded bg-primary shadow-[0_0_10px_rgba(34,211,238,0.8)]"
          style={{ left: `${(time / SCENE_DURATION) * 100}%` }}
        >
          <span className="absolute -top-0.5 left-1/2 size-2 -translate-x-1/2 rounded-full bg-primary" />
        </div>
        {[0, 15, 30, 45, 60].map((mark) => (
          <span
            key={mark}
            className="pointer-events-none absolute bottom-1 font-mono text-[9px] text-muted-foreground/80"
            style={{ left: `${(mark / SCENE_DURATION) * 100}%`, transform: mark === 0 ? 'none' : mark === 60 ? 'translateX(-100%)' : 'translateX(-50%)' }}
          >
            {sceneTime(mark).replace('.0', '')}
          </span>
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-sm bg-risk-high/60" aria-hidden /> High risk
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-sm bg-risk-medium/60" aria-hidden /> Medium risk
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-0.5 rounded bg-primary" aria-hidden /> Playhead
        </span>
        <span className="ml-auto font-mono">{incidents.length} flagged segments · 60 s loop</span>
      </div>
    </div>
  )
}

export function LiveIntelligence() {
  const router = useRouter()
  const [mode, setMode] = useState<'demo' | 'upload'>('demo')
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [time, setTime] = useState(0)
  const [clock, setClock] = useState<string | null>(null)
  const [upload, setUpload] = useState<{ url: string; name: string; size: number } | null>(null)
  const [options, setOptions] = useState<FeedOptions>({
    boxes: true,
    trajectories: true,
    riskOverlay: true,
  })
  const timeRef = useRef(0)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const incidents = useMemo(() => getSceneIncidents(), [])
  const snapshot = useMemo(() => sampleScene(time), [time])

  useEffect(() => {
    if (mode !== 'demo' || !playing) return
    let last = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const delta = Math.min(0.1, (now - last) / 1000)
      last = now
      timeRef.current = (timeRef.current + delta * speed) % SCENE_DURATION
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [mode, playing, speed])

  useEffect(() => {
    if (mode !== 'demo') return
    const id = window.setInterval(() => setTime(timeRef.current), 100)
    return () => window.clearInterval(id)
  }, [mode])

  useEffect(() => {
    const update = () => setClock(formatClock(new Date()))
    update()
    const id = window.setInterval(update, 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    return () => {
      if (upload) URL.revokeObjectURL(upload.url)
    }
  }, [upload])

  const seek = (value: number) => {
    const next = Math.min(SCENE_DURATION - 0.05, Math.max(0, value))
    timeRef.current = next
    setTime(next)
  }

  const jumpToIncident = (incident: SceneIncident) => {
    setPlaying(false)
    seek(Math.max(0, incident.peakTime - 0.35))
  }

  const handleFile = (file: File | undefined) => {
    if (!file) return
    const allowed = ['mp4', 'avi', 'mov', 'm4v']
    const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
    if (!allowed.includes(extension)) {
      toast.error('Unsupported file type', { description: 'Upload an MP4, AVI or MOV clip.' })
      return
    }
    if (file.size > 500 * 1024 * 1024) {
      toast.error('File too large', { description: 'Keep demonstration clips under 500 MB.' })
      return
    }
    if (upload) URL.revokeObjectURL(upload.url)
    setUpload({ url: URL.createObjectURL(file), name: file.name, size: file.size })
    setMode('upload')
    setPlaying(false)
    toast.success('Footage loaded', {
      description: `${file.name} · ${formatBytes(file.size)} — overlays stay off until a backend is connected.`,
    })
  }

  const returnToDemo = () => {
    setMode('demo')
    setPlaying(true)
  }

  const activeAlerts = incidents.filter(
    (incident) => time >= incident.start - 1.2 && time <= incident.end + 4,
  )
  const visibleEntities = snapshot.entities
    .filter((entity) => entity.visible)
    .sort((a, b) => b.riskScore - a.riskScore)
  const totalObjects = visibleEntities.length
  const primary = snapshot.primary

  return (
    <div className="mx-auto w-full max-w-[1560px] px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <span className="eyebrow">Live intelligence</span>
          <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Live Video Intelligence
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground text-pretty">
            Monitor a junction feed with tracking overlays, trajectory prediction and collision-risk
            indicators. The detection panel is wired to an API-ready service layer.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="video/mp4,video/x-msvideo,video/avi,video/quicktime,.mp4,.avi,.mov"
            className="sr-only"
            onChange={(event) => {
              handleFile(event.target.files?.[0])
              event.target.value = ''
            }}
          />
          {mode === 'demo' ? (
            <Button variant="outline" size="lg" className="h-9" onClick={() => inputRef.current?.click()}>
              <Upload className="size-3.5" aria-hidden />
              Upload footage
            </Button>
          ) : (
            <>
              <Button variant="outline" size="lg" className="h-9" onClick={returnToDemo}>
                <RotateCcw className="size-3.5" aria-hidden />
                Return to demo feed
              </Button>
              <Button size="lg" className="h-9" onClick={() => router.push('/analysis')}>
                <ScanSearch className="size-3.5" aria-hidden />
                Run full analysis
              </Button>
            </>
          )}
        </div>
      </header>

      <div className="mt-5 grid gap-4 lg:grid-cols-12">
        {/* Primary feed */}
        <div className="min-w-0 lg:col-span-8">
          <Panel className="overflow-hidden">
            <div className="relative aspect-video w-full overflow-hidden bg-black">
              {mode === 'demo' ? (
                <>
                  <DemoFeedCanvas timeRef={timeRef} options={options} />

                  {/* Camera HUD */}
                  <div className="pointer-events-none absolute inset-0">
                    <div className="absolute top-3 left-3 flex items-center gap-2 rounded-md border border-white/10 bg-black/55 px-2 py-1 font-mono text-[10px] tracking-wide text-white/90 backdrop-blur-sm">
                      <span className="size-1.5 animate-pulse-dot rounded-full bg-red-500" aria-hidden />
                      SIM-FEED · JUNCTION 01
                    </div>
                    <div className="absolute top-3 right-3 flex items-center gap-2">
                      <span className="rounded-md border border-risk-medium/40 bg-black/55 px-2 py-1 font-mono text-[10px] tracking-[0.08em] text-risk-medium uppercase backdrop-blur-sm">
                        Simulated feed
                      </span>
                    </div>
                    <div className="absolute bottom-3 left-3 rounded-md bg-black/50 px-2 py-1 font-mono text-[10px] text-white/75 backdrop-blur-sm">
                      13.0441°N · 80.2564°E · CAM-DEMO-01
                    </div>
                    <div className="absolute right-3 bottom-3 rounded-md bg-black/50 px-2 py-1 font-mono text-[10px] text-white/75 backdrop-blur-sm">
                      {clock ?? '--:--:--'} IST · loop {sceneTime(time)}
                    </div>
                    {/* Corner brackets */}
                    {[
                      'top-2 left-2 border-t border-l',
                      'top-2 right-2 border-t border-r',
                      'bottom-2 left-2 border-b border-l',
                      'bottom-2 right-2 border-b border-r',
                    ].map((position) => (
                      <span
                        key={position}
                        className={cn('absolute size-4 border-white/25', position)}
                        aria-hidden
                      />
                    ))}
                  </div>

                  {options.riskOverlay && primary && primary.level !== 'low' && (
                    <div
                      role="status"
                      className={cn(
                        'pointer-events-none absolute top-1/2 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-lg border px-3 py-2 font-mono text-[11px] backdrop-blur-md',
                        primary.level === 'high'
                          ? 'border-risk-high/50 bg-risk-high/15 text-risk-high'
                          : 'border-risk-medium/50 bg-risk-medium/15 text-risk-medium',
                      )}
                    >
                      <CircleAlert className="size-3.5" aria-hidden />
                      PREDICTED CONFLICT · TTC {primary.ttc.toFixed(2)} s
                    </div>
                  )}
                </>
              ) : (
                upload && (
                  <>
                    <video
                      key={upload.url}
                      src={upload.url}
                      controls
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="absolute inset-0 h-full w-full bg-black object-contain"
                    />
                    <div className="pointer-events-none absolute top-3 left-3 rounded-md border border-white/10 bg-black/60 px-2 py-1 font-mono text-[10px] text-white/90 backdrop-blur-sm">
                      UPLOADED FOOTAGE · {upload.name}
                    </div>
                    <div className="pointer-events-none absolute top-3 right-3 rounded-md border border-risk-medium/40 bg-black/60 px-2 py-1 font-mono text-[10px] tracking-wide text-risk-medium uppercase backdrop-blur-sm">
                      Overlays off · backend not connected
                    </div>
                  </>
                )
              )}
            </div>

            {mode === 'demo' ? (
              <div className="border-t border-border bg-[#0b1220] px-3 py-3 sm:px-4">
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => setPlaying((value) => !value)}
                    aria-label={playing ? 'Pause feed' : 'Play feed'}
                    className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform hover:scale-105 focus-ring active:scale-95"
                  >
                    {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4 translate-x-px" aria-hidden />}
                  </button>
                  <button
                    type="button"
                    onClick={() => seek(0)}
                    aria-label="Restart scene"
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-ring"
                  >
                    <RotateCcw className="size-3.5" aria-hidden />
                  </button>
                  <span className="hidden font-mono text-[11px] text-muted-foreground tabular sm:inline">
                    {sceneTime(time)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={SCENE_DURATION}
                    step={0.05}
                    value={time}
                    onChange={(event) => seek(Number(event.target.value))}
                    aria-label="Seek within scene"
                    className="h-1.5 min-w-0 flex-1 cursor-pointer accent-[#22d3ee]"
                  />
                  <span className="hidden font-mono text-[11px] text-muted-foreground tabular sm:inline">
                    {sceneTime(SCENE_DURATION)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSpeed((value) => (value === 1 ? 1.5 : value === 1.5 ? 2 : 1))}
                    aria-label={`Playback speed ${speed}x`}
                    className="h-7 w-10 shrink-0 rounded-md border border-border bg-background/50 font-mono text-[10px] text-foreground transition-colors hover:border-primary/40 hover:text-primary focus-ring"
                  >
                    {speed}×
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Overlay layers">
                    <ToggleChip
                      active={options.boxes}
                      onClick={() => setOptions((value) => ({ ...value, boxes: !value.boxes }))}
                    >
                      Bounding boxes
                    </ToggleChip>
                    <ToggleChip
                      active={options.trajectories}
                      onClick={() =>
                        setOptions((value) => ({ ...value, trajectories: !value.trajectories }))
                      }
                    >
                      Trajectories
                    </ToggleChip>
                    <ToggleChip
                      active={options.riskOverlay}
                      onClick={() => setOptions((value) => ({ ...value, riskOverlay: !value.riskOverlay }))}
                    >
                      Risk overlay
                    </ToggleChip>
                  </div>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    Kinematics-derived demo · not model inference
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3 border-t border-border bg-[#0b1220] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Custom footage plays locally. Detection overlays, tracking and TTC scoring are not
                  inferred in the browser — connect the inference backend or run the clip through Video
                  Analysis.
                </p>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm" className="h-8" onClick={returnToDemo}>
                    <X className="size-3.5" aria-hidden />
                    Clear footage
                  </Button>
                </div>
              </div>
            )}
          </Panel>
        </div>

        {/* Intelligence panel */}
        <aside className="min-w-0 lg:col-span-4">
          <Panel className="flex h-full flex-col">
            <PanelHeader
              title="Scene Intelligence"
              description={mode === 'demo' ? 'Live frame telemetry from the simulated feed' : 'Awaiting inference backend'}
              actions={
                mode === 'demo' ? (
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-wide text-risk-low uppercase">
                    <span className="size-1.5 animate-pulse-dot rounded-full bg-risk-low" aria-hidden />
                    Streaming
                  </span>
                ) : (
                  <span className="font-mono text-[10px] tracking-wide text-risk-medium uppercase">Paused</span>
                )
              }
            />

            {mode === 'demo' ? (
              <div className="flex flex-col gap-4 px-4 py-4 sm:px-5">
                <div
                  className={cn(
                    'rounded-xl border p-3.5',
                    snapshot.level === 'high'
                      ? 'border-risk-high/30 bg-risk-high/[0.06]'
                      : snapshot.level === 'medium'
                        ? 'border-risk-medium/30 bg-risk-medium/[0.06]'
                        : 'border-border bg-background/40',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="eyebrow">Current risk level</span>
                    <RiskBadge level={snapshot.level} label={`${snapshot.level} risk`} />
                  </div>
                  <div className="mt-3 flex items-baseline justify-between">
                    <span className={cn('font-mono text-3xl leading-none font-medium tabular', RISK_TEXT_CLASS[snapshot.level])}>
                      {snapshot.score}
                      <span className="text-sm text-muted-foreground">/100</span>
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {primary ? `${primary.pedestrian.trackId} ↔ ${primary.vehicle.trackId}` : 'no conflicting pair'}
                    </span>
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn('h-full rounded-full transition-[width] duration-200', RISK_BG_CLASS[snapshot.level])}
                      style={{ width: `${Math.max(2, snapshot.score)}%` }}
                    />
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-border bg-background/40 p-3">
                    <dt className="font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase">
                      Closest veh–ped
                    </dt>
                    <dd className="mt-1.5 font-mono text-lg leading-none tabular text-foreground">
                      {snapshot.distanceM.toFixed(1)}
                      <span className="ml-1 text-xs text-muted-foreground">m</span>
                    </dd>
                  </div>
                  <div className="rounded-lg border border-border bg-background/40 p-3">
                    <dt className="font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase">
                      Estimated TTC
                    </dt>
                    <dd className="mt-1.5 font-mono text-lg leading-none tabular text-foreground">
                      {snapshot.ttc === null ? '—' : snapshot.ttc.toFixed(2)}
                      {snapshot.ttc !== null && <span className="ml-1 text-xs text-muted-foreground">s</span>}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-border bg-background/40 p-3">
                    <dt className="font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase">
                      Active tracking IDs
                    </dt>
                    <dd className="mt-1.5 font-mono text-lg leading-none tabular text-foreground">
                      {visibleEntities.length}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-border bg-background/40 p-3">
                    <dt className="font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase">
                      Objects in frame
                    </dt>
                    <dd className="mt-1.5 font-mono text-lg leading-none tabular text-foreground">
                      {totalObjects}
                    </dd>
                  </div>
                </dl>

                <div>
                  <p className="eyebrow">Detected objects</p>
                  <ul className="mt-2 grid grid-cols-2 gap-2">
                    {(['car', 'two_wheeler', 'pedestrian', 'heavy_vehicle'] as RoadUserType[]).map((kind) => {
                      const Icon = USER_ICONS[kind]
                      return (
                        <li
                          key={kind}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/30 px-2.5 py-2"
                        >
                          <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
                            <Icon className="size-3.5" aria-hidden />
                            {ROAD_USER_LABELS[kind]}
                          </span>
                          <span className="font-mono text-sm tabular text-foreground">
                            {snapshot.counts[kind]}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </div>

                <div>
                  <p className="eyebrow">Active tracking IDs</p>
                  <ul className="mt-2 max-h-[168px] space-y-1 overflow-y-auto pr-1">
                    {visibleEntities.map((entity) => (
                      <li
                        key={entity.trackId}
                        className={cn(
                          'flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5',
                          entity.riskLevel !== 'low'
                            ? entity.riskLevel === 'high'
                              ? 'border-risk-high/30 bg-risk-high/[0.05]'
                              : 'border-risk-medium/30 bg-risk-medium/[0.05]'
                            : 'border-transparent bg-background/30',
                        )}
                      >
                        <span className="font-mono text-[11px] text-foreground/90">{entity.trackId}</span>
                        <span className="flex items-center gap-2">
                          <span className="text-[10px] text-muted-foreground">
                            {ROAD_USER_LABELS[entity.kind]}
                          </span>
                          <span className="font-mono text-[10px] tabular text-muted-foreground">
                            {entity.riskScore > 0 ? entity.riskScore : ''}
                          </span>
                          <span
                            className={cn('size-1.5 rounded-full', RISK_BG_CLASS[entity.riskLevel])}
                            aria-hidden
                          />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="eyebrow">Active alerts</p>
                  {activeAlerts.length === 0 ? (
                    <p className="mt-2 rounded-lg border border-dashed border-border px-3 py-2.5 text-[11px] text-muted-foreground">
                      No active alerts in this frame. Upcoming risk moments are marked on the timeline.
                    </p>
                  ) : (
                    <ul className="mt-2 flex flex-col gap-1.5">
                      {activeAlerts.slice(0, 3).map((incident) => (
                        <li key={incident.id}>
                          <button
                            type="button"
                            onClick={() => jumpToIncident(incident)}
                            className={cn(
                              'flex w-full items-start gap-2 rounded-lg border px-3 py-2 text-left transition-colors focus-ring',
                              incident.level === 'high'
                                ? 'border-risk-high/30 bg-risk-high/[0.06] hover:bg-risk-high/[0.1]'
                                : 'border-risk-medium/30 bg-risk-medium/[0.06] hover:bg-risk-medium/[0.1]',
                            )}
                          >
                            <ShieldAlert
                              className={cn('mt-0.5 size-3.5 shrink-0', RISK_TEXT_CLASS[incident.level])}
                              aria-hidden
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block text-xs font-medium text-foreground">
                                {incident.id} · {incident.label}
                              </span>
                              <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">
                                peak {sceneTime(incident.peakTime)} · TTC {incident.ttc.toFixed(2)} s · score {incident.peakScore}
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <p className="mt-auto rounded-lg border border-dashed border-border px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
                  <Activity className="mr-1.5 inline size-3 text-primary" aria-hidden />
                  Scene geometry and bounding boxes are simulated locally; risk scores are derived from
                  the simulated kinematics. Connect a FastAPI inference service to stream real detections.
                </p>
              </div>
            ) : (
              <div className="flex flex-1 flex-col gap-4 px-4 py-5 sm:px-5">
                <EmptyState
                  icon={Video}
                  title="No live detections for custom footage"
                  description="The browser previews your clip only. Object detection, tracking and TTC scoring run on the inference backend — use Video Analysis to queue a job."
                />
                <div className="rounded-lg border border-border bg-background/40 p-3 text-[11px] leading-relaxed text-muted-foreground">
                  <p className="font-medium text-foreground">Connected overlays will include</p>
                  <ul className="mt-2 flex flex-col gap-1">
                    <li>· Bounding boxes with persistent tracking IDs</li>
                    <li>· Predicted trajectories and conflict points</li>
                    <li>· Frame-level risk scores and TTC estimates</li>
                    <li>· Active alerts streamed over the API</li>
                  </ul>
                </div>
                <Button className="h-9" onClick={() => router.push('/analysis')}>
                  <ScanSearch className="size-3.5" aria-hidden />
                  Queue in Video Analysis
                </Button>
              </div>
            )}
          </Panel>
        </aside>

        {/* Timeline + history below the feed */}
        {mode === 'demo' && (
          <div className="min-w-0 lg:col-span-8">
            <Panel>
              <PanelHeader
                title="Event Timeline"
                description="Flagged risk segments across the 60-second scene loop — click a marker to jump"
                actions={
                  <span className="hidden font-mono text-[10px] text-muted-foreground sm:inline">
                    playhead {sceneTime(time)}
                  </span>
                }
              />
              <TimelineTrack time={time} incidents={incidents} onSeek={seek} />
              <div className="flex gap-2 overflow-x-auto border-t border-border/70 px-4 py-3 sm:px-5">
                {incidents.map((incident) => (
                  <button
                    key={incident.id}
                    type="button"
                    onClick={() => jumpToIncident(incident)}
                    className={cn(
                      'flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1.5 font-mono text-[10px] transition-colors focus-ring',
                      incident.level === 'high'
                        ? 'border-risk-high/30 bg-risk-high/[0.06] text-risk-high hover:bg-risk-high/[0.12]'
                        : 'border-risk-medium/30 bg-risk-medium/[0.06] text-risk-medium hover:bg-risk-medium/[0.12]',
                    )}
                  >
                    <span>{incident.id}</span>
                    <span className="text-foreground/80">{sceneTime(incident.peakTime)}</span>
                    <span className="uppercase">{incident.level}</span>
                  </button>
                ))}
              </div>
            </Panel>
          </div>
        )}

        {mode === 'demo' && (
          <>
            <div className="min-w-0 lg:col-span-4">
              <Panel className="h-full">
                <PanelHeader title="Risk Alerts" description="Interactions crossing the alert threshold in this loop" />
                <ul className="divide-y divide-border/60">
                  {incidents
                    .slice()
                    .sort((a, b) => a.peakTime - b.peakTime)
                    .map((incident) => (
                      <li key={incident.id}>
                        <button
                          type="button"
                          onClick={() => jumpToIncident(incident)}
                          className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent/35 focus-ring sm:px-5"
                        >
                          <span
                            className={cn('size-2 shrink-0 rounded-full', RISK_BG_CLASS[incident.level])}
                            aria-hidden
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-medium text-foreground">
                              {incident.label}
                            </span>
                            <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">
                              {sceneTime(incident.peakTime)} · TTC {incident.ttc.toFixed(2)} s · {incident.trackIds.join(' ↔ ')}
                            </span>
                          </span>
                          <span className={cn('font-mono text-xs tabular', RISK_TEXT_CLASS[incident.level])}>
                            {incident.peakScore}
                          </span>
                        </button>
                      </li>
                    ))}
                </ul>
                <p className="border-t border-border/70 px-4 py-2.5 text-[11px] text-muted-foreground sm:px-5">
                  Alerts are computed from the simulated trajectories and are not real road observations.
                </p>
              </Panel>
            </div>

            <div className="min-w-0 lg:col-span-8">
              <Panel>
                <PanelHeader
                  title="Detection History"
                  description="Flagged incidents recorded in the current simulated loop"
                />
                <div className="relative overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left">
                    <thead>
                      <tr className="border-b border-border/60 font-mono text-[10px] tracking-[0.1em] text-muted-foreground uppercase">
                        <th scope="col" className="px-4 py-2.5 font-medium sm:pl-5">Incident</th>
                        <th scope="col" className="px-3 py-2.5 font-medium">Scene time</th>
                        <th scope="col" className="px-3 py-2.5 font-medium">Interaction</th>
                        <th scope="col" className="px-3 py-2.5 font-medium">Tracks</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-medium">TTC</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-medium">Peak risk</th>
                        <th scope="col" className="px-4 py-2.5 text-right font-medium sm:pr-5">Review</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {incidents.map((incident) => (
                        <tr key={incident.id} className="transition-colors hover:bg-accent/30">
                          <td className="px-4 py-2.5 font-mono text-[11px] text-primary sm:pl-5">{incident.id}</td>
                          <td className="px-3 py-2.5 font-mono text-[11px] tabular text-foreground/90">
                            {sceneTime(incident.peakTime)}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-foreground/90">{incident.label}</td>
                          <td className="px-3 py-2.5 font-mono text-[10px] text-muted-foreground">
                            {incident.trackIds.join(' ↔ ')}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-[11px] tabular text-foreground/90">
                            {incident.ttc.toFixed(2)} s
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <RiskBadge level={incident.level} label={`${incident.peakScore} · ${incident.level}`} />
                          </td>
                          <td className="px-4 py-2.5 text-right sm:pr-5">
                            <button
                              type="button"
                              onClick={() => jumpToIncident(incident)}
                              className="inline-flex h-7 items-center rounded-md border border-border px-2 text-[11px] font-medium text-foreground/85 transition-colors hover:border-primary/40 hover:text-primary focus-ring"
                            >
                              Jump to frame
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="border-t border-border/70 px-4 py-2.5 text-[11px] text-muted-foreground sm:px-5">
                  Upload footage above to switch the player to your own clip. The analysis queue converts
                  uploaded footage into the same incident schema via the backend API.
                </p>
              </Panel>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
