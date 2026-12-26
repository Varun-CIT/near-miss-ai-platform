import type { RoadUserType } from '@/lib/types'

export const CHART = {
  signal: '#22D3EE',
  low: '#10B981',
  medium: '#F59E0B',
  high: '#EF4444',
  neutral: '#64748B',
  grid: 'rgba(148, 163, 184, 0.09)',
  axis: '#64748B',
  cursor: 'rgba(148, 163, 184, 0.16)',
}

export const USER_HEX: Record<RoadUserType, string> = {
  pedestrian: '#10B981',
  two_wheeler: '#F59E0B',
  car: '#22D3EE',
  heavy_vehicle: '#94A3B8',
}

export const USER_CHART_ORDER: { key: RoadUserType; label: string; color: string }[] = [
  { key: 'car', label: 'Cars', color: USER_HEX.car },
  { key: 'two_wheeler', label: 'Two-wheelers', color: USER_HEX.two_wheeler },
  { key: 'pedestrian', label: 'Pedestrians', color: USER_HEX.pedestrian },
  { key: 'heavy_vehicle', label: 'Heavy vehicles', color: USER_HEX.heavy_vehicle },
]

export const AXIS_TICK = { fill: CHART.axis, fontSize: 10, fontFamily: 'var(--font-mono)' }
export const AXIS_TICK_SM = { fill: CHART.axis, fontSize: 9, fontFamily: 'var(--font-mono)' }
