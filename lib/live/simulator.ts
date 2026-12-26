import type { RiskLevel, RoadUserType } from '@/lib/types'

/**
 * Deterministic top-down junction simulation used by the Live Intelligence
 * demonstration feed. Positions are closed-form functions of time so the
 * timeline can be scrubbed; risk metrics are computed from the simulated
 * kinematics, not hard-coded.
 */

export const SCENE_WIDTH = 1280
export const SCENE_HEIGHT = 720
export const SCENE_DURATION = 60
export const PIXELS_PER_METRE = 10

const INTERSECTION = { left: 580, right: 700, top: 300, bottom: 420 }

type LaneAxis = 'x' | 'y'

interface VehicleConfig {
  trackId: string
  kind: RoadUserType
  axis: LaneAxis
  lane: number // fixed coordinate on the perpendicular axis
  direction: 1 | -1
  speed: number // px/s
  offset: number
  loop: number
  length: number
  width: number
  model: string
}

interface PedestrianConfig {
  trackId: string
  axis: LaneAxis
  fixed: number
  center: number
  halfSpan: number
  speed: number
  preferredOffset: number
}

const VEHICLES: VehicleConfig[] = [
  { trackId: 'CAR-4821', kind: 'car', axis: 'x', lane: 405, direction: 1, speed: 78, offset: 0, loop: 1560, length: 36, width: 17, model: 'Sedan' },
  { trackId: '2W-1204', kind: 'two_wheeler', axis: 'x', lane: 375, direction: 1, speed: 130, offset: 500, loop: 1560, length: 15, width: 8, model: 'Motorcycle' },
  { trackId: '2W-6640', kind: 'two_wheeler', axis: 'x', lane: 405, direction: 1, speed: 52, offset: 980, loop: 1560, length: 15, width: 8, model: 'Scooter' },
  { trackId: 'CAR-7710', kind: 'car', axis: 'x', lane: 315, direction: -1, speed: 104, offset: 200, loop: 1560, length: 36, width: 17, model: 'Hatchback' },
  { trackId: 'CAR-3390', kind: 'car', axis: 'x', lane: 345, direction: -1, speed: 78, offset: 1100, loop: 1560, length: 36, width: 17, model: 'Sedan' },
  { trackId: '2W-5512', kind: 'two_wheeler', axis: 'y', lane: 595, direction: 1, speed: 100, offset: 300, loop: 1000, length: 15, width: 8, model: 'Scooter' },
  { trackId: 'CAR-8801', kind: 'car', axis: 'y', lane: 625, direction: 1, speed: 50, offset: 720, loop: 1000, length: 36, width: 17, model: 'Sedan' },
  { trackId: 'CAR-6621', kind: 'car', axis: 'y', lane: 655, direction: -1, speed: 100, offset: 100, loop: 1000, length: 36, width: 17, model: 'SUV' },
  { trackId: '2W-7745', kind: 'two_wheeler', axis: 'y', lane: 655, direction: -1, speed: 1000 / 12, offset: 560, loop: 1000, length: 15, width: 8, model: 'Motorcycle' },
  { trackId: 'HGV-2244', kind: 'heavy_vehicle', axis: 'y', lane: 685, direction: -1, speed: 1000 / 15, offset: 480, loop: 1000, length: 58, width: 22, model: 'Mini truck' },
]

const PEDESTRIAN_BASE: PedestrianConfig[] = [
  { trackId: 'PED-2210', axis: 'x', fixed: 438, center: 640, halfSpan: 100, speed: 20, preferredOffset: 0 },
  { trackId: 'PED-3307', axis: 'x', fixed: 282, center: 640, halfSpan: 100, speed: 20, preferredOffset: 150 },
  { trackId: 'PED-4482', axis: 'y', fixed: 717, center: 360, halfSpan: 100, speed: 20, preferredOffset: 60 },
  { trackId: 'PED-5619', axis: 'y', fixed: 563, center: 360, halfSpan: 100, speed: 20, preferredOffset: 210 },
]

export interface EntityState {
  trackId: string
  kind: RoadUserType
  model: string
  x: number
  y: number
  vx: number
  vy: number
  heading: number
  length: number
  width: number
  visible: boolean
  riskScore: number
  riskLevel: RiskLevel
}

export interface PairAssessment {
  vehicle: EntityState
  pedestrian: EntityState
  ttc: number
  minDistance: number
  score: number
  level: RiskLevel
}

export interface SceneSnapshot {
  time: number
  entities: EntityState[]
  pairs: PairAssessment[]
  primary: PairAssessment | null
  level: RiskLevel
  score: number
  ttc: number | null
  distanceM: number
  counts: Record<RoadUserType, number>
}

function wrap(value: number, loop: number) {
  return ((value % loop) + loop) % loop
}

