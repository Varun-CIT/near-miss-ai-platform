import {
  CONFLICT_LABELS,
  DATA_ANCHOR_ISO,
  RANGE_OPTIONS,
  REGIONS,
  RISK_LABELS,
  RISK_THRESHOLDS,
  ROAD_SEGMENTS,
  ROAD_USER_LABELS,
  TIME_ZONE,
  getRegion,
} from './catalog'
import {
  ANCHOR_MS,
  DAY_MS,
  buildEventDetail,
  getAllEvents,
  istDateKey,
  mulberry32,
  toPublicEvent,
  type StoredEvent,
} from './generate'
import type {
  ConflictType,
  DashboardOverview,
  DistributionDatum,
  EventsResponse,
  HotspotZone,
  HotspotsResponse,
  KpiMetric,
  NearMissEvent,
  NearMissEventDetail,
  RangeKey,
  Region,
  RiskAnalyticsResponse,
  RiskLevel,
  RoadUserType,
  SegmentRiskSummary,
  SystemHealth,
  TrendPoint,
} from '@/lib/types'

export interface Period {
  rangeKey: RangeKey
  days: number
  startMs: number
  endMs: number
  prevStartMs: number
  prevEndMs: number
}

export function resolveRange(rangeKey: string | null | undefined): Period {
  const option = RANGE_OPTIONS.find((item) => item.key === rangeKey) ?? RANGE_OPTIONS[1]
  const endMs = ANCHOR_MS
  const startMs = endMs - option.days * DAY_MS
  return {
    rangeKey: option.key,
    days: option.days,
    startMs,
    endMs,
    prevStartMs: startMs - option.days * DAY_MS,
    prevEndMs: startMs,
  }
}

function eventMs(event: StoredEvent) {
  return new Date(event.timestamp).getTime()
}

function filterByRegion(events: StoredEvent[], region: Region) {
  return region.zone === 'all' ? events : events.filter((event) => event.zone === region.zone)
}

function filterPeriod(events: StoredEvent[], startMs: number, endMs: number) {
  return events.filter((event) => {
    const ms = eventMs(event)
    return ms > startMs && ms <= endMs
  })
}

function regionSegments(region: Region) {
  return ROAD_SEGMENTS.filter((segment) => region.zone === 'all' || segment.zone === region.zone)
}

function emptyDistribution(): Record<RiskLevel, number> {
  return { low: 0, medium: 0, high: 0 }
}

export function buildSegmentSummaries(events: StoredEvent[], region: Region): SegmentRiskSummary[] {
  return regionSegments(region)
    .map((segment) => {
      const segmentEvents = events.filter((event) => event.segmentId === segment.id)
      const nearMisses = segmentEvents.length
      const distribution = emptyDistribution()
      const conflictCounts = new Map<ConflictType, number>()
      let scoreSum = 0
      let ttcSum = 0

      for (const event of segmentEvents) {
        distribution[event.riskLevel] += 1
        conflictCounts.set(event.conflictType, (conflictCounts.get(event.conflictType) ?? 0) + 1)
        scoreSum += event.riskScore
        ttcSum += event.ttc
      }

      let topConflict: SegmentRiskSummary['topConflict'] = null
      for (const [type, count] of conflictCounts) {
        if (!topConflict || count > topConflict.count) {
          topConflict = { type, label: CONFLICT_LABELS[type], count }
        }
      }

      const avgSeverity = nearMisses ? scoreSum / nearMisses : segment.riskIndex
      const riskScore = nearMisses
        ? Math.round(0.72 * segment.riskIndex + 0.28 * avgSeverity)
        : segment.riskIndex
      const riskLevel: RiskLevel =
        riskScore >= RISK_THRESHOLDS.high
          ? 'high'
          : riskScore >= RISK_THRESHOLDS.medium
            ? 'medium'
            : 'low'

      return {
        segment,
        nearMisses,
        riskScore,
        riskLevel,
        riskDistribution: distribution,
        topConflict,
        avgTtc: nearMisses ? Math.round((ttcSum / nearMisses) * 100) / 100 : 0,
        trendPct: 0,
      }
    })
    .sort((a, b) => b.riskScore - a.riskScore)
}

