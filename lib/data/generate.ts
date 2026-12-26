import {
  CONFLICT_LABELS,
  DATA_ANCHOR_ISO,
  RISK_THRESHOLDS,
  ROAD_SEGMENTS,
  ROAD_USER_LABELS,
  TIME_ZONE,
} from './catalog'
import type {
  ConflictType,
  EventTimelineStep,
  NearMissEvent,
  NearMissEventDetail,
  RiskLevel,
  RoadSegment,
  RoadUserType,
  TrackedObject,
  TrajectoryPoint,
} from '@/lib/types'

export const HISTORY_DAYS = 180
export const DAY_MS = 86_400_000

export const ANCHOR_MS = new Date(DATA_ANCHOR_ISO).getTime()

/** Stored record keeps its seed so the investigation detail can be rebuilt deterministically. */
export interface StoredEvent extends NearMissEvent {
  seed: number
}

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pad = (n: number) => String(n).padStart(2, '0')

export function istDateParts(ms: number) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(new Date(ms))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return { year: get('year'), month: get('month'), day: get('day'), weekday: get('weekday') }
}

export function istDateKey(ms: number) {
  const { year, month, day } = istDateParts(ms)
  return `${year}-${month}-${day}`
}

export function istClock(ms: number) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date(ms))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
  return { hour: Number(get('hour')), minute: Number(get('minute')), second: Number(get('second')) }
}

export function makeIstTimestamp(dayMs: number, hour: number, minute: number, second: number) {
  const { year, month, day } = istDateParts(dayMs)
  return `${year}-${month}-${day}T${pad(hour)}:${pad(minute)}:${pad(second)}+05:30`
}

// Hourly propensity derived from typical urban traffic exposure in the sample dataset.
const BASE_HOUR_WEIGHTS = [
  0.14, 0.1, 0.08, 0.08, 0.1, 0.18, 0.42, 0.78, 1.5, 1.7, 1.12, 0.92, 0.86, 0.8, 0.82, 0.94, 1.12,
  1.78, 2.2, 2.0, 1.42, 1.02, 0.62, 0.34,
]

const WEEKEND_PROFILE: Record<string, number> = {
  'seg-marina': 1.35,
  'seg-ecr-thiruvanmiyur': 1.3,
  'seg-anna-teynampet': 1.05,
  'seg-100ft-vadapalani': 1.08,
  'seg-kathipara': 0.72,
  'seg-omr-perungudi': 0.68,
  'seg-omr-sholinganallur': 0.62,
  'seg-gst-chromepet': 0.82,
  'seg-velachery': 0.82,
  'seg-koyambedu': 0.85,
}

function pickWeighted<T>(items: T[], weights: number[], rng: () => number): T {
  const total = weights.reduce((sum, w) => sum + w, 0)
  let roll = rng() * total
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i]
    if (roll <= 0) return items[i]
  }
  return items[items.length - 1]
}

function riskLevelFor(score: number): RiskLevel {
  if (score >= RISK_THRESHOLDS.high) return 'high'
  if (score >= RISK_THRESHOLDS.medium) return 'medium'
  return 'low'
}

function pickConflictType(segment: RoadSegment, hour: number, rng: () => number): ConflictType {
  const evening = hour >= 17 && hour <= 21 ? 1.45 : 1
  const types = segment.conflictMix.map((entry) => entry.type)
  const weights = segment.conflictMix.map((entry) => {
    if (entry.type === 'pedestrian_vehicle' || entry.type === 'pedestrian_two_wheeler') {
      return entry.weight * evening
    }
    if (entry.type === 'vehicle_vehicle' && (hour >= 22 || hour <= 6)) return entry.weight * 1.35
    return entry.weight
  })
  return pickWeighted(types, weights, rng)
}

function pickUsers(
  type: ConflictType,
  rng: () => number,
): [RoadUserType, RoadUserType] {
  const otherVehicle = pickWeighted<RoadUserType>(
    ['car', 'two_wheeler', 'heavy_vehicle'],
    [0.58, 0.27, 0.15],
    rng,
  )
  switch (type) {
    case 'pedestrian_vehicle':
      return ['pedestrian', otherVehicle]
    case 'pedestrian_two_wheeler':
      return ['pedestrian', 'two_wheeler']
    case 'two_wheeler_vehicle': {
      const partner = pickWeighted<RoadUserType>(['car', 'heavy_vehicle'], [0.82, 0.18], rng)
      return ['two_wheeler', partner]
    }
    case 'vehicle_vehicle':
    default: {
      const partner = pickWeighted<RoadUserType>(['car', 'heavy_vehicle'], [0.78, 0.22], rng)
      return rng() < 0.5 ? ['car', partner] : [partner, 'car']
    }
  }
}

