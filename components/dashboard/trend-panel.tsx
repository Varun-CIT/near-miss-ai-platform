'use client'

import { useMemo, useState } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ChartTooltip } from '@/components/charts/chart-tooltip'
import { Panel, PanelHeader } from '@/components/panel'
import { AXIS_TICK, CHART } from '@/lib/chart'
import type { TrendPoint } from '@/lib/types'
import { cn } from '@/lib/utils'

type Granularity = 'day' | 'week' | 'month'

const OPTIONS: { key: Granularity; label: string }[] = [
  { key: 'day', label: 'Daily' },
  { key: 'week', label: 'Weekly' },
  { key: 'month', label: 'Monthly' },
]

const monthFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Kolkata',
  month: 'short',
  year: '2-digit',
})

function bucketTrend(data: TrendPoint[], granularity: Granularity) {
  if (granularity === 'day') return data
  const groups = new Map<string, TrendPoint[]>()
  for (const point of data) {
    const key =
      granularity === 'week'
        ? `w-${Math.floor(data.indexOf(point) / 7)}`
        : point.date.slice(0, 7)
    const list = groups.get(key) ?? []
    list.push(point)
    groups.set(key, list)
  }
  return Array.from(groups.values()).map((list) => {
    const sum = (field: 'total' | 'high' | 'medium' | 'low' | 'pedestrian') =>
      list.reduce((total, point) => total + point[field], 0)
    const first = list[0]
    const label =
      granularity === 'week'
        ? `Wk ${first.label}`
        : monthFormatter.format(new Date(`${first.date}T12:00:00+05:30`))
    return {
      date: first.date,
      label,
      total: sum('total'),
      high: sum('high'),
      medium: sum('medium'),
      low: sum('low'),
      pedestrian: sum('pedestrian'),
    }
  })
}

export function TrendPanel({ data }: { data: TrendPoint[] }) {
  const [granularity, setGranularity] = useState<Granularity>('day')
  const chartData = useMemo(() => bucketTrend(data, granularity), [data, granularity])
  const total = data.reduce((sum, point) => sum + point.total, 0)
  const high = data.reduce((sum, point) => sum + point.high, 0)

  return (
    <Panel className="flex flex-col">
      <PanelHeader
        title="Near-Miss Trend Analysis"
        description={`${total.toLocaleString()} events flagged · ${high.toLocaleString()} high risk · sample dataset`}
        actions={
          <div
            role="group"
            aria-label="Trend granularity"
            className="flex rounded-lg border border-border bg-background/40 p-0.5"
          >
            {OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setGranularity(option.key)}
                aria-pressed={granularity === option.key}
                className={cn(
                  'h-6.5 rounded-md px-2.5 font-mono text-[10px] tracking-wide transition-colors focus-ring',
                  granularity === option.key
                    ? 'bg-primary/15 text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        }
      />

      <div className="px-3 pt-4 pb-2 sm:px-4">
        <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1 pl-2 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3 rounded bg-primary" aria-hidden />
            All flagged events
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3 rounded bg-risk-high" aria-hidden />
            High risk
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3 rounded bg-risk-low [mask-image:repeating-linear-gradient(to_right,black_0_3px,transparent_3px_6px)]" aria-hidden />
            Pedestrian involved
          </span>
        </div>
        <div className="h-[248px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 18, left: -14, bottom: 0 }}>
              <defs>
                <linearGradient id="trend-total-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={CHART.signal} stopOpacity={0.26} />
                  <stop offset="100%" stopColor={CHART.signal} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={AXIS_TICK}
                minTickGap={22}
                interval="preserveStartEnd"
              />
              <YAxis
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
                tick={AXIS_TICK}
                width={40}
              />
              <Tooltip
                content={<ChartTooltip valueSuffix="" />}
                cursor={{ stroke: CHART.cursor, strokeWidth: 1 }}
              />
              <Area
                type="monotone"
                dataKey="total"
                name="All flagged"
                stroke={CHART.signal}
                strokeWidth={2}
                fill="url(#trend-total-fill)"
                activeDot={{ r: 3.5, strokeWidth: 0, fill: CHART.signal }}
              />
              <Line
                type="monotone"
                dataKey="high"
                name="High risk"
                stroke={CHART.high}
                strokeWidth={1.6}
                dot={false}
                activeDot={{ r: 3, strokeWidth: 0, fill: CHART.high }}
              />
              <Line
                type="monotone"
                dataKey="pedestrian"
                name="Pedestrian involved"
                stroke={CHART.low}
                strokeWidth={1.4}
                strokeDasharray="5 4"
                dot={false}
                activeDot={{ r: 3, strokeWidth: 0, fill: CHART.low }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </Panel>
  )
}