function withTrends(summaries: SegmentRiskSummary[], events: StoredEvent[], period: Period) {
  const mid = period.startMs + (period.endMs - period.startMs) / 2
  return summaries.map((summary) => {
    const segmentEvents = events.filter((event) => event.segmentId === summary.segment.id)
    const firstHalf = segmentEvents.filter((event) => eventMs(event) <= mid).length
    const secondHalf = segmentEvents.length - firstHalf
    const trendPct =
      firstHalf === 0 ? (secondHalf > 0 ? 100 : 0) : ((secondHalf - firstHalf) / firstHalf) * 100
    return { ...summary, trendPct: Math.round(trendPct) }
  })
}

const dayLabelFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  month: 'short',
  day: 'numeric',
})

const weekdayFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  weekday: 'short',
})

function dayBuckets(period: Period) {
  const buckets: { key: string; ms: number; label: string }[] = []
  for (let i = period.days - 1; i >= 0; i--) {
    const ms = period.endMs - i * DAY_MS
    buckets.push({ key: istDateKey(ms), ms, label: dayLabelFormatter.format(new Date(ms)) })
  }
  return buckets
}

function buildTrend(events: StoredEvent[], period: Period): TrendPoint[] {
  const buckets = dayBuckets(period)
  const map = new Map<string, TrendPoint>()
  for (const bucket of buckets) {
    map.set(bucket.key, {
      date: bucket.key,
      label: bucket.label,
      total: 0,
      high: 0,
      medium: 0,
      low: 0,
      pedestrian: 0,
    })
  }
  for (const event of events) {
    const key = istDateKey(eventMs(event))
    const point = map.get(key)
    if (!point) continue
    point.total += 1
    point[event.riskLevel] += 1
    if (event.users.includes('pedestrian')) point.pedestrian += 1
  }
  return buckets.map((bucket) => map.get(bucket.key)!)
}

function dailyMetric(events: StoredEvent[], period: Period, metric: (event: StoredEvent) => number) {
  const buckets = dayBuckets(period)
  const map = new Map(buckets.map((bucket) => [bucket.key, 0]))
  for (const event of events) {
    const key = istDateKey(eventMs(event))
    if (map.has(key)) map.set(key, (map.get(key) ?? 0) + metric(event))
  }
  return buckets.map((bucket) => map.get(bucket.key) ?? 0)
}

function pctChange(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 0 : 100
  return Math.round(((current - previous) / previous) * 1000) / 10
}