function buildEvents(): StoredEvent[] {
  const events: StoredEvent[] = []
  const rng = mulberry32(20261226)

  const dayList: { ms: number; age: number; weekday: string }[] = []
  for (let age = HISTORY_DAYS - 1; age >= 0; age--) {
    const ms = ANCHOR_MS - age * DAY_MS
    dayList.push({ ms, age, weekday: istDateParts(ms).weekday })
  }
  dayList.reverse()

  for (const day of dayList) {
    const isWeekend = day.weekday === 'Sat' || day.weekday === 'Sun'
    let sequence = 0
    const dateKey = istDateKey(day.ms).replace(/-/g, '').slice(2)

    for (const segment of ROAD_SEGMENTS) {
      const baseRate = 0.14 + ((segment.riskIndex - 40) / 100) * 0.62
      const growth = 1 + 0.2 * Math.max(0, (90 - day.age) / 90)
      const wave = 1 + 0.12 * Math.sin(day.age / 8 + segment.riskIndex / 9)
      const weekend = isWeekend ? (WEEKEND_PROFILE[segment.id] ?? 0.95) : 1
      const expected = baseRate * growth * wave * weekend
      const count = Math.floor(expected) + (rng() < expected - Math.floor(expected) ? 1 : 0)

      const pedShare =
        segment.conflictMix.find((entry) => entry.type === 'pedestrian_vehicle')?.weight ?? 0.2
      const hourWeights = BASE_HOUR_WEIGHTS.map((weight, hour) => {
        const evening = hour >= 17 && hour <= 21 ? 1 + pedShare * 1.1 : 1
        const night = hour >= 23 || hour <= 4 ? 0.75 : 1
        return weight * evening * night
      })

      for (let i = 0; i < count; i++) {
        const hour = pickWeighted(
          Array.from({ length: 24 }, (_, h) => h),
          hourWeights,
          rng,
        )
        const minute = Math.floor(rng() * 60)
        const second = Math.floor(rng() * 60)
        const timestamp = makeIstTimestamp(day.ms, hour, minute, second)
        let conflictType = pickConflictType(segment, hour, rng)
        const users = pickUsers(conflictType, rng)
        // Keep the conflict label consistent with the sampled road-user pair.
        if (users.includes('pedestrian') && users.includes('two_wheeler')) {
          conflictType = 'pedestrian_two_wheeler'
        }
        const rushBonus = hour >= 17 && hour <= 20 ? 5 : hour >= 8 && hour <= 10 ? 2 : 0
        const noise = (rng() + rng() + rng() - 1.5) * 20
        const riskScore = Math.max(
          8,
          Math.min(97, Math.round(10 + 0.66 * segment.riskIndex + rushBonus + noise)),
        )
        const riskLevel = riskLevelFor(riskScore)
        const ttc = Math.max(
          0.35,
          Math.min(6.2, 4.5 - (riskScore / 97) * 3.7 + (rng() - 0.5) * 0.5),
        )
        const minDistanceM = Math.max(
          0.3,
          Math.min(4, 0.3 + (4.2 - ttc) * 0.55 + rng() * 0.5),
        )
        const confidence = Math.min(0.995, 0.78 + rng() * 0.19 + (riskLevel === 'high' ? 0.03 : 0))
        const pet =
          rng() < 0.62 ? Math.min(ttc * (0.55 + rng() * 0.75) + rng() * 0.35, 6.5) : null
        const cameraNumber = 1 + Math.floor(rng() * 4)
        const seed = Math.floor(rng() * 2_000_000_000) + 1

        sequence += 1
        const id = `NM-${dateKey}-${String(sequence).padStart(3, '0')}`

        events.push({
          id,
          seed,
          timestamp,
          regionId: `chennai-${segment.zone}`,
          segmentId: segment.id,
          segmentName: segment.landmark,
          roadName: segment.name,
          zone: segment.zone,
          lat: segment.lat,
          lng: segment.lng,
          users,
          interactionLabel: `${ROAD_USER_LABELS[users[0]]} × ${ROAD_USER_LABELS[users[1]]}`,
          conflictType,
          riskLevel,
          riskScore,
          ttc: Math.round(ttc * 100) / 100,
          pet: pet === null ? null : Math.round(pet * 100) / 100,
          confidence: Math.round(confidence * 100) / 100,
          minDistanceM: Math.round(minDistanceM * 10) / 10,
          videoId: `VID-${dateKey}-${segment.code.replace(/[^A-Z0-9]/g, '')}-${String(cameraNumber).padStart(2, '0')}`,
          cameraId: `CAM-${segment.code}-${cameraNumber}`,
          videoOffsetSec: Math.round((3.5 + rng() * 4.5) * 10) / 10,
          clipDurationSec: 12,
          reviewed: rng() < 0.18,
        })
      }
    }
  }

  return events.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1))
}

