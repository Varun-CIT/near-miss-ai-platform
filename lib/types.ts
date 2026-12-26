export type RiskLevel = 'low' | 'medium' | 'high'

export type RoadUserType = 'pedestrian' | 'two_wheeler' | 'car' | 'heavy_vehicle'

export type ConflictType =
  | 'pedestrian_vehicle'
  | 'pedestrian_two_wheeler'
  | 'two_wheeler_vehicle'
  | 'vehicle_vehicle'

export type ZoneId = 'central' | 'south' | 'west' | 'north'

export type RangeKey = '7d' | '30d' | '90d'

export type ReportSectionKey =
  | 'executive_summary'
  | 'monitoring_overview'
  | 'near_miss_statistics'
  | 'risk_classification'
  | 'high_risk_locations'
  | 'identified_patterns'
  | 'recommended_interventions'

export interface Region {
  id: string
  name: string
  shortName: string
  zone: ZoneId | 'all'
  center: [number, number]
  zoom: number
  cameras: number
}

export interface Intervention {
  title: string
  detail: string
  horizon: 'Immediate' | 'Short term' | 'Long term'
}

export interface RoadSegment {
  id: string
  code: string
  name: string
  landmark: string
  zone: ZoneId
  lat: number
  lng: number
  approachBearing: number
  roadClass: string
  lanes: number
  lengthKm: number
  trafficVolume: number
  control: string
  riskIndex: number
  conflictMix: { type: ConflictType; weight: number }[]
  interventions: Intervention[]
}

export interface TrajectoryPoint {
  x: number
  y: number
}

export interface TrackedObject {
  trackId: string
  type: RoadUserType
  label: string
  speedKmh: number
  maxRiskScore: number
  trajectory: TrajectoryPoint[]
}

export interface EventTimelineStep {
  offsetSec: number
  label: string
  detail: string
}

export interface NearMissEvent {
  id: string
  timestamp: string
  regionId: string
  segmentId: string
  segmentName: string
  roadName: string
  zone: ZoneId
  lat: number
  lng: number
  users: [RoadUserType, RoadUserType]
  interactionLabel: string
  conflictType: ConflictType
  riskLevel: RiskLevel
  riskScore: number
  ttc: number
  pet: number | null
  confidence: number
  minDistanceM: number
  videoId: string
  cameraId: string
  videoOffsetSec: number
  clipDurationSec: number
  reviewed: boolean
}

export interface NearMissEventDetail extends NearMissEvent {
  explanation: string
  timeline: EventTimelineStep[]
  objects: TrackedObject[]
  factors: string[]
}

export type EventSummary = NearMissEvent

export interface SegmentRiskSummary {
  segment: RoadSegment
  nearMisses: number
  riskScore: number
  riskLevel: RiskLevel
  riskDistribution: Record<RiskLevel, number>
  topConflict: { type: ConflictType; label: string; count: number } | null
  avgTtc: number
  trendPct: number
}

export interface TrendPoint {
  date: string
  label: string
  total: number
  high: number
  medium: number
  low: number
  pedestrian: number
}

export interface KpiMetric {
  id: string
  label: string
  value: number
  unit?: string
  previous: number
  deltaPct: number
  direction: 'up' | 'down' | 'flat'
  comparisonLabel: string
  positiveWhen: 'up' | 'down'
  spark: number[]
  footnote: string
}

export interface DistributionDatum {
  key: string
  label: string
  value: number
  share: number
}

export interface DashboardOverview {
  generatedAt: string
  dataMode: 'sample'
  rangeKey: RangeKey
  region: Region
  periodStart: string
  periodEnd: string
  kpis: KpiMetric[]
  trend: TrendPoint[]
  trendGranularity: 'day' | 'week'
  riskDistribution: DistributionDatum[]
  userDistribution: DistributionDatum[]
  conflictDistribution: DistributionDatum[]
  recentCritical: NearMissEvent[]
  highRiskLocations: SegmentRiskSummary[]
  lastAnalysisAt: string
  monitoredCameras: number
}

export interface EventsResponse {
  generatedAt: string
  total: number
  events: NearMissEvent[]
}

export interface RiskAnalyticsResponse {
  generatedAt: string
  rangeKey: RangeKey
  regionId: string
  frequency: TrendPoint[]
  ttcDistribution: { bucket: string; count: number; high: number }[]
  severity: { level: RiskLevel; label: string; count: number; share: number }[]
  conflictTrend: { label: string; pedestrian: number; twoWheeler: number; vehicleVehicle: number }[]
  segmentComparison: {
    segmentId: string
    code: string
    name: string
    nearMisses: number
    avgTtc: number
    riskScore: number
    highRisk: number
  }[]
  timeOfDay: { hour: string; total: number; high: number; pedestrian: number }[]
  insights: { id: string; title: string; body: string; tone: 'info' | 'warning' | 'critical' | 'positive' }[]
  sampleSize: number
}

export interface HotspotZone {
  id: string
  segmentId: string
  type: 'pedestrian' | 'two_wheeler'
  lat: number
  lng: number
  radiusM: number
  events: number
}

export interface HotspotsResponse {
  generatedAt: string
  rangeKey: RangeKey
  region: Region
  segments: SegmentRiskSummary[]
  zones: HotspotZone[]
  events: NearMissEvent[]
  bounds: [[number, number], [number, number]] | null
}

export type VideoJobStage =
  | 'queued'
  | 'uploading'
  | 'decoding'
  | 'detecting'
  | 'tracking'
  | 'scoring'
  | 'complete'

export interface VideoJobStatus {
  videoId: string
  filename: string
  stage: VideoJobStage
  progress: number
  stageProgress: number
  message: string
  framesProcessed: number
  framesTotal: number
  createdAt: string
  etaSeconds: number
  config: AnalysisConfig
}

export interface AnalysisConfig {
  vehicleDetection: boolean
  pedestrianDetection: boolean
  nearMissDetection: boolean
  vehicleTracking: boolean
  ttcRiskAssessment: boolean
}

export interface VideoAnalysisResult {
  videoId: string
  filename: string
  processedAt: string
  durationSec: number
  framesAnalysed: number
  totalObjects: number
  nearMissIncidents: number
  highRiskInteractions: number
  avgTtc: number
  incidents: {
    id: string
    timestampSec: number
    label: string
    users: [RoadUserType, RoadUserType]
    riskLevel: RiskLevel
    riskScore: number
    ttc: number
  }[]
  objectBreakdown: { type: RoadUserType; label: string; count: number }[]
  dataMode: 'sample'
}

export interface SystemHealth {
  status: 'operational' | 'degraded' | 'outage'
  checkedAt: string
  backend: {
    mode: 'demonstration' | 'connected'
    apiBaseUrl: string | null
    note: string
  }
  services: {
    id: string
    name: string
    description: string
    status: 'operational' | 'degraded' | 'outage'
    latencyMs: number
    uptimePct: number
  }[]
  pipeline: {
    label: string
    value: string
  }[]
}