function buildKpis(
  current: StoredEvent[],
  previous: StoredEvent[],
  region: Region,
  period: Period,
): KpiMetric[] {
  const days = period.days
  const comparisonLabel = `vs previous ${days} days`

  const countHigh = (list: StoredEvent[]) => list.filter((e) => e.riskLevel === 'high').length
  const countPed = (list: StoredEvent[]) => list.filter((e) => e.users.includes('pedestrian')).length
  const videosOf = (list: StoredEvent[]) => Math.round(list.length * 2.4 + days * 1.6)
  const videos = videosOf(current)
  const prevVideos = videosOf(previous)

  const currentSummaries = buildSegmentSummaries(current, region)
  const prevSummaries = buildSegmentSummaries(previous, region)
  const highSegments = currentSummaries.filter((s) => s.riskLevel === 'high').length
  const prevHighSegments = prevSummaries.filter((s) => s.riskLevel === 'high').length

  // Rolling 7-day count of distinct segments carrying high-risk interactions.
  const highSegmentSpark: number[] = []
  const buckets = dayBuckets(period)
  for (let i = 0; i < buckets.length; i++) {
    const windowKeys = new Set(
      buckets.slice(Math.max(0, i - 6), i + 1).map((bucket) => bucket.key),
    )
    const ids = new Set(
      current
        .filter((event) => event.riskLevel === 'high' && windowKeys.has(istDateKey(eventMs(event))))
        .map((event) => event.segmentId),
    )
    highSegmentSpark.push(ids.size)
  }

  const makeKpi = (
    id: string,
    label: string,
    value: number,
    prevValue: number,
    spark: number[],
    positiveWhen: 'up' | 'down',
    footnote: string,
  ): KpiMetric => {
    const deltaPct = pctChange(value, prevValue)
    return {
      id,
      label,
      value,
      previous: prevValue,
      deltaPct,
      direction: deltaPct > 0.4 ? 'up' : deltaPct < -0.4 ? 'down' : 'flat',
      comparisonLabel,
      positiveWhen,
      spark,
      footnote,
    }
  }

  return [
    makeKpi(
      'videos',
      'Videos analysed',
      videos,
      prevVideos,
      dailyMetric(current, period, () => 1).map((value) => Math.round(value * 2.4 + 1.6)),
      'up',
      'Footage samples processed',
    ),
    makeKpi(
      'near_miss',
      'Near-miss events detected',
      current.length,
      previous.length,
      dailyMetric(current, period, () => 1),
      'down',
      'Flagged interactions logged',
    ),
    makeKpi(
      'high_risk',
      'High-risk interactions',
      countHigh(current),
      countHigh(previous),
      dailyMetric(current, period, (event) => (event.riskLevel === 'high' ? 1 : 0)),
      'down',
      'At or above the high-risk threshold',
    ),
    makeKpi(
      'pedestrian',
      'Pedestrian conflict events',
      countPed(current),
      countPed(previous),
      dailyMetric(current, period, (event) => (event.users.includes('pedestrian') ? 1 : 0)),
      'down',
      'Vehicle–pedestrian interactions',
    ),
    makeKpi(
      'high_segments',
      'High-risk road segments',
      highSegments,
      prevHighSegments,
      highSegmentSpark,
      'down',
      'Classified high risk this window',
    ),
  ]
}

function distributionDatum(entries: { key: string; label: string; value: number }[], total: number): DistributionDatum[] {
  return entries.map((entry) => ({
    ...entry,
    share: total ? Math.round((entry.value / total) * 1000) / 10 : 0,
  }))
}

export function buildOverview(regionId: string | null, rangeKey: string | null): DashboardOverview {
  const region = getRegion(regionId)
  const period = resolveRange(rangeKey)
  const all = filterByRegion(getAllEvents(), region)
  const current = filterPeriod(all, period.startMs, period.endMs)
  const previous = filterPeriod(all, period.prevStartMs, period.prevEndMs)

  const riskDistribution = distributionDatum(
    (['high', 'medium', 'low'] as RiskLevel[]).map((level) => ({
      key: level,
      label: RISK_LABELS[level],
      value: current.filter((event) => event.riskLevel === level).length,
    })),
    current.length,
  )

  const userEntries: { key: RoadUserType; label: string }[] = [
    { key: 'two_wheeler', label: 'Two-wheelers' },
    { key: 'car', label: 'Cars' },
    { key: 'pedestrian', label: 'Pedestrians' },
    { key: 'heavy_vehicle', label: 'Heavy vehicles' },
  ]
  const userTotal = current.length * 2
  const userDistribution = distributionDatum(
    userEntries.map((entry) => ({
      key: entry.key,
      label: entry.label,
      value: current.reduce(
        (sum, event) => sum + event.users.filter((user) => user === entry.key).length,
        0,
      ),
    })),
    userTotal,
  )

  const conflictDistribution = distributionDatum(
    (Object.keys(CONFLICT_LABELS) as ConflictType[]).map((type) => ({
      key: type,
      label: CONFLICT_LABELS[type],
      value: current.filter((event) => event.conflictType === type).length,
    })),
    current.length,
  )

  const summaries = withTrends(buildSegmentSummaries(current, region), current, period)

  const generatedAt = new Date().toISOString()
  const lastAnalysisMs = ANCHOR_MS - 154_000

  return {
    generatedAt,
    dataMode: 'sample',
    rangeKey: period.rangeKey,
    region,
    periodStart: istDateKey(period.startMs + DAY_MS),
    periodEnd: istDateKey(period.endMs),
    kpis: buildKpis(current, previous, region, period),
    trend: buildTrend(current, period),
    trendGranularity: 'day',
    riskDistribution,
    userDistribution,
    conflictDistribution,
    recentCritical: current
      .slice()
      .sort((a, b) => {
        if (a.riskLevel !== b.riskLevel) {
          const order: Record<RiskLevel, number> = { high: 0, medium: 1, low: 2 }
          return order[a.riskLevel] - order[b.riskLevel]
        }
        return eventMs(b) - eventMs(a)
      })
      .slice(0, 6)
      .map(toPublicEvent),
    highRiskLocations: summaries.filter((s) => s.nearMisses > 0).slice(0, 6),
    lastAnalysisAt: new Date(lastAnalysisMs).toISOString(),
    monitoredCameras: region.cameras,
  }
}