let cachedEvents: StoredEvent[] | null = null

export function getAllEvents(): StoredEvent[] {
  if (!cachedEvents) cachedEvents = buildEvents()
  return cachedEvents
}

const FACTOR_POOL: Record<ConflictType, string[]> = {
  pedestrian_vehicle: [
    'Pedestrian entered the crossing during a signal phase change',
    'Approach speed exceeded the posted corridor limit',
    'Sight line blocked by a parked vehicle near the kerb',
    'Driver attention diverted by an adjacent lane merge',
    'Mid-block crossing outside the marked zebra',
  ],
  pedestrian_two_wheeler: [
    'Two-wheeler filtered along the footpath edge',
    'Pedestrian stepped off the kerb between stopped vehicles',
    'Rider approach speed above the junction advisory',
    'Occlusion from a stopped bus at the crossing',
  ],
  two_wheeler_vehicle: [
    'Two-wheeler lane splitting between moving cars',
    'Unprotected right turn across oncoming flow',
    'Heavy vehicle blind spot during a lane change',
    'Sudden brake event upstream of the conflict point',
    'U-turn manoeuvre across a marked median gap',
  ],
  vehicle_vehicle: [
    'Abrupt lane change with insufficient gap',
    'Ramp or merge gore conflict',
    'Braking cascade from a blocked junction box',
    'Heavy vehicle cutting across two lanes',
    'Red-light approach at excessive speed',
  ],
}

function buildObject(
  idSeed: number,
  type: RoadUserType,
  conflict: TrajectoryPoint,
  approachAngle: number,
  lateralOffset: number,
  rng: () => number,
  speedKmh: number,
): TrackedObject {
  const prefix: Record<RoadUserType, string> = {
    pedestrian: 'PED',
    two_wheeler: '2W',
    car: 'CAR',
    heavy_vehicle: 'HGV',
  }
  const trackId = `${prefix[type]}-${idSeed}`
  const trajectory: TrajectoryPoint[] = []
  const steps = 9
  const rad = (approachAngle * Math.PI) / 180
  const dir = { x: Math.cos(rad), y: Math.sin(rad) * 0.68 }
  const perp = { x: -dir.y, y: dir.x }
  const span = 0.46
  for (let i = 0; i < steps; i++) {
    const progress = i / (steps - 1)
    // Enters from the frame edge, passes the conflict point, and clears the intersection.
    const along = -span + progress * span * 2
    const bow = Math.sin(progress * Math.PI) * lateralOffset * 0.09
    const x = conflict.x + dir.x * along + perp.x * bow
    const y = conflict.y + dir.y * along + perp.y * bow
    trajectory.push({
      x: Math.round(Math.max(0.03, Math.min(0.97, x)) * 1000) / 1000,
      y: Math.round(Math.max(0.03, Math.min(0.97, y)) * 1000) / 1000,
    })
  }

  return {
    trackId,
    type,
    label: `${ROAD_USER_LABELS[type]} ${trackId}`,
    speedKmh: Math.round(speedKmh),
    maxRiskScore: Math.round(40 + rng() * 55),
    trajectory,
  }
}

const APPROACH_ANGLES: Record<RoadUserType, number[]> = {
  pedestrian: [0, 180, 90, 270],
  two_wheeler: [15, 195, 105, 285],
  car: [0, 180, 90, 270],
  heavy_vehicle: [5, 185, 95, 275],
}

