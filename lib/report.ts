import { jsPDF } from 'jspdf'
import { CONFLICT_LABELS, RANGE_OPTIONS } from '@/lib/data/catalog'
import { formatDateTime, formatNumber, riskLabel } from '@/lib/format'
import type {
  DashboardOverview,
  NearMissEvent,
  ReportSectionKey,
  RiskAnalyticsResponse,
} from '@/lib/types'

export function summarizeEventForExport(event: NearMissEvent) {
  return {
    event_id: event.id,
    timestamp_ist: event.timestamp,
    corridor: event.roadName,
    segment: event.segmentName,
    zone: event.zone,
    road_users: event.interactionLabel,
    conflict_type: CONFLICT_LABELS[event.conflictType],
    risk_level: event.riskLevel,
    risk_score: event.riskScore,
    ttc_seconds: event.ttc,
    pet_seconds: event.pet ?? '',
    min_distance_m: event.minDistanceM,
    confidence: event.confidence,
    camera_id: event.cameraId,
    video_id: event.videoId,
  }
}

export interface ReportModel {
  title: string
  subtitle: string
  regionName: string
  rangeLabel: string
  periodStart: string
  periodEnd: string
  generatedAt: string
  executiveSummary: string[]
  stats: { label: string; value: string }[]
  riskRows: { label: string; count: string; share: string }[]
  locations: {
    name: string
    zone: string
    riskScore: number
    riskLevel: string
    nearMisses: number
    topConflict: string
    trendPct: number
  }[]
  patterns: { title: string; body: string }[]
  interventions: { segment: string; title: string; detail: string; horizon: string }[]
  methodology: string
}

export interface ReportOptions {
  title: string
  rangeLabel?: string
  sections: ReportSectionKey[]
}

export const REPORT_SECTIONS: { key: ReportSectionKey; label: string; description: string }[] = [
  { key: 'executive_summary', label: 'Executive summary', description: 'Headline findings and risk posture' },
  { key: 'monitoring_overview', label: 'Monitoring overview', description: 'Coverage, footage volume and cameras' },
  { key: 'near_miss_statistics', label: 'Near-miss statistics', description: 'Event counts and distribution' },
  { key: 'risk_classification', label: 'Risk classification', description: 'Low, medium and high-tier split' },
  { key: 'high_risk_locations', label: 'High-risk locations', description: 'Ranked road segments' },
  { key: 'identified_patterns', label: 'Identified patterns', description: 'Patterns derived from the sample data' },
  { key: 'recommended_interventions', label: 'Recommended safety interventions', description: 'Countermeasures for priority segments' },
]

