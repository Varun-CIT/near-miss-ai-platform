'use client'

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { ChartTooltip } from '@/components/charts/chart-tooltip'
import { Panel, PanelHeader } from '@/components/panel'
import { CHART } from '@/lib/chart'
import { formatNumber } from '@/lib/format'
import type { DistributionDatum } from '@/lib/types'

const RISK_COLORS: Record<string, string> = {
  low: CHART.low,
  medium: CHART.medium,
  high: CHART.high,
}

export function RiskDonut({ data }: { data: DistributionDatum[] }) {
  // Fixed order keeps semantic colour mapping stable regardless of API order.
  const ordered = ['high', 'medium', 'low']
    .map((key) => data.find((item) => item.key === key))
    .filter((item): item is DistributionDatum => Boolean(item))
  const total = ordered.reduce((sum, item) => sum + item.value, 0)

  return (
    <Panel className="flex flex-col">
      <PanelHeader
        title="Risk Distribution"
        description="Classification of flagged interactions"
      />
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 pt-4 pb-5">
        <div className="relative h-[188px] w-full max-w-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={ordered}
                dataKey="value"
                nameKey="label"
                innerRadius="66%"
                outerRadius="92%"
                paddingAngle={2.5}
                stroke="none"
                startAngle={90}
                endAngle={-270}
                cornerRadius={4}
              >
                {ordered.map((entry) => (
                  <Cell key={entry.key} fill={RISK_COLORS[entry.key] ?? CHART.neutral} />
                ))}
              </Pie>
              <Tooltip content={<ChartTooltip valueSuffix=" events" />} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-2xl leading-none font-medium tabular text-foreground">
              {formatNumber(total)}
            </span>
            <span className="mt-1.5 font-mono text-[9px] tracking-[0.14em] text-muted-foreground uppercase">
              flagged events
            </span>
          </div>
        </div>

        <ul className="mt-2 w-full space-y-1.5">
          {ordered.map((item) => (
            <li
              key={item.key}
              className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/30 px-3 py-2"
            >
              <span className="flex items-center gap-2 text-xs text-foreground/90">
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: RISK_COLORS[item.key] }}
                  aria-hidden
                />
                {item.label} risk
              </span>
              <span className="flex items-baseline gap-2">
                <span className="font-mono text-xs tabular text-foreground">
                  {formatNumber(item.value)}
                </span>
                <span className="w-11 text-right font-mono text-[10px] text-muted-foreground tabular">
                  {item.share.toFixed(1)}%
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  )
}