export function buildEventDetail(event: StoredEvent): NearMissEventDetail {
  const rng = mulberry32(event.seed)
  const [userA, userB] = event.users
  const conflict = {
    x: 0.46 + (rng() - 0.5) * 0.22,
    y: 0.48 + (rng() - 0.5) * 0.2,
  }

  const angleA = pickWeighted(APPROACH_ANGLES[userA], [1, 1, 0.7, 0.7], rng)
  let angleB = pickWeighted(APPROACH_ANGLES[userB], [1, 1, 0.7, 0.7], rng)
  if (Math.abs(angleA - angleB) < 40) angleB = (angleB + 90) % 360

  const baseSpeed = 26 + rng() * 34
  const objects: TrackedObject[] = [
    buildObject(
      1000 + Math.floor(rng() * 8999),
      userA,
      conflict,
      angleA,
      (rng() - 0.5) * 0.6,
      rng,
      userA === 'pedestrian' ? 4 + rng() * 3.5 : baseSpeed,
    ),
    buildObject(
      1000 + Math.floor(rng() * 8999),
      userB,
      conflict,
      angleB,
      (rng() - 0.5) * 0.6,
      rng,
      userB === 'pedestrian'
        ? 4 + rng() * 3.5
        : userB === 'heavy_vehicle'
          ? baseSpeed * 0.82
          : baseSpeed * 1.04,
    ),
    buildObject(
      1000 + Math.floor(rng() * 8999),
      'car',
      { x: conflict.x + 0.26, y: conflict.y - 0.22 },
      (angleA + 180) % 360,
      (rng() - 0.5) * 0.9,
      rng,
      baseSpeed * 0.9,
    ),
  ]

  const factorsPool = FACTOR_POOL[event.conflictType]
  const factors: string[] = []
  const factorCount = Math.min(factorsPool.length, 2 + (rng() < 0.5 ? 1 : 0))
  const pool = [...factorsPool]
  for (let i = 0; i < factorCount; i++) {
    const index = Math.floor(rng() * pool.length)
    factors.push(pool.splice(index, 1)[0])
  }

  const ttc = event.ttc
  const first = ROAD_USER_LABELS[userA].toLowerCase()
  const second = ROAD_USER_LABELS[userB].toLowerCase()
  const explanation =
    `A ${first} and a ${second} were flagged in a ${CONFLICT_LABELS[event.conflictType].toLowerCase()} conflict at ${event.roadName}. ` +
    `The predicted trajectories converged on the same conflict point with an estimated time-to-collision of ${ttc.toFixed(2)} s and a minimum separation of ${event.minDistanceM.toFixed(1)} m. ` +
    `${factors[0]}. The model scored the interaction at ${event.riskScore}/100 with ${Math.round(event.confidence * 100)}% confidence, classifying it as ${event.riskLevel} risk.`

  const timeline: EventTimelineStep[] = [
    {
      offsetSec: -(ttc + 3.2),
      label: 'Objects acquired',
      detail: `Tracker locks onto the ${first} (${objects[0].trackId}) and ${second} (${objects[1].trackId}).`,
    },
    {
      offsetSec: -(ttc + 1.9),
      label: 'Approach monitored',
      detail: `Relative closing speed measured at ${Math.max(6, Math.round((objects[0].speedKmh + objects[1].speedKmh) / 3))} km/h.`,
    },
    {
      offsetSec: -(ttc + 0.9),
      label: 'Trajectory convergence',
      detail: `Path prediction places both tracks within the same conflict zone in ${(ttc + 0.9).toFixed(1)} s.`,
    },
    {
      offsetSec: -ttc,
      label: 'Risk window opens',
      detail: `TTC crosses ${ttc.toFixed(2)} s; risk score climbs to ${event.riskScore}.`,
    },
    {
      offsetSec: -Math.min(ttc * 0.4, 0.5),
      label: 'Minimum separation',
      detail: `Closest approach recorded at ${event.minDistanceM.toFixed(1)} m${event.pet !== null ? `, PET ${event.pet.toFixed(2)} s` : ''}.`,
    },
    {
      offsetSec: 0,
      label: event.riskLevel === 'high' ? 'Near-miss flagged' : 'Interaction logged',
      detail: 'Event queued for review with evidence clip and tracker metadata attached.',
    },
  ]

  return { ...event, explanation, factors, timeline, objects }
}

/** Strip internal fields before sending a summary event over the wire. */
export function toPublicEvent(event: StoredEvent): NearMissEvent {
  const { seed: _seed, ...rest } = event
  return rest
}