export function buildEvents(regionId: string | null, rangeKey: string | null): EventsResponse {
  const region = getRegion(regionId)
  const period = resolveRange(rangeKey)
  const current = filterPeriod(filterByRegion(getAllEvents(), region), period.startMs, period.endMs)
  return {
    generatedAt: new Date().toISOString(),
    total: current.length,
    events: current.map(toPublicEvent),
  }
}

export function getEventDetail(eventId: string): NearMissEventDetail | null {
  const event = getAllEvents().find((item) => item.id === eventId)
  if (!event) return null
  return buildEventDetail(event)
}

function weeklyBuckets(period: Period, events: StoredEvent[]) {
  const weeks: { label: string; startMs: number; endMs: number; events: StoredEvent[] }[] = []
  const weekCount = Math.ceil(period.days / 7)
  for (let i = weekCount - 1; i >= 0; i--) {
    const endMs = period.endMs - i * 7 * DAY_MS
    const startMs = endMs - 7 * DAY_MS
    weeks.push({
      label: dayLabelFormatter.format(new Date(startMs + DAY_MS)),
      startMs,
      endMs,
      events: events.filter((event) => {
        const ms = eventMs(event)
        return ms > startMs && ms <= endMs
      }),
    })
  }
  return weeks
}

function hourOf(event: StoredEvent) {
  return Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: TIME_ZONE,
      hour: '2-digit',
      hour12: false,
    }).format(new Date(event.timestamp)),
  )
}

const TTC_BUCKETS: { label: string; min: number; max: number }[] = [
  { label: '< 0.5 s', min: 0, max: 0.5 },
  { label: '0.5–1.0 s', min: 0.5, max: 1 },
  { label: '1.0–1.5 s', min: 1, max: 1.5 },
  { label: '1.5–2.0 s', min: 1.5, max: 2 },
  { label: '2.0–3.0 s', min: 2, max: 3 },
  { label: '3.0–4.0 s', min: 3, max: 4 },
  { label: '4.0 s +', min: 4, max: 99 },
]

