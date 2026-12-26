'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import useSWR from 'swr'
import { useRouter } from 'next/navigation'
import {
  Activity,
  Bike,
  Car,
  Check,
  CircleAlert,
  FileDown,
  FileSpreadsheet,
  Film,
  Footprints,
  Gauge,
  Loader2,
  Play,
  RotateCcw,
  ScanSearch,
  ShieldAlert,
  Sparkles,
  Truck,
  Upload,
  Video,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState, RiskBadge } from '@/components/controls'
import { Panel, PanelHeader } from '@/components/panel'
import { DemoFeedCanvas } from '@/components/live/demo-feed-canvas'
import { api } from '@/lib/api'
import { formatBytes, formatDateTime, formatDuration, formatSeconds } from '@/lib/format'
import { exportJson, exportEventsCsv } from '@/lib/report'
import { exportVideoReportPdf } from '@/lib/video-report'
import type {
  AnalysisConfig,
  NearMissEvent,
  RiskLevel,
  RoadUserType,
  VideoAnalysisResult,
  VideoJobStage,
  VideoJobStatus,
} from '@/lib/types'
import { cn } from '@/lib/utils'

const MAX_BYTES = 500 * 1024 * 1024
const ALLOWED_EXTENSIONS = ['mp4', 'avi', 'mov']

const DEFAULT_CONFIG: AnalysisConfig = {
  vehicleDetection: true,
  pedestrianDetection: true,
  nearMissDetection: true,
  vehicleTracking: true,
  ttcRiskAssessment: true,
}

const CONFIG_ITEMS: {
  key: keyof AnalysisConfig
  label: string
  description: string
}[] = [
  { key: 'vehicleDetection', label: 'Vehicle detection', description: 'Cars, two-wheelers and heavy vehicles per frame' },
  { key: 'pedestrianDetection', label: 'Pedestrian detection', description: 'Footpath and crossing pedestrian tracks' },
  { key: 'nearMissDetection', label: 'Near-miss detection', description: 'Flag conflicting paths below the safety margin' },
  { key: 'vehicleTracking', label: 'Vehicle tracking', description: 'Persistent tracking IDs across frames' },
  { key: 'ttcRiskAssessment', label: 'TTC-based risk assessment', description: 'Time-to-collision scoring and classification' },
]

const STAGE_ROWS: { stage: VideoJobStage; label: string; threshold: number }[] = [
  { stage: 'uploading', label: 'Upload', threshold: 16 },
  { stage: 'decoding', label: 'Decode frames', threshold: 32 },
  { stage: 'detecting', label: 'Detect road users', threshold: 66 },
  { stage: 'tracking', label: 'Track trajectories', threshold: 84 },
  { stage: 'scoring', label: 'Score collision risk', threshold: 100 },
  { stage: 'complete', label: 'Analysis complete', threshold: 100 },
]

const OBJECT_ICONS: Record<RoadUserType, typeof Car> = {
  car: Car,
  two_wheeler: Bike,
  heavy_vehicle: Truck,
  pedestrian: Footprints,
}

interface FileInfo {
  name: string
  size: number
  url: string | null
  durationSec: number
  isDemo: boolean
}

function ConfigToggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  label: string
  description: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors focus-ring',
        checked
          ? 'border-primary/30 bg-primary/[0.05]'
          : 'border-border bg-background/30 hover:border-border/80',
      )}
    >
      <span className="min-w-0">
        <span className="block text-xs font-medium text-foreground">{label}</span>
        <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">{description}</span>
      </span>
      <span
        className={cn(
          'relative h-5 w-9 shrink-0 rounded-full transition-colors',
          checked ? 'bg-primary' : 'bg-muted',
        )}
        aria-hidden
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 size-4 rounded-full bg-foreground shadow transition-transform',
            checked && 'translate-x-4',
          )}
        />
      </span>
    </button>
  )
}

function MetricTile({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Car
  label: string
  value: string
  hint: string
}) {
  return (
    <div className="surface rounded-xl border border-border p-4">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] tracking-[0.1em] text-muted-foreground uppercase">{label}</span>
        <Icon className="size-3.5 text-primary" aria-hidden />
      </div>
      <p className="mt-3 font-mono text-2xl leading-none font-medium tabular text-foreground">{value}</p>
      <p className="mt-2 text-[11px] text-muted-foreground">{hint}</p>
    </div>
  )
}