export function buildReportModel(
  overview: DashboardOverview,
  analytics: RiskAnalyticsResponse | undefined,
  options: ReportOptions,
): ReportModel {
  const range = RANGE_OPTIONS.find((option) => option.key === overview.rangeKey) ?? RANGE_OPTIONS[1]
  const kpi = (id: string) => overview.kpis.find((item) => item.id === id)
  const videos = kpi('videos')?.value ?? 0
  const nearMiss = kpi('near_miss')?.value ?? 0
  const highRisk = kpi('high_risk')?.value ?? 0
  const pedestrian = kpi('pedestrian')?.value ?? 0
  const segments = kpi('high_segments')?.value ?? 0
  const highShare = nearMiss ? Math.round((highRisk / nearMiss) * 100) : 0
  const pedShare = nearMiss ? Math.round((pedestrian / nearMiss) * 100) : 0
  const topSegment = overview.highRiskLocations[0]
  const peak = analytics?.timeOfDay.reduce((best, bucket) => (bucket.total > best.total ? bucket : best))

  const executiveSummary = [
    `${formatNumber(videos)} footage samples were analysed across ${formatNumber(overview.monitoredCameras)} monitored camera locations in ${overview.region.name} between ${overview.periodStart} and ${overview.periodEnd}. All figures in this report are drawn from the demonstration dataset.`,
    `${formatNumber(nearMiss)} near-miss interactions were flagged, of which ${formatNumber(highRisk)} (${highShare}%) met the high-risk threshold and ${formatNumber(pedestrian)} (${pedShare}%) involved a pedestrian.`,
    topSegment
      ? `${topSegment.segment.name} ranks as the highest-risk corridor in the selection with a risk score of ${topSegment.riskScore}/100 and ${topSegment.nearMisses} recorded interactions.`
      : 'No corridor in the selected region recorded sample events in this window.',
    peak
      ? `Interaction activity concentrated in the ${peak.hour} window, which recorded ${peak.total} flagged events and ${peak.high} high-risk events.`
      : 'Time-of-day distribution is unavailable for this selection.',
    `${formatNumber(segments)} road segments are currently classified high risk within the selected region and window.`,
  ]

  const riskRows = overview.riskDistribution.map((entry) => ({
    label: `${entry.label} risk`,
    count: formatNumber(entry.value),
    share: `${entry.share}%`,
  }))

  return {
    title: options.title || 'Road Safety Intelligence Report',
    subtitle: 'Near-miss and conflict analysis — demonstration dataset',
    regionName: overview.region.name,
    rangeLabel: options.rangeLabel ?? range.label,
    periodStart: overview.periodStart,
    periodEnd: overview.periodEnd,
    generatedAt: formatDateTime(overview.generatedAt),
    executiveSummary,
    stats: [
      { label: 'Videos analysed', value: formatNumber(videos) },
      { label: 'Near-miss events', value: formatNumber(nearMiss) },
      { label: 'High-risk interactions', value: formatNumber(highRisk) },
      { label: 'Pedestrian conflicts', value: formatNumber(pedestrian) },
      { label: 'High-risk segments', value: formatNumber(segments) },
      { label: 'Monitored cameras', value: formatNumber(overview.monitoredCameras) },
    ],
    riskRows,
    locations: overview.highRiskLocations.map((summary) => ({
      name: summary.segment.name,
      zone: summary.segment.zone,
      riskScore: summary.riskScore,
      riskLevel: riskLabel(summary.riskLevel),
      nearMisses: summary.nearMisses,
      topConflict: summary.topConflict?.label ?? 'Mixed',
      trendPct: summary.trendPct,
    })),
    patterns: (analytics?.insights ?? []).map((insight) => ({
      title: insight.title,
      body: insight.body,
    })),
    interventions: overview.highRiskLocations
      .slice(0, 3)
      .flatMap((summary) =>
        summary.segment.interventions.slice(0, 2).map((intervention) => ({
          segment: summary.segment.name,
          title: intervention.title,
          detail: intervention.detail,
          horizon: intervention.horizon,
        })),
      )
      .slice(0, 6),
    methodology:
      'Sample data is generated deterministically for product demonstration. Risk scores combine corridor risk index with the mean severity of recorded interactions; TTC is the predicted time-to-collision at the conflict point. No figures represent verified field measurements.',
  }
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function eventsToCsv(events: NearMissEvent[]) {
  const rows = events.map(summarizeEventForExport)
  if (rows.length === 0) return ''
  const headers = Object.keys(rows[0])
  const escape = (value: unknown) => {
    const text = value === null || value === undefined ? '' : String(value)
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  return [headers.join(','), ...rows.map((row) => headers.map((header) => escape(row[header as keyof typeof row])).join(','))].join('\n')
}

export function exportEventsCsv(events: NearMissEvent[], filename: string) {
  const csv = eventsToCsv(events)
  if (!csv) return false
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename)
  return true
}

export function exportJson(data: unknown, filename: string) {
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), filename)
}