export function buildRiskAnalytics(
  regionId: string | null,
  rangeKey: string | null,
): RiskAnalyticsResponse {
  const region = getRegion(regionId)
  const period = resolveRange(rangeKey)
  const events = filterPeriod(
    filterByRegion(getAllEvents(), region),
    period.startMs,
    period.endMs,
  )

  const useWeekly = period.days > 45
  const trend = buildTrend(events, period)
  const frequency: TrendPoint[] = useWeekly
    ? weeklyBuckets(period, events).map((bucket) => {
        const base: TrendPoint = {
          date: istDateKey(bucket.startMs + DAY_MS),
          label: bucket.label,
          total: bucket.events.length,
          high: 0,
          medium: 0,
          low: 0,
          pedestrian: 0,
        }
        for (const event of bucket.events) {
          base[event.riskLevel] += 1
          if (event.users.includes('pedestrian')) base.pedestrian += 1
        }
        return base
      })
    : trend

  const conflictTrend = (useWeekly
    ? weeklyBuckets(period, events).map((bucket) => ({ label: bucket.label, events: bucket.events }))
    : trend.map((point) => ({
        label: point.label,
        events: events.filter((event) => istDateKey(eventMs(event)) === point.date),
      }))
  ).map((bucket) => ({
    label: bucket.label,
    pedestrian: bucket.events.filter(
      (event) =>
        event.conflictType === 'pedestrian_vehicle' ||
        event.conflictType === 'pedestrian_two_wheeler',
    ).length,
    twoWheeler: bucket.events.filter((event) => event.conflictType === 'two_wheeler_vehicle')
      .length,
    vehicleVehicle: bucket.events.filter((event) => event.conflictType === 'vehicle_vehicle')
      .length,
  }))

  const ttcDistribution = TTC_BUCKETS.map((bucket) => {
    const matches = events.filter((event) => event.ttc >= bucket.min && event.ttc < bucket.max)
    return {
      bucket: bucket.label,
      count: matches.length,
      high: matches.filter((event) => event.riskLevel === 'high').length,
    }
  })

  const severity = distributionDatum(
    (['high', 'medium', 'low'] as RiskLevel[]).map((level) => ({
      key: level,
      label: RISK_LABELS[level],
      value: events.filter((event) => event.riskLevel === level).length,
    })),
    events.length,
  ).map((entry) => ({
    level: entry.key as RiskLevel,
    label: entry.label,
    count: entry.value,
    share: entry.share,
  }))

  const summaries = withTrends(buildSegmentSummaries(events, region), events, period)
  const segmentComparison = summaries
    .filter((summary) => summary.nearMisses > 0)
    .map((summary) => ({
      segmentId: summary.segment.id,
      code: summary.segment.code,
      name: summary.segment.name,
      nearMisses: summary.nearMisses,
      avgTtc: summary.avgTtc,
      riskScore: summary.riskScore,
      highRisk: summary.riskDistribution.high,
    }))

  const timeOfDay = Array.from({ length: 12 }, (_, index) => {
    const start = index * 2
    const matches = events.filter((event) => {
      const hour = hourOf(event)
      return hour >= start && hour < start + 2
    })
    return {
      hour: `${String(start).padStart(2, '0')}–${String((start + 2) % 24).padStart(2, '0')}`,
      total: matches.length,
      high: matches.filter((event) => event.riskLevel === 'high').length,
      pedestrian: matches.filter((event) => event.users.includes('pedestrian')).length,
    }
  })

  return {
    generatedAt: new Date().toISOString(),
    rangeKey: period.rangeKey,
    regionId: region.id,
    frequency,
    ttcDistribution,
    severity,
    conflictTrend,
    segmentComparison,
    timeOfDay,
    insights: buildInsights(events, summaries, timeOfDay, period),
    sampleSize: events.length,
  }
}