export function AnalysisWorkbench() {
  const router = useRouter()
  const [fileInfo, setFileInfo] = useState<FileInfo | null>(null)
  const [dragging, setDragging] = useState(false)
  const [config, setConfig] = useState<AnalysisConfig>(DEFAULT_CONFIG)
  const [submitting, setSubmitting] = useState(false)
  const [job, setJob] = useState<{ videoId: string; status: VideoJobStatus } | null>(null)
  const [result, setResult] = useState<VideoAnalysisResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selectedIncident, setSelectedIncident] = useState<number>(0)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const resultsRequestedRef = useRef(false)
  const demoTimeRef = useRef(16.5)

  const { data: statusData } = useSWR<VideoJobStatus>(
    job && !result ? `/api/videos/${job.videoId}/status` : null,
    { refreshInterval: 700 },
  )
  const status = statusData ?? job?.status ?? null

  const phase = result ? 'complete' : job ? 'processing' : fileInfo ? 'ready' : 'idle'

  useEffect(() => {
    if (!job || result || !status || resultsRequestedRef.current) return
    if (status.stage !== 'complete') return
    resultsRequestedRef.current = true
    api
      .videoResults(job.videoId, {
        filename: fileInfo?.name,
        durationSec: fileInfo ? Math.round(fileInfo.durationSec) : undefined,
      })
      .then((data) => {
        setResult(data)
        toast.success('Analysis complete', {
          description: `${data.nearMissIncidents} incidents · ${data.highRiskInteractions} high risk in ${data.filename}`,
        })
      })
      .catch((requestError: unknown) => {
        resultsRequestedRef.current = false
        setError(requestError instanceof Error ? requestError.message : 'Results could not be loaded.')
      })
  }, [job, status, result, fileInfo])

  useEffect(() => {
    return () => {
      if (fileInfo?.url) URL.revokeObjectURL(fileInfo.url)
    }
    // Only revoke on unmount; replacing files revokes explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const acceptFile = (file: File | undefined) => {
    if (!file) return
    const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      toast.error('Unsupported format', { description: 'Use an MP4, AVI or MOV clip.' })
      return
    }
    if (file.size > MAX_BYTES) {
      toast.error('Clip too large', { description: 'Keep uploads under 500 MB.' })
      return
    }
    if (fileInfo?.url) URL.revokeObjectURL(fileInfo.url)
    setFileInfo({
      name: file.name,
      size: file.size,
      url: URL.createObjectURL(file),
      durationSec: 90,
      isDemo: false,
    })
    setJob(null)
    setResult(null)
    setError(null)
    resultsRequestedRef.current = false
  }

  const loadDemoClip = () => {
    if (fileInfo?.url) URL.revokeObjectURL(fileInfo.url)
    setFileInfo({
      name: 'demo-junction-01.mp4',
      size: 18_400_000,
      url: null,
      durationSec: 60,
      isDemo: true,
    })
    setJob(null)
    setResult(null)
    setError(null)
    resultsRequestedRef.current = false
    toast.info('Demo clip loaded', {
      description: 'A 60-second simulated junction clip is ready for the analysis queue.',
    })
  }

  const clearFile = () => {
    if (fileInfo?.url) URL.revokeObjectURL(fileInfo.url)
    setFileInfo(null)
    setJob(null)
    setResult(null)
    setError(null)
    resultsRequestedRef.current = false
  }

  const startAnalysis = async () => {
    if (!fileInfo) return
    setSubmitting(true)
    setError(null)
    setResult(null)
    resultsRequestedRef.current = false
    try {
      const response = await api.uploadVideo({
        filename: fileInfo.name,
        sizeBytes: fileInfo.size,
        durationSec: Math.round(fileInfo.durationSec || 90),
        config,
      })
      setJob({ videoId: response.videoId, status: response.status })
      toast.info('Analysis job queued', {
        description: 'Demonstration pipeline running — timing is simulated.',
      })
    } catch (requestError) {
      const message =
        requestError instanceof Error ? requestError.message : 'Upload could not be queued.'
      setError(message)
      toast.error('Upload failed', { description: message })
    } finally {
      setSubmitting(false)
    }
  }

  const seekVideo = (seconds: number) => {
    const element = videoRef.current
    if (!element) return
    element.currentTime = Math.max(0, Math.min(element.duration || seconds, seconds))
  }

  const jumpToIncident = (index: number) => {
    if (!result) return
    setSelectedIncident(index)
    seekVideo(result.incidents[index].timestampSec)
  }

  const csvEvents: NearMissEvent[] = useMemo(() => {
    if (!result) return []
    return result.incidents.map((incident) => ({
      id: incident.id,
      timestamp: new Date(result.processedAt).toISOString(),
      regionId: 'upload',
      segmentId: result.videoId,
      segmentName: result.filename,
      roadName: result.filename,
      zone: 'central',
      lat: 0,
      lng: 0,
      users: incident.users,
      interactionLabel: incident.label,
      conflictType: incident.users.includes('pedestrian')
        ? incident.users.includes('two_wheeler')
          ? 'pedestrian_two_wheeler'
          : 'pedestrian_vehicle'
        : incident.users.includes('two_wheeler')
          ? 'two_wheeler_vehicle'
          : 'vehicle_vehicle',
      riskLevel: incident.riskLevel,
      riskScore: incident.riskScore,
      ttc: incident.ttc,
      pet: null,
      confidence: 0.9,
      minDistanceM: 1,
      videoId: result.videoId,
      cameraId: 'UPLOAD',
      videoOffsetSec: incident.timestampSec,
      clipDurationSec: result.durationSec,
      reviewed: false,
    }))
  }, [result])

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <header className="max-w-2xl">
        <span className="eyebrow">Analysis queue</span>
        <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Video Analysis
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground text-pretty">
          Upload traffic footage, choose the detection pipeline, and turn a clip into near-miss
          incidents with risk indicators. Processing is simulated in demonstration mode.
        </p>
      </header>

      {error && (
        <ErrorState
          className="mt-5"
          message={error}
          onRetry={job ? undefined : startAnalysis}
        />
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-12">
        {/* Left column: upload, preview, config */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
          <Panel>
            <PanelHeader
              title="Footage"
              description="Drag and drop or browse for a clip"
              actions={
                <span className="font-mono text-[10px] text-muted-foreground">MP4 · AVI · MOV</span>
              }
            />
            <div className="flex flex-col gap-3 p-4 sm:p-5">
              {!fileInfo ? (
                <div
                  onDragOver={(event) => {
                    event.preventDefault()
                    setDragging(true)
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault()
                    setDragging(false)
                    acceptFile(event.dataTransfer.files?.[0])
                  }}
                  className={cn(
                    'flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-5 py-10 text-center transition-colors',
                    dragging
                      ? 'border-primary bg-primary/[0.07]'
                      : 'border-border bg-background/30 hover:border-primary/40',
                  )}
                >
                  <span className="flex size-11 items-center justify-center rounded-xl border border-border bg-card text-primary">
                    <Upload className="size-5" aria-hidden />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      Drop footage here or{' '}
                      <button
                        type="button"
                        onClick={() => inputRef.current?.click()}
                        className="text-primary underline-offset-4 hover:underline focus-ring"
                      >
                        browse files
                      </button>
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      MP4, AVI or MOV · up to 500 MB per clip · footage stays in your browser until
                      a backend is connected
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={loadDemoClip}
                    className="mt-1 inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:text-primary focus-ring"
                  >
                    <Sparkles className="size-3.5" aria-hidden />
                    Use demo clip instead
                  </button>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-3 rounded-lg border border-border bg-background/40 p-3">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-primary/25 bg-primary/10 text-primary">
                      <Film className="size-4" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{fileInfo.name}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                        {formatBytes(fileInfo.size)} · {formatDuration(fileInfo.durationSec)} ·{' '}
                        {fileInfo.isDemo ? 'Simulated clip' : 'Local preview'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={clearFile}
                    aria-label="Remove selected clip"
                    disabled={phase === 'processing'}
                    className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 focus-ring"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </div>
              )}

              <input
                ref={inputRef}
                type="file"
                accept="video/mp4,video/x-msvideo,video/avi,video/quicktime,.mp4,.avi,.mov"
                className="sr-only"
                onChange={(event) => {
                  acceptFile(event.target.files?.[0])
                  event.target.value = ''
                }}
              />

              <div className="flex flex-wrap gap-1.5">
                {['MP4', 'AVI', 'MOV'].map((format) => (
                  <span
                    key={format}
                    className="rounded-md border border-border bg-background/40 px-2 py-1 font-mono text-[10px] text-muted-foreground"
                  >
                    .{format.toLowerCase()}
                  </span>
                ))}
                <span className="rounded-md border border-border bg-background/40 px-2 py-1 font-mono text-[10px] text-muted-foreground">
                  max 500 MB
                </span>
                <span className="rounded-md border border-border bg-background/40 px-2 py-1 font-mono text-[10px] text-muted-foreground">
                  16:9 recommended
                </span>
              </div>
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title="Analysis Configuration"
              description="Select the detectors and indicators to run"
              actions={
                <button
                  type="button"
                  onClick={() => setConfig(DEFAULT_CONFIG)}
                  disabled={phase === 'processing'}
                  className="text-[11px] text-primary transition-opacity hover:opacity-80 disabled:opacity-40 focus-ring"
                >
                  Reset defaults
                </button>
              }
            />
            <div className="flex flex-col gap-2 p-4 sm:p-5">
              {CONFIG_ITEMS.map((item) => (
                <ConfigToggle
                  key={item.key}
                  checked={config[item.key]}
                  onChange={(value) => setConfig((current) => ({ ...current, [item.key]: value }))}
                  label={item.label}
                  description={item.description}
                />
              ))}
              <Button
                size="lg"
                className="mt-2 h-10 w-full"
                onClick={startAnalysis}
                disabled={!fileInfo || submitting || phase === 'processing' || phase === 'complete'}
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <ScanSearch className="size-4" aria-hidden />
                )}
                {phase === 'processing' ? 'Analysis running…' : submitting ? 'Queuing job…' : 'Start analysis'}
              </Button>
              <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                Jobs post to <code className="font-mono text-foreground/80">POST /api/videos/upload</code> and
                poll <code className="font-mono text-foreground/80">/status</code>. Timing is simulated in
                demonstration mode.
              </p>
            </div>
          </Panel>
        </div>

        {/* Right column: preview / process / results */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
          {phase === 'idle' && (
            <Panel className="flex flex-1 flex-col">
              <PanelHeader title="Preview & results" description="Your clip preview and analysis output appear here" />
              <div className="flex flex-1 items-center justify-center p-6">
                <EmptyState
                  icon={Video}
                  title="No footage loaded yet"
                  description="Add a clip or load the demo junction clip to preview the analysis experience. Results include incident timestamps, TTC estimates and a downloadable report."
                  action={
                    <Button variant="outline" size="sm" onClick={loadDemoClip}>
                      <Sparkles className="size-3.5" aria-hidden />
                      Load demo clip
                    </Button>
                  }
                  className="w-full max-w-md py-12"
                />
              </div>
            </Panel>
          )}

          {phase === 'ready' && fileInfo && (
            <Panel className="overflow-hidden">
              <PanelHeader
                title="Video Preview"
                description={`${fileInfo.name} · ${formatDuration(fileInfo.durationSec)}`}
              />
              <div className="relative aspect-video w-full overflow-hidden bg-black">
                {fileInfo.url ? (
                  <video
                    ref={videoRef}
                    src={fileInfo.url}
                    controls
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={(event) => {
                      const duration = event.currentTarget.duration
                      if (Number.isFinite(duration) && duration > 0) {
                        setFileInfo((current) =>
                          current ? { ...current, durationSec: Math.round(duration) } : current,
                        )
                      }
                    }}
                    className="absolute inset-0 h-full w-full object-contain"
                  />
                ) : (
                  <>
                    <DemoFeedCanvas timeRef={demoTimeRef} options={{ boxes: true, trajectories: true, riskOverlay: false }} />
                    <div className="pointer-events-none absolute top-3 left-3 rounded-md border border-white/10 bg-black/60 px-2 py-1 font-mono text-[10px] text-white/90 backdrop-blur-sm">
                      DEMO CLIP · JUNCTION 01 · 60s
                    </div>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-[11px] text-muted-foreground sm:px-5">
                <span>Ready for analysis — select detectors on the left and start the job.</span>
                <span className="font-mono">{Object.values(config).filter(Boolean).length}/5 modules enabled</span>
              </div>
            </Panel>
          )}

          {phase === 'processing' && status && (
            <Panel>
              <PanelHeader
                title="Processing Footage"
                description={`${fileInfo?.name ?? 'Uploaded clip'} · job ${job?.videoId}`}
                actions={
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-wide text-primary uppercase">
                    <Loader2 className="size-3 animate-spin" aria-hidden />
                    Running
                  </span>
                }
              />
              <div className="flex flex-col gap-5 p-4 sm:p-5">
                <div className="relative aspect-[16/7] w-full overflow-hidden rounded-lg border border-border bg-[#070b12]">
                  {fileInfo?.url ? (
                    <video src={fileInfo.url} muted playsInline className="absolute inset-0 h-full w-full object-cover opacity-45" />
                  ) : (
                    <DemoFeedCanvas timeRef={demoTimeRef} options={{ boxes: true, trajectories: false, riskOverlay: false }} />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />
                  <div className="absolute inset-x-4 bottom-4">
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <p className="font-mono text-[10px] tracking-[0.14em] text-primary uppercase">
                          {status.stage}
                        </p>
                        <p className="mt-1 text-sm text-foreground">{status.message}</p>
                      </div>
                      <span className="font-mono text-3xl leading-none font-medium tabular text-foreground">
                        {Math.round(status.progress)}
                        <span className="text-sm text-muted-foreground">%</span>
                      </span>
                    </div>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-[width] duration-500"
                        style={{ width: `${status.progress}%` }}
                      />
                    </div>
                  </div>
                  <div className="pointer-events-none absolute top-3 left-3 rounded-md border border-primary/30 bg-black/60 px-2 py-1 font-mono text-[10px] text-primary backdrop-blur-sm">
                    DEMONSTRATION PIPELINE
                  </div>
                  <div
                    className="pointer-events-none absolute inset-x-0 h-16 animate-pulse bg-gradient-to-b from-primary/10 to-transparent"
                    style={{ top: `${Math.min(88, status.progress)}%` }}
                    aria-hidden
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-[1.2fr_1fr]">
                  <ol className="flex flex-col gap-1.5">
                    {STAGE_ROWS.map((row, index) => {
                      const rawIndex = STAGE_ROWS.findIndex((item) => item.stage === status.stage)
                      const stageIndex = rawIndex === -1 ? 0 : rawIndex
                      const done = status.stage === 'complete' ? index < STAGE_ROWS.length - 1 : index < stageIndex
                      const active = !done && index === stageIndex
                      return (
                        <li
                          key={row.stage}
                          className={cn(
                            'flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs',
                            active
                              ? 'border-primary/30 bg-primary/[0.06] text-foreground'
                              : done
                                ? 'border-transparent text-foreground/80'
                                : 'border-transparent text-muted-foreground/70',
                          )}
                        >
                          <span
                            className={cn(
                              'flex size-5 shrink-0 items-center justify-center rounded-full border font-mono text-[10px]',
                              done
                                ? 'border-risk-low/40 bg-risk-low/15 text-risk-low'
                                : active
                                  ? 'border-primary/50 bg-primary/15 text-primary'
                                  : 'border-border text-muted-foreground',
                            )}
                          >
                            {done ? (
                              <Check className="size-3" aria-hidden />
                            ) : active ? (
                              <Loader2 className="size-3 animate-spin" aria-hidden />
                            ) : (
                              index + 1
                            )}
                          </span>
                          {row.label}
                          {active && (
                            <span className="ml-auto font-mono text-[10px] text-primary tabular">
                              {Math.round(status.stageProgress)}%
                            </span>
                          )}
                        </li>
                      )
                    })}
                  </ol>

                  <div className="flex flex-col gap-2">
                    <div className="rounded-lg border border-border bg-background/40 p-3">
                      <p className="font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase">
                        Frames processed
                      </p>
                      <p className="mt-1.5 font-mono text-lg tabular text-foreground">
                        {status.framesProcessed.toLocaleString('en-US')}
                        <span className="text-xs text-muted-foreground">
                          {' '}
                          / {status.framesTotal.toLocaleString('en-US')}
                        </span>
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-border bg-background/40 p-3">
                        <p className="font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase">
                          ETA
                        </p>
                        <p className="mt-1.5 font-mono text-lg tabular text-foreground">{status.etaSeconds}s</p>
                      </div>
                      <div className="rounded-lg border border-border bg-background/40 p-3">
                        <p className="font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase">
                          Modules
                        </p>
                        <p className="mt-1.5 font-mono text-lg tabular text-foreground">
                          {Object.values(status.config).filter(Boolean).length}/5
                        </p>
                      </div>
                    </div>
                    <p className="rounded-lg border border-dashed border-border px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
                      Demonstration mode: the job advances on a fixed clock. A connected inference
                      backend reports real stage progress from the same endpoints.
                    </p>
                  </div>
                </div>
              </div>
            </Panel>
          )}

          {phase === 'complete' && result && fileInfo && (
            <>
              <Panel>
                <PanelHeader
                  title="Annotated Preview & Results"
                  description={`${result.filename} · processed ${formatDateTime(result.processedAt)} IST`}
                  actions={
                    <RiskBadge
                      level={result.highRiskInteractions > 0 ? 'high' : result.nearMissIncidents > 0 ? 'medium' : 'low'}
                      label={`${result.nearMissIncidents} incidents`}
                    />
                  }
                />
                <div className="relative aspect-video w-full overflow-hidden bg-black">
                  {fileInfo.url ? (
                    <video
                      ref={videoRef}
                      src={fileInfo.url}
                      controls
                      playsInline
                      className="absolute inset-0 h-full w-full object-contain"
                    />
                  ) : (
                    <>
                      <DemoFeedCanvas timeRef={demoTimeRef} options={{ boxes: true, trajectories: true, riskOverlay: true }} />
                      <div className="pointer-events-none absolute top-3 left-3 rounded-md border border-white/10 bg-black/60 px-2 py-1 font-mono text-[10px] text-white/90 backdrop-blur-sm">
                        DEMO CLIP · FLAGGED FRAME
                      </div>
                    </>
                  )}
                </div>
                <div className="flex flex-col gap-2 border-t border-border px-4 py-3 sm:px-5">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>Incident markers along the clip</span>
                    <span className="font-mono tabular">
                      selected {formatDuration(result.incidents[selectedIncident]?.timestampSec ?? 0)}
                    </span>
                  </div>
                  <div className="relative h-8 w-full rounded-lg border border-border/70 bg-background/40">
                    {result.incidents.map((incident, index) => (
                      <button
                        key={incident.id}
                        type="button"
                        onClick={() => jumpToIncident(index)}
                        aria-label={`Jump to incident ${incident.id} at ${formatDuration(incident.timestampSec)}`}
                        title={`${incident.id} · ${formatDuration(incident.timestampSec)} · ${incident.riskLevel} risk`}
                        className={cn(
                          'absolute top-1/2 h-4 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-sm transition-all',
                          incident.riskLevel === 'high'
                            ? 'bg-risk-high'
                            : incident.riskLevel === 'medium'
                              ? 'bg-risk-medium'
                              : 'bg-risk-low',
                          index === selectedIncident ? 'h-6 w-2 opacity-100' : 'opacity-70 hover:opacity-100',
                        )}
                        style={{ left: `${(incident.timestampSec / Math.max(1, result.durationSec)) * 100}%` }}
                      />
                    ))}
                  </div>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Frame-level annotations render when the inference backend returns bounding boxes. The
                    markers above are the incident timestamps reported for this job.
                  </p>
                </div>
              </Panel>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <MetricTile
                  icon={ScanSearch}
                  label="Total objects"
                  value={result.totalObjects.toLocaleString('en-US')}
                  hint={`${result.framesAnalysed.toLocaleString('en-US')} frames analysed`}
                />
                <MetricTile
                  icon={CircleAlert}
                  label="Near-miss incidents"
                  value={String(result.nearMissIncidents)}
                  hint="Interactions crossing the alert threshold"
                />
                <MetricTile
                  icon={ShieldAlert}
                  label="High-risk interactions"
                  value={String(result.highRiskInteractions)}
                  hint="Risk score at or above 68/100"
                />
                <MetricTile
                  icon={Gauge}
                  label="Average TTC"
                  value={formatSeconds(result.avgTtc)}
                  hint="Mean predicted time-to-collision"
                />
              </div>

              <Panel>
                <PanelHeader
                  title="Detected Incidents"
                  description="Event timestamps and collision-risk indicators"
                  actions={
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8"
                        onClick={() => {
                          exportVideoReportPdf(result)
                          toast.success('Report downloaded', { description: 'PDF analysis report saved' })
                        }}
                      >
                        <FileDown className="size-3.5" aria-hidden />
                        Download report
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8"
                        onClick={() => {
                          const ok = exportEventsCsv(csvEvents, `analysis-${result.videoId}.csv`)
                          toast[ok ? 'success' : 'warning'](ok ? 'CSV exported' : 'Nothing to export')
                        }}
                      >
                        <FileSpreadsheet className="size-3.5" aria-hidden />
                        CSV
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8"
                        onClick={() => {
                          exportJson(result, `analysis-${result.videoId}.json`)
                          toast.success('JSON exported')
                        }}
                      >
                        JSON
                      </Button>
                    </div>
                  }
                />
                <div className="relative overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left">
                    <thead>
                      <tr className="border-b border-border/60 font-mono text-[10px] tracking-[0.1em] text-muted-foreground uppercase">
                        <th scope="col" className="px-4 py-2.5 font-medium sm:pl-5">Incident</th>
                        <th scope="col" className="px-3 py-2.5 font-medium">Timestamp</th>
                        <th scope="col" className="px-3 py-2.5 font-medium">Interaction</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-medium">TTC</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-medium">Risk</th>
                        <th scope="col" className="px-4 py-2.5 text-right font-medium sm:pr-5">Frame</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {result.incidents.map((incident, index) => (
                        <tr
                          key={incident.id}
                          className={cn(
                            'transition-colors',
                            index === selectedIncident ? 'bg-primary/[0.05]' : 'hover:bg-accent/30',
                          )}
                        >
                          <td className="px-4 py-2.5 font-mono text-[11px] text-primary sm:pl-5">{incident.id}</td>
                          <td className="px-3 py-2.5 font-mono text-[11px] tabular text-foreground/90">
                            {formatDuration(incident.timestampSec)}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-foreground/90">{incident.label}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-[11px] tabular text-foreground/90">
                            {formatSeconds(incident.ttc)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <RiskBadge level={incident.riskLevel} label={`${incident.riskScore} · ${incident.riskLevel}`} />
                          </td>
                          <td className="px-4 py-2.5 text-right sm:pr-5">
                            <button
                              type="button"
                              onClick={() => jumpToIncident(index)}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-[11px] text-foreground/85 transition-colors hover:border-primary/40 hover:text-primary focus-ring"
                            >
                              <Play className="size-3" aria-hidden />
                              Seek
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="grid gap-2 border-t border-border/70 px-4 py-4 sm:grid-cols-4 sm:px-5">
                  {result.objectBreakdown.map((item) => {
                    const Icon = OBJECT_ICONS[item.type]
                    return (
                      <div key={item.type} className="flex items-center justify-between rounded-lg border border-border/70 bg-background/30 px-3 py-2">
                        <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
                          <Icon className="size-3.5" aria-hidden />
                          {item.label}
                        </span>
                        <span className="font-mono text-sm tabular text-foreground">
                          {item.count.toLocaleString('en-US')}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </Panel>

              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="lg" className="h-9" onClick={clearFile}>
                  <RotateCcw className="size-3.5" aria-hidden />
                  Analyse another clip
                </Button>
                <Button variant="ghost" size="lg" className="h-9" onClick={() => router.push('/live')}>
                  <Activity className="size-3.5" aria-hidden />
                  Open live intelligence
                </Button>
                <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                  Sample pipeline output · job {result.videoId}
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