export function exportReportPdf(model: ReportModel, filename: string, sections: ReportSectionKey[]) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageWidth = 210
  const margin = 16
  const contentWidth = pageWidth - margin * 2
  let y = 0

  const addPageHeader = () => {
    doc.setFillColor(9, 13, 20)
    doc.rect(0, 0, pageWidth, 34, 'F')
    doc.setFillColor(34, 211, 238)
    doc.rect(0, 34, pageWidth, 0.6, 'F')
    doc.setTextColor(34, 211, 238)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text('NEARMISS AI · ROAD SAFETY INTELLIGENCE', margin, 12)
    doc.setTextColor(248, 250, 252)
    doc.setFontSize(15)
    doc.text(model.title.slice(0, 64), margin, 23)
    doc.setTextColor(148, 163, 184)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.text(`${model.regionName} · ${model.rangeLabel}`, pageWidth - margin, 22, { align: 'right' })
    y = 44
  }

  const ensureSpace = (needed: number) => {
    if (y + needed > 282) {
      doc.addPage()
      addPageHeader()
    }
  }

  const addHeading = (text: string) => {
    ensureSpace(16)
    doc.setTextColor(9, 13, 20)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11.5)
    doc.text(text, margin, y)
    doc.setDrawColor(203, 213, 225)
    doc.setLineWidth(0.25)
    doc.line(margin, y + 2.2, pageWidth - margin, y + 2.2)
    doc.setTextColor(51, 65, 85)
    y += 8
  }

  const addParagraph = (text: string, size = 9.2) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(size)
    doc.setTextColor(30, 41, 59)
    const lines = doc.splitTextToSize(text, contentWidth) as string[]
    for (const line of lines) {
      ensureSpace(5.5)
      doc.text(line, margin, y)
      y += 4.8
    }
    y += 2
  }

  const addLabelValue = (label: string, value: string) => {
    ensureSpace(6)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(71, 85, 105)
    doc.text(label, margin, y)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(15, 23, 42)
    doc.text(value, pageWidth - margin, y, { align: 'right' })
    doc.setDrawColor(226, 232, 240)
    doc.line(margin, y + 2, pageWidth - margin, y + 2)
    y += 7
  }

  addPageHeader()

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(100, 116, 139)
  doc.text(`Generated ${model.generatedAt} · Period ${model.periodStart} → ${model.periodEnd}`, margin, y)
  y += 9

  if (sections.includes('executive_summary')) {
    addHeading('Executive summary')
    for (const paragraph of model.executiveSummary) addParagraph(paragraph)
    y += 2
  }

  if (sections.includes('monitoring_overview') || sections.includes('near_miss_statistics') || sections.includes('risk_classification')) {
    addHeading('Monitoring overview & near-miss statistics')
    for (const stat of model.stats) addLabelValue(stat.label, stat.value)
    y += 3
    addLabelValue('Risk tier', 'Share of flagged events')
    for (const row of model.riskRows) addLabelValue(`${row.label} · ${row.count} events`, row.share)
    y += 4
  }

  if (sections.includes('high_risk_locations')) {
    addHeading('High-risk locations')
    if (model.locations.length === 0) {
      addParagraph('No segments recorded interactions in this selection.')
    } else {
      for (const [index, location] of model.locations.entries()) {
        addParagraph(
          `${index + 1}. ${location.name} — risk score ${location.riskScore}/100 (${location.riskLevel}). ${location.nearMisses} near-miss events, most frequent: ${location.topConflict}, trend ${location.trendPct >= 0 ? '+' : ''}${location.trendPct}% across the window.`,
        )
      }
    }
    y += 2
  }

  if (sections.includes('identified_patterns')) {
    addHeading('Identified patterns')
    if (model.patterns.length === 0) addParagraph('No patterns could be derived from the selected sample.')
    for (const pattern of model.patterns) {
      ensureSpace(18)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9.6)
      doc.setTextColor(15, 23, 42)
      const titleLines = doc.splitTextToSize(pattern.title, contentWidth) as string[]
      for (const line of titleLines) {
        doc.text(line, margin, y)
        y += 4.8
      }
      y += 0.5
      addParagraph(pattern.body, 9)
      y += 1
    }
    y += 2
  }

  if (sections.includes('recommended_interventions')) {
    addHeading('Recommended safety interventions')
    if (model.interventions.length === 0) addParagraph('No interventions available for the selected window.')
    for (const intervention of model.interventions) {
      ensureSpace(22)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9.6)
      doc.setTextColor(15, 23, 42)
      const heading = `${intervention.title} — ${intervention.horizon}`
      for (const line of doc.splitTextToSize(heading, contentWidth) as string[]) {
        doc.text(line, margin, y)
        y += 4.8
      }
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.setTextColor(100, 116, 139)
      doc.text(intervention.segment, margin, y)
      y += 4.6
      addParagraph(intervention.detail, 9)
      y += 2
    }
  }

  ensureSpace(22)
  doc.setDrawColor(226, 232, 240)
  doc.line(margin, y, pageWidth - margin, y)
  y += 5
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(100, 116, 139)
  doc.text('METHODOLOGY & DATA NOTICE', margin, y)
  y += 4
  doc.setFont('helvetica', 'normal')
  for (const line of doc.splitTextToSize(model.methodology, contentWidth) as string[]) {
    doc.text(line, margin, y)
    y += 3.8
  }

  const pageCount = doc.getNumberOfPages()
  for (let page = 1; page <= pageCount; page++) {
    doc.setPage(page)
    doc.setFontSize(8)
    doc.setTextColor(148, 163, 184)
    doc.text(`NearMiss AI · Demonstration report · Page ${page} of ${pageCount}`, pageWidth / 2, 291, {
      align: 'center',
    })
  }

  doc.save(filename)
}
