import { RISK_LABELS, TIME_ZONE } from '@/lib/data/catalog'
import type { RiskLevel } from '@/lib/types'

const numberFormatter = new Intl.NumberFormat('en-US')

export function formatNumber(value: number) {
  return numberFormatter.format(Math.round(value))
}

export function formatDecimal(value: number, digits = 1) {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function formatPercent(value: number, digits = 1) {
  return `${formatDecimal(value, digits)}%`
}

const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

const clockFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})

const shortClockFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

export function formatDateTime(value: string | number | Date) {
  return dateTimeFormatter.format(new Date(value)).replace(',', ' ·')
}

export function formatDate(value: string | number | Date) {
  return dateFormatter.format(new Date(value))
}

export function formatClock(value: string | number | Date) {
  return clockFormatter.format(new Date(value))
}

export function formatShortClock(value: string | number | Date) {
  return shortClockFormatter.format(new Date(value))
}

export function formatTimestampParts(value: string | number | Date) {
  const date = new Date(value)
  return { date: formatDate(date), time: formatClock(date) }
}

export function formatRelative(value: string | number | Date) {
  const diffMs = Date.now() - new Date(value).getTime()
  const minutes = Math.round(diffMs / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  return `${days} d ago`
}

export function formatSeconds(seconds: number, digits = 2) {
  return `${seconds.toFixed(digits)} s`
}

export function formatConfidence(confidence: number) {
  return `${Math.round(confidence * 100)}%`
}

export function formatDuration(seconds: number) {
  const safe = Math.max(0, Math.round(seconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export function riskLabel(level: RiskLevel) {
  return RISK_LABELS[level]
}

export const RISK_TEXT: Record<RiskLevel, string> = {
  low: 'text-risk-low',
  medium: 'text-risk-medium',
  high: 'text-risk-high',
}

export const RISK_BG: Record<RiskLevel, string> = {
  low: 'bg-risk-low/10',
  medium: 'bg-risk-medium/10',
  high: 'bg-risk-high/10',
}

export const RISK_BORDER: Record<RiskLevel, string> = {
  low: 'border-risk-low/30',
  medium: 'border-risk-medium/30',
  high: 'border-risk-high/30',
}

export const RISK_DOT: Record<RiskLevel, string> = {
  low: 'bg-risk-low',
  medium: 'bg-risk-medium',
  high: 'bg-risk-high',
}

export const RISK_HEX: Record<RiskLevel, string> = {
  low: '#10B981',
  medium: '#F59E0B',
  high: '#EF4444',
}

export function truncateMiddle(value: string, max = 36) {
  if (value.length <= max) return value
  const head = value.slice(0, Math.ceil(max / 2) - 1)
  const tail = value.slice(-Math.floor(max / 2))
  return `${head}…${tail}`
}