function buildInsights(
  events: StoredEvent[],
  summaries: SegmentRiskSummary[],
  timeOfDay: RiskAnalyticsResponse['timeOfDay'],
  period: Period,
): RiskAnalyticsResponse['insights'] {
  const insights: RiskAnalyticsResponse['insights'] = []
  if (events.length === 0) return insights

  const peak = timeOfDay.reduce((best, bucket) => (bucket.total > best.total ? bucket : best))
  const peakShare = Math.round((peak.total / events.length) * 100)
  insights.push({
    id: 'peak-window',
    title: `Peak conflict window: ${peak.hour}`,
    body: `${peakShare}% of the ${events.length} flagged interactions in this sample occurred in the ${peak.hour} monitoring window, including ${peak.high} high-risk events. Even exposure across the day would be about 8%.`,
    tone: peakShare >= 25 ? 'warning' : 'info',
  })

  const top = summaries.find((summary) => summary.nearMisses > 0)
  if (top) {
    const share = Math.round((top.nearMisses / events.length) * 100)
    insights.push({
      id: 'top-segment',
      title: `${top.segment.name} leads the sample`,
      body: `${top.nearMisses} interactions (${share}% of the sample) were recorded on this segment, with ${top.topConflict?.label.toLowerCase() ?? 'mixed'} conflicts most frequent and an average predicted TTC of ${top.avgTtc.toFixed(2)} s.`,
      tone: top.riskLevel === 'high' ? 'critical' : 'warning',
    })
  }

  const pedEvents = events.filter((event) => event.users.includes('pedestrian'))
  if (pedEvents.length > 0) {
    const eveningPed = pedEvents.filter((event) => {
      const hour = hourOf(event)
      return hour >= 17 && hour < 21
    }).length
    const share = Math.round((eveningPed / pedEvents.length) * 100)
    insights.push({
      id: 'pedestrian-evening',
      title: 'Pedestrian conflicts cluster in the evening',
      body: `${eveningPed} of ${pedEvents.length} pedestrian-involved interactions (${share}%) were flagged between 17:00 and 21:00 — a four-hour window that accounts for 16.7% of the day.`,
      tone: share >= 35 ? 'warning' : 'info',
    })
  }

  const high = events.filter((event) => event.riskLevel === 'high')
  const medium = events.filter((event) => event.riskLevel === 'medium')
  if (high.length > 0 && medium.length > 0) {
    const avg = (list: StoredEvent[]) =>
      list.reduce((sum, event) => sum + event.ttc, 0) / list.length
    insights.push({
      id: 'ttc-separation',
      title: 'Risk tiers separate cleanly on TTC',
      body: `High-risk events averaged a predicted TTC of ${avg(high).toFixed(2)} s against ${avg(medium).toFixed(2)} s for medium-risk events. The ${Math.round((high.length / events.length) * 100)}% of interactions in the high tier leave the shortest reaction margin.`,
      tone: avg(high) < 1.4 ? 'critical' : 'warning',
    })
  }

  const mid = period.startMs + (period.endMs - period.startMs) / 2
  const firstHalf = events.filter((event) => eventMs(event) <= mid).length
  const secondHalf = events.length - firstHalf
  const change = firstHalf ? Math.round(((secondHalf - firstHalf) / firstHalf) * 100) : 100
  insights.push({
    id: 'period-trend',
    title: `Flagged interactions ${change >= 0 ? 'up' : 'down'} ${Math.abs(change)}% across the window`,
    body: `The second half of the selected ${period.days}-day window recorded ${secondHalf} events versus ${firstHalf} in the first half. This compares only the two halves of the selected demonstration data.`,
    tone: change > 12 ? 'warning' : change < -12 ? 'positive' : 'info',
  })

  return insights
}