function vehicleState(config: VehicleConfig, time: number): EntityState {
  const travel = wrap(config.speed * time + config.offset, config.loop) - 140
  const axisMax = config.axis === 'x' ? SCENE_WIDTH + 140 : SCENE_HEIGHT + 140
  let along: number
  if (config.direction === 1) along = travel
  else along = axisMax - travel
  const x = config.axis === 'x' ? along : config.lane
  const y = config.axis === 'x' ? config.lane : along
  const vx = config.axis === 'x' ? config.speed * config.direction : 0
  const vy = config.axis === 'y' ? config.speed * config.direction : 0
  const heading = Math.atan2(vy, vx)
  const visible = x > -90 && x < SCENE_WIDTH + 90 && y > -90 && y < SCENE_HEIGHT + 90
  return {
    trackId: config.trackId,
    kind: config.kind,
    model: config.model,
    x,
    y,
    vx,
    vy,
    heading,
    length: config.length,
    width: config.width,
    visible,
    riskScore: 0,
    riskLevel: 'low',
  }
}

function pedestrianState(config: PedestrianConfig, time: number): EntityState {
  const span = config.halfSpan * 4
  const u = wrap(config.speed * time + config.preferredOffset, span)
  const forward = u <= config.halfSpan * 2
  const along = forward
    ? config.center - config.halfSpan + u
    : config.center + config.halfSpan - (u - config.halfSpan * 2)
  const velocity = config.speed * (forward ? 1 : -1)
  const x = config.axis === 'x' ? along : config.fixed
  const y = config.axis === 'x' ? config.fixed : along
  const vx = config.axis === 'x' ? velocity : 0
  const vy = config.axis === 'y' ? velocity : 0
  return {
    trackId: config.trackId,
    kind: 'pedestrian',
    model: 'Pedestrian',
    x,
    y,
    vx,
    vy,
    heading: Math.atan2(vy, vx),
    length: 10,
    width: 10,
    visible: x > -20 && x < SCENE_WIDTH + 20 && y > -20 && y < SCENE_HEIGHT + 20,
    riskScore: 0,
    riskLevel: 'low',
  }
}

function levelFor(score: number): RiskLevel {
  if (score >= 68) return 'high'
  if (score >= 40) return 'medium'
  return 'low'
}

function assessPair(vehicle: EntityState, pedestrian: EntityState): PairAssessment | null {
  if (!vehicle.visible && !pedestrian.visible) return null
  const dx = pedestrian.x - vehicle.x
  const dy = pedestrian.y - vehicle.y
  const dvx = pedestrian.vx - vehicle.vx
  const dvy = pedestrian.vy - vehicle.vy
  const speedSq = dvx * dvx + dvy * dvy
  if (speedSq < 1) return null
  const ttc = Math.max(0, Math.min(2.4, -(dx * dvx + dy * dvy) / speedSq))
  const cx = dx + dvx * ttc
  const cy = dy + dvy * ttc
  const minDistance = Math.hypot(cx, cy)
  const clearance = 8 + vehicle.width / 2
  const gap = minDistance - clearance

  if (gap > 20) return null

  let score: number
  if (gap <= 6) {
    // Predicted paths overlap or nearly touch: severity scales with how soon and how close.
    score = 95 - ttc * 34 - Math.max(0, gap) * 2.4 + Math.min(0, gap) * 1.6
  } else {
    // Close pass without predicted contact.
    score = 50 - ttc * 12 - (gap - 6) * 1.7
  }
  score = Math.max(6, Math.min(98, Math.round(score)))
  if (score < 22) return null

  return { vehicle, pedestrian, ttc, minDistance, score, level: levelFor(score) }
}

/** Offsets are tuned offline-style by scanning each pedestrian's phase against the traffic cycle. */
const PEDESTRIANS: PedestrianConfig[] = PEDESTRIAN_BASE.map((config) => {
  let best = { offset: config.preferredOffset, score: -Infinity }
  const span = config.halfSpan * 4
  for (let index = 0; index < 80; index++) {
    const offset = Math.round((index / 80) * span)
    const candidate = { ...config, preferredOffset: offset }
    let peak = 0
    let peakTime = 0
    let alertSamples = 0
    for (let t = 0; t < SCENE_DURATION; t += 0.2) {
      const ped = pedestrianState(candidate, t)
      if (!ped.visible) continue
      for (const vehicleConfig of VEHICLES) {
        const vehicle = vehicleState(vehicleConfig, t)
        const pair = assessPair(vehicle, ped)
        if (!pair) continue
        if (pair.score > peak) {
          peak = pair.score
          peakTime = t
        }
        if (pair.level !== 'low') alertSamples += 1
      }
    }
    // Favour one well-defined conflict per crossing, kept away from the loop seam,
    // and penalise candidates that trip the alert threshold for long stretches.
    const seamPenalty = peakTime < 2 || peakTime > SCENE_DURATION - 2 ? 45 : 0
    const value =
      (peak >= 52 ? peak : peak - 40) - alertSamples * 1.1 - seamPenalty
    if (value > best.score) best = { offset, score: value }
  }
  return { ...config, preferredOffset: best.offset }
})

