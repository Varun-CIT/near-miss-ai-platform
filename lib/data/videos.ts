import { ROAD_USER_LABELS } from './catalog'
import { mulberry32 } from './generate'
import type {
  AnalysisConfig,
  RiskLevel,
  RoadUserType,
  VideoAnalysisResult,
  VideoJobStage,
  VideoJobStatus,
} from '@/lib/types'

export const DEFAULT_ANALYSIS_CONFIG: AnalysisConfig = {
  vehicleDetection: true,
  pedestrianDetection: true,
  nearMissDetection: true,
  vehicleTracking: true,
  ttcRiskAssessment: true,
}

/** Wall-clock length of the demonstration processing run. */
const DEMO_PROCESSING_MS = 24_000

export const VIDEO_STAGES: {
  stage: VideoJobStage
  label: string
  from: number
  to: number
  message: string
}[] = [
  { stage: 'queued', label: 'Queued', from: 0, to: 0.04, message: 'Job accepted — waiting for an inference worker' },
  { stage: 'uploading', label: 'Upload', from: 0.04, to: 0.16, message: 'Transferring footage to the ingestion gateway' },
  { stage: 'decoding', label: 'Decode', from: 0.16, to: 0.32, message: 'Decoding frames and normalising resolution' },
  { stage: 'detecting', label: 'Detect', from: 0.32, to: 0.66, message: 'Running object detection across sampled frames' },
  { stage: 'tracking', label: 'Track', from: 0.66, to: 0.84, message: 'Linking detections into persistent tracks' },
  { stage: 'scoring', label: 'Risk score', from: 0.84, to: 1, message: 'Estimating time-to-collision and classifying interactions' },
  { stage: 'complete', label: 'Complete', from: 1, to: 1.01, message: 'Analysis complete — results are ready' },
]