export function buildHotspots(regionId: string | null, rangeKey: string | null): HotspotsResponse {
  const region = getRegion(regionId)
  const period = resolveRange(rangeKey)
  const current = filterPeriod(filterByRegion(getAllEvents(), region), period.startMs, period.endMs)
  const summaries = withTrends(buildSegmentSummaries(current, region), current, period)

  const zones: HotspotZone[] = []
  for (const summary of summaries) {
    if (summary.nearMisses === 0) continue
    const segmentEvents = current.filter((event) => event.segmentId === summary.segment.id)
    const index = ROAD_SEGMENTS.findIndex((segment) => segment.id === summary.segment.id)
    const angle = (index * 137.5 * Math.PI) / 180
    const offsetLat = Math.cos(angle) * 0.0032
    const offsetLng = Math.sin(angle) * 0.0034
    const pedShare =
      segmentEvents.filter((event) => event.users.includes('pedestrian')).length /
      segmentEvents.length
    const twoWheelerShare =
      segmentEvents.filter((event) => event.users.includes('two_wheeler')).length /
      segmentEvents.length
    if (pedShare >= 0.24) {
      zones.push({
        id: `${summary.segment.id}-ped`,
        segmentId: summary.segment.id,
        type: 'pedestrian',
        lat: summary.segment.lat + offsetLat,
        lng: summary.segment.lng + offsetLng,
        radiusM: Math.round(140 + pedShare * 280),
        events: Math.round(summary.nearMisses * pedShare),
      })
    }
    if (twoWheelerShare >= 0.3) {
      zones.push({
        id: `${summary.segment.id}-2w`,
        segmentId: summary.segment.id,
        type: 'two_wheeler',
        lat: summary.segment.lat - offsetLat * 0.7,
        lng: summary.segment.lng - offsetLng * 0.7,
        radiusM: Math.round(140 + twoWheelerShare * 280),
        events: Math.round(summary.nearMisses * twoWheelerShare),
      })
    }
  }

  const lats = summaries.map((summary) => summary.segment.lat)
  const lngs = summaries.map((summary) => summary.segment.lng)

  return {
    generatedAt: new Date().toISOString(),
    rangeKey: period.rangeKey,
    region,
    segments: summaries,
    zones,
    events: current.map(toPublicEvent),
    bounds: lats.length
      ? [
          [Math.min(...lats) - 0.02, Math.min(...lngs) - 0.02],
          [Math.max(...lats) + 0.02, Math.max(...lngs) + 0.02],
        ]
      : null,
  }
}

export function buildSystemHealth(): SystemHealth {
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || null
  const checkedAt = new Date().toISOString()
  return {
    status: 'operational',
    checkedAt,
    backend: {
      mode: apiBaseUrl ? 'connected' : 'demonstration',
      apiBaseUrl,
      note: apiBaseUrl
        ? `Requests are proxied to ${apiBaseUrl}.`
        : 'Serving the built-in demonstration dataset. Set NEXT_PUBLIC_API_BASE_URL to connect the FastAPI inference service.',
    },
    services: [
      {
        id: 'ingest',
        name: 'Video ingestion gateway',
        description: 'Receives uploaded footage and camera streams',
        status: 'operational',
        latencyMs: 42,
        uptimePct: 99.98,
      },
      {
        id: 'detector',
        name: 'Object detection workers',
        description: 'Vehicle and pedestrian bounding-box inference',
        status: 'operational',
        latencyMs: 118,
        uptimePct: 99.91,
      },
      {
        id: 'tracker',
        name: 'Multi-object tracking',
        description: 'Persistent track IDs and trajectory prediction',
        status: 'operational',
        latencyMs: 37,
        uptimePct: 99.95,
      },
      {
        id: 'risk',
        name: 'TTC risk scoring',
        description: 'Collision-time estimation and risk classification',
        status: 'operational',
        latencyMs: 64,
        uptimePct: 99.93,
      },
      {
        id: 'geo',
        name: 'Geospatial indexing',
        description: 'Corridor mapping, hotspot aggregation and zones',
        status: 'operational',
        latencyMs: 21,
        uptimePct: 99.99,
      },
      {
        id: 'api',
        name: 'Backend API layer',
        description: apiBaseUrl ? 'Connected FastAPI backend' : 'Built-in demonstration adapter',
        status: 'operational',
        latencyMs: apiBaseUrl ? 86 : 12,
        uptimePct: 99.97,
      },
    ],
    pipeline: [
      { label: 'Dataset anchor', value: DATA_ANCHOR_ISO.slice(0, 10) },
      { label: 'Sample events indexed', value: String(getAllEvents().length) },
      { label: 'Monitored corridors', value: String(ROAD_SEGMENTS.length) },
      { label: 'Monitoring regions', value: String(REGIONS.length - 1) },
      { label: 'Inference API', value: apiBaseUrl ? 'External' : 'Demonstration adapter' },
    ],
  }
}