export function sampleScene(time: number): SceneSnapshot {
  const t = wrap(time, SCENE_DURATION)
  const vehicles = VEHICLES.map((config) => vehicleState(config, t))
  const pedestrians = PEDESTRIANS.map((config) => pedestrianState(config, t))
  const entities = [...vehicles, ...pedestrians]

  const pairs: PairAssessment[] = []
  for (const pedestrian of pedestrians) {
    if (!pedestrian.visible) continue
    for (const vehicle of vehicles) {
      if (!vehicle.visible) continue
      const pair = assessPair(vehicle, pedestrian)
      if (pair) pairs.push(pair)
    }
  }
  pairs.sort((a, b) => b.score - a.score)

  for (const pair of pairs) {
    if (pair.score > pair.vehicle.riskScore) {
      pair.vehicle.riskScore = pair.score
      pair.vehicle.riskLevel = pair.level
    }
    if (pair.score > pair.pedestrian.riskScore) {
      pair.pedestrian.riskScore = pair.score
      pair.pedestrian.riskLevel = pair.level
    }
  }

  const primary = pairs[0] ?? null

  // Closest vehicle-pedestrian distance measured in metres.
  let closestPx = Infinity
  for (const pedestrian of pedestrians) {
    if (!pedestrian.visible) continue
    for (const vehicle of vehicles) {
      if (!vehicle.visible) continue
      const distance = Math.hypot(pedestrian.x - vehicle.x, pedestrian.y - vehicle.y)
      if (distance < closestPx) closestPx = distance
    }
  }

  const counts: Record<RoadUserType, number> = {
    car: 0,
    two_wheeler: 0,
    heavy_vehicle: 0,
    pedestrian: 0,
  }
  for (const entity of entities) {
    if (entity.visible) counts[entity.kind] += 1
  }

  return {
    time: t,
    entities,
    pairs,
    primary,
    level: primary ? primary.level : 'low',
    score: primary ? primary.score : 0,
    ttc: primary ? primary.ttc : null,
    distanceM: Number.isFinite(closestPx) ? closestPx / PIXELS_PER_METRE : 0,
    counts,
  }
}

export interface SceneIncident {
  id: string
  start: number
  peakTime: number
  end: number
  trackIds: [string, string]
  label: string
  level: RiskLevel
  peakScore: number
  ttc: number
  minDistance: number
}

function buildIncidents(): SceneIncident[] {
  const step = 0.1
  const incidents: SceneIncident[] = []
  let current: {
    start: number
    peakTime: number
    peakScore: number
    ttc: number
    minDistance: number
    pair: PairAssessment
  } | null = null

  const flush = (end: number) => {
    if (!current) return
    incidents.push({
      id: `SIM-${String(incidents.length + 1).padStart(2, '0')}`,
      start: current.start,
      peakTime: current.peakTime,
      end,
      trackIds: [current.pair.pedestrian.trackId, current.pair.vehicle.trackId],
      label: `Pedestrian × ${current.pair.vehicle.kind === 'heavy_vehicle' ? 'Heavy vehicle' : current.pair.vehicle.kind === 'two_wheeler' ? 'Two-wheeler' : 'Car'}`,
      level: levelFor(current.peakScore),
      peakScore: current.peakScore,
      ttc: current.ttc,
      minDistance: current.minDistance,
    })
    current = null
  }

  for (let t = 0; t <= SCENE_DURATION; t += step) {
    const snapshot = sampleScene(t % SCENE_DURATION)
    const primary = snapshot.primary
    const flagged = primary && primary.level !== 'low'
    if (flagged && primary) {
      if (!current) {
        current = {
          start: t,
          peakTime: t,
          peakScore: primary.score,
          ttc: primary.ttc,
          minDistance: primary.minDistance,
          pair: primary,
        }
      } else if (primary.score > current.peakScore) {
        current.peakScore = primary.score
        current.peakTime = t
        current.ttc = primary.ttc
        current.minDistance = primary.minDistance
        current.pair = primary
      }
    } else if (current && t - current.peakTime > 1.4) {
      flush(t)
    }
  }
  flush(SCENE_DURATION)
  return incidents.filter((incident) => incident.peakScore >= 40)
}

let cachedIncidents: SceneIncident[] | null = null

export function getSceneIncidents(): SceneIncident[] {
  if (!cachedIncidents) cachedIncidents = buildIncidents()
  return cachedIncidents
}

export const SCENE_LANE_MARKINGS = {
  intersection: INTERSECTION,
  horizontalRoad: { top: INTERSECTION.top, bottom: INTERSECTION.bottom },
  verticalRoad: { left: INTERSECTION.left, right: INTERSECTION.right },
}