function hashString(value: string) {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export interface UploadPayload {
  filename?: unknown
  sizeBytes?: unknown
  durationSec?: unknown
  config?: Partial<AnalysisConfig>
}

export function createVideoJob(payload: UploadPayload) {
  const filename =
    typeof payload.filename === 'string' && payload.filename.trim()
      ? payload.filename.trim().slice(0, 160)
      : 'untitled-footage.mp4'
  const sizeBytes =
    typeof payload.sizeBytes === 'number' && Number.isFinite(payload.sizeBytes)
      ? Math.max(0, Math.round(payload.sizeBytes))
      : 0
  const durationSec =
    typeof payload.durationSec === 'number' && Number.isFinite(payload.durationSec)
      ? Math.max(1, Math.min(7200, Math.round(payload.durationSec)))
      : 95
  const config: AnalysisConfig = {
    ...DEFAULT_ANALYSIS_CONFIG,
    ...(payload.config ?? {}),
  }
  const createdAt = new Date().toISOString()
  const seed = Math.floor(Math.random() * 0xffffffff)
  const videoId = `vid_${Date.now().toString(36)}_${seed.toString(36)}`
  return { videoId, filename, sizeBytes, durationSec, config, createdAt }
}

export function getVideoJobStatus(videoId: string): VideoJobStatus | null {
  const match = /^vid_([a-z0-9]+)_([a-z0-9]+)$/.exec(videoId)
  if (!match) return null
  const createdMs = parseInt(match[1], 36)
  if (!Number.isFinite(createdMs) || createdMs <= 0) return null
  const createdAt = new Date(createdMs).toISOString()
  const elapsed = Math.max(0, Date.now() - createdMs)
  const progress = Math.min(1, elapsed / DEMO_PROCESSING_MS)
  const stageEntry =
    VIDEO_STAGES.find((entry) => progress >= entry.from && progress < entry.to) ??
    VIDEO_STAGES[VIDEO_STAGES.length - 1]
  const span = Math.max(0.0001, stageEntry.to - stageEntry.from)
  const stageProgress = Math.min(1, (progress - stageEntry.from) / span)
  const framesTotal = 2400 + (hashString(videoId) % 6) * 200
  const framesProcessed = Math.round(framesTotal * progress)
  const etaSeconds = Math.ceil(Math.max(0, DEMO_PROCESSING_MS - elapsed) / 1000)

  return {
    videoId,
    filename: 'Uploaded footage',
    stage: stageEntry.stage,
    progress: Math.round(progress * 1000) / 10,
    stageProgress: Math.round(stageProgress * 1000) / 10,
    message: stageEntry.message,
    framesProcessed,
    framesTotal,
    createdAt,
    etaSeconds: progress >= 1 ? 0 : Math.max(1, Math.round(etaSeconds)),
    config: DEFAULT_ANALYSIS_CONFIG,
  }
}

export function getVideoResults(
  videoId: string,
  options: { filename?: string | null; durationSec?: number | null } = {},
): VideoAnalysisResult | null {
  const status = getVideoJobStatus(videoId)
  if (!status) return null
  const rng = mulberry32(hashString(videoId))
  const durationSec = Math.max(10, Math.min(3600, options.durationSec ?? 120))
  const incidentsCount = Math.max(1, Math.min(8, 1 + Math.floor((durationSec / 60) * 0.9 + rng() * 2.4)))
  const riskRoll = rng()

  const incidents = Array.from({ length: incidentsCount }, (_, index) => {
    const roll = rng()
    const riskLevel: RiskLevel =
      roll < 0.34 + (riskRoll > 0.55 ? 0.1 : 0)
        ? 'high'
        : roll < 0.74
          ? 'medium'
          : 'low'
    const riskScore =
      riskLevel === 'high'
        ? 68 + Math.floor(rng() * 26)
        : riskLevel === 'medium'
          ? 42 + Math.floor(rng() * 22)
          : 16 + Math.floor(rng() * 22)
    const ttc = Math.max(0.35, 4.6 - (riskScore / 97) * 3.9 + (rng() - 0.5) * 0.4)
    const pairRoll = rng()
    const users: [RoadUserType, RoadUserType] =
      pairRoll < 0.3
        ? ['pedestrian', rng() < 0.7 ? 'car' : 'two_wheeler']
        : pairRoll < 0.68
          ? ['two_wheeler', rng() < 0.8 ? 'car' : 'heavy_vehicle']
          : ['car', rng() < 0.6 ? 'car' : 'heavy_vehicle']
    return {
      id: `${videoId.slice(4, 12).toUpperCase()}-E${String(index + 1).padStart(2, '0')}`,
      timestampSec: Math.round((4 + rng() * Math.max(1, durationSec - 8)) * 10) / 10,
      label: `${ROAD_USER_LABELS[users[0]]} × ${ROAD_USER_LABELS[users[1]]}`,
      users,
      riskLevel,
      riskScore,
      ttc: Math.round(ttc * 100) / 100,
    }
  }).sort((a, b) => a.timestampSec - b.timestampSec)

  const totalObjects = Math.round(durationSec * (0.72 + rng() * 0.5))
  const userTypes: RoadUserType[] = ['car', 'two_wheeler', 'pedestrian', 'heavy_vehicle']
  const weights = [0.46, 0.3, 0.16, 0.08]

  return {
    videoId,
    filename: options.filename?.trim() || 'Uploaded footage',
    processedAt: new Date(parseInt(videoId.split('_')[1] ?? '0', 36) + DEMO_PROCESSING_MS).toISOString(),
    durationSec,
    framesAnalysed: status.framesTotal,
    totalObjects,
    nearMissIncidents: incidents.length,
    highRiskInteractions: incidents.filter((incident) => incident.riskLevel === 'high').length,
    avgTtc: Math.round(
      (incidents.reduce((sum, incident) => sum + incident.ttc, 0) / incidents.length) * 100,
    ) / 100,
    incidents,
    objectBreakdown: userTypes.map((type, index) => ({
      type,
      label: { car: 'Cars', two_wheeler: 'Two-wheelers', pedestrian: 'Pedestrians', heavy_vehicle: 'Heavy vehicles' }[type],
      count: Math.round(totalObjects * weights[index]),
    })),
    dataMode: 'sample',
  }
}

export function isVideoId(value: string) {
  return /^vid_[a-z0-9]+_[a-z0-9]+$/.test(value)
}
