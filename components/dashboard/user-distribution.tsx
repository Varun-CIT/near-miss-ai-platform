'use client'

import { Panel, PanelHeader } from '@/components/panel'
import { USER_HEX } from '@/lib/chart'
import { formatNumber } from '@/lib/format'
import type { DistributionDatum, RoadUserType } from '@/lib/types'

export function UserDistribution({ data }: { data: DistributionDatum[] }) {
  const total = data.reduce((sum, item) => sum + item.value, 0)
  const max = Math.max(1, ...data.map((item) => item.value))

  return (
    <Panel className="flex flex-col">
      <PanelHeader
        title="Road User Distribution"
        description="Road user involvements across flagged interactions"
      />
      <div className="flex flex-1 flex-col justify-center gap-4 px-4 py-5 sm:px-5">
        {data.map((item) => {
          const color = USER_HEX[item.key as RoadUserType] ?? '#22D3EE'
          return (
            <div key={item.key}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex items-center gap-2 text-xs text-foreground/90">
                  <span
                    className="size-2 rounded-sm"
                    style={{ backgroundColor: color }}
                    aria-hidden
                  />
                  {item.label}
                </span>
                <span className="flex items-baseline gap-2">
                  <span className="font-mono text-sm tabular text-foreground">
                    {formatNumber(item.value)}
                  </span>
                  <span className="w-10 text-right font-mono text-[10px] text-muted-foreground tabular">
                    {item.share.toFixed(1)}%
                  </span>
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted/80">
                <div
                  className="h-full rounded-full transition-[width] duration-500"
                  style={{
                    width: `${Math.max(3, (item.value / max) * 100)}%`,
                    backgroundColor: color,
                    opacity: 0.9,
                  }}
                />
              </div>
            </div>
          )
        })}
      </div>
      <div className="border-t border-border/70 px-4 py-2.5 font-mono text-[10px] text-muted-foreground sm:px-5">
        {formatNumber(total)} road user involvements · both parties counted per event
      </div>
    </Panel>
  )
}
