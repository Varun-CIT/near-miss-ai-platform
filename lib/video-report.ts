import { jsPDF } from 'jspdf'
import { CONFLICT_LABELS, ROAD_USER_LABELS } from '@/lib/data/catalog'
import { formatDateTime, formatDuration, formatSeconds } from '@/lib/format'
import type { VideoAnalysisResult } from '@/lib/types'

export function exportVideoReportPdf(result: VideoAnalysisResult) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageWidth = 210
  const margin = 16
  const contentWidth = pageWidth - margin * 2
  let y = 0

  doc.setFillColor(9, 13, 20)
  doc.rect(0, 0, pageWidth, 34, 'F')
  doc.setFillColor(34, 211, 238)
  doc.rect(0, 34, pageWidth, 0.6, 'F')
  doc.setTextColor(34, 211, 238)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.text('NEARMISS AI · VIDEO ANALYSIS REPORT', margin, 12)
  doc.setTextColor(248, 250, 252)
  doc.setFontSize(15)
  doc.text('Footage analysis results', margin, 23)
  doc.setTextColor(148, 163, 184)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.text(result.filename.slice(0, 46), pageWidth - margin, 22, { align: 'right' })
  y = 45

  const heading = (text: string) => {
    if (y > 262) {
      doc.addPage()
      y = 24
    }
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

  const row = (label: string, value: string) => {
    if (y > 278) {
      doc.addPage()
      y = 24
    }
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

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(100, 116, 139)
  doc.text(
    `Processed ${formatDateTime(result.processedAt)} IST · ${formatDuration(result.durationSec)} clip · demonstration pipeline`,
    margin,
    y,
  )
  y += 9

  heading('Summary')
  row('Video ID', result.videoId)
  row('Duration', formatDuration(result.durationSec))
  row('Frames analysed', result.framesAnalysed.toLocaleString('en-US'))
  row('Total objects detected', result.totalObjects.toLocaleString('en-US'))
  row('Near-miss incidents', String(result.nearMissIncidents))
  row('High-risk interactions', String(result.highRiskInteractions))
  row('Average predicted TTC', formatSeconds(result.avgTtc))
  row('Data mode', 'Demonstration sample')

  y += 5
  heading('Flagged incidents')
  if (result.incidents.length === 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(30, 41, 59)
    doc.text('No interactions crossed the alert threshold in this clip.', margin, y)
    y += 8
  } else {
    for (const incident of result.incidents) {
      if (y > 270) {
        doc.addPage()
        y = 24
      }
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9.2)
      doc.setTextColor(15, 23, 42)
      doc.text(`${incident.id} · ${formatDuration(incident.timestampSec)}`, margin, y)
      doc.setFont('helvetica', 'normal')
      doc.setTextColor(51, 65, 85)
      doc.text(
        `${ROAD_USER_LABELS[incident.users[0]]} × ${ROAD_USER_LABELS[incident.users[1]]}`,
        margin + 48,
        y,
      )
      doc.text(`${incident.riskLevel.toUpperCase()} · score ${incident.riskScore}`, pageWidth - margin, y, {
        align: 'right',
      })
      y += 4.8
      doc.setFontSize(8.2)
      doc.setTextColor(100, 116, 139)
      doc.text(
        `${CONFLICT_LABELS[incident.users.includes('pedestrian') ? (incident.users.includes('two_wheeler') ? 'pedestrian_two_wheeler' : 'pedestrian_vehicle') : incident.users.includes('two_wheeler') ? 'two_wheeler_vehicle' : 'vehicle_vehicle']} conflict · predicted TTC ${incident.ttc.toFixed(2)} s`,
        margin,
        y,
      )
      y += 6.5
    }
  }

  y += 3
  heading('Object breakdown')
  for (const item of result.objectBreakdown) row(item.label, item.count.toLocaleString('en-US'))

  if (y > 250) {
    doc.addPage()
    y = 24
  }
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(100, 116, 139)
  const note = doc.splitTextToSize(
    'Notice: This report was produced in demonstration mode from the sample inference pipeline. Counts, timestamps and risk indicators are illustrative and do not represent verified field measurements. Connect a production inference backend for validated results.',
    contentWidth,
  ) as string[]
  for (const line of note) {
    doc.text(line, margin, y)
    y += 3.8
  }

  doc.save(`nearmiss-video-report-${result.videoId}.pdf`)
}
