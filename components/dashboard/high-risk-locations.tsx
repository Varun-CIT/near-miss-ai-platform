'use client'

import { ArrowDownRight, ArrowUpRight, Map as MapIcon, Minus } from 'lucide-react'
import { RiskBadge } from '@/components/controls'
import { Panel, PanelHeader } from '@/components/panel'
import { CHART } from '@/lib/chart'
import { ZONE_LABELS } from '@/lib/data/catalog'
import { formatNumber } from '@/lib/format'
import type { SegmentRiskSummary } from '@/lib/types'
import { cn } from '@/lib/utils'

function DistributionBar({ summary }: { summary: SegmentRiskSummary }) {
  const total = Math.max(1, summary.nearMisses)
  const segments = [
    { key: 'high', value: summary.riskDistribution.high, color: CHART.high },
    { key: 'medium', value: summary.riskDistribution.medium, color: CHART.medium },
    { key: 'low', value: summary.riskDistribution.low, color: CHART.low },
  ]
  return (
    <div
      className="flex h-1.5 w-full min-w-[72px] overflow-hidden rounded-full bg-muted/80"
      role="img"
      aria-label={`${summary.riskDistribution.high} high, ${summary.riskDistribution.medium} medium and ${summary.riskDistribution.low} low risk events`}
    >
      {segments.map((segment) => (
        <span
          key={segment.key}
          style={{ width: `${(segment.value / total) * 100}%`, backgroundColor: segment.color }}
        />
      ))}
    </div>
  )
}

export function HighRiskLocations({
  locations,
  onOpenMap,
}: {
  locations: SegmentRiskSummary[]
  onOpenMap: (segmentId: string) => void
}) {
  return (
    <Panel>
      <PanelHeader
        title="High-Risk Locations"
        description="Ranked by composite corridor risk score in the selected window"
        actions={
          <span className="hidden font-mono text-[10px] tracking-wide text-muted-foreground sm:inline">
            score = 72% corridor index + 28% mean severity
          </span>
        }
      />
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[720px] text-left">
          <thead>
            <tr className="border-b border-border/60 font-mono text-[10px] tracking-[0.1em] text-muted-foreground uppercase">
              <th scope="col" className="px-4 py-2.5 font-medium sm:pl-5">#</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Road segment</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Risk score</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Near-misses</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Mix</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Trend</th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium sm:pr-5">
                <span className="sr-only">Open on map</span>
                Map
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {locations.map((summary, index) => {
              const trend = summary.trendPct
              return (
                <tr key={summary.segment.id} className="group transition-colors hover:bg-accent/30">
                  <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground tabular sm:pl-5">
                    {String(index + 1).padStart(2, '0')}
                  </td>
                  <td className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => onOpenMap(summary.segment.id)}
                      className="block max-w-[320px] truncate text-left text-sm font-medium text-foreground transition-colors hover:text-primary focus-ring"
                    >
                      {summary.segment.name}
                    </button>
                    <span className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span className="font-mono">{summary.segment.code}</span>
                      <span>{ZONE_LABELS[summary.segment.zone]} zone</span>
                      <span className="hidden sm:inline">{summary.topConflict?.label}</span>
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="w-7 font-mono text-sm font-medium tabular text-foreground">
                        {summary.riskScore}
                      </span>
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted/80">
                        <div
                          className={cn(
                            'h-full rounded-full',
                            summary.riskLevel === 'high'
                              ? 'bg-risk-high'
                              : summary.riskLevel === 'medium'
                                ? 'bg-risk-medium'
                                : 'bg-risk-low',
                          )}
                          style={{ width: `${summary.riskScore}%` }}
                        />
                      </div>
                      <RiskBadge level={summary.riskLevel} label={summary.riskLevel} className="hidden lg:inline-flex" />
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-sm tabular text-foreground">
                    {formatNumber(summary.nearMisses)}
                  </td>
                  <td className="px-3 py-3">
                    <DistributionBar summary={summary} />
                  </td>
                  <td className="px-3 py-3 text-right">
                    <span
                      className={cn(
                        'inline-flex items-center justify-end gap-0.5 font-mono text-[11px] tabular',
                        trend > 2 ? 'text-risk-high' : trend < -2 ? 'text-risk-low' : 'text-muted-foreground',
                      )}
                    >
                      {trend > 2 ? (
                        <ArrowUpRight className="size-3" aria-hidden />
                      ) : trend < -2 ? (
                        <ArrowDownRight className="size-3" aria-hidden />
                      ) : (
                        <Minus className="size-3" aria-hidden />
                      )}
                      {Math.abs(trend)}%
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right sm:pr-5">
                    <button
                      type="button"
                      onClick={() => onOpenMap(summary.segment.id)}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-[11px] font-medium text-foreground/85 transition-colors hover:border-primary/40 hover:text-primary focus-ring"
                    >
                      <MapIcon className="size-3" aria-hidden />
                      View on map
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {locations.length === 0 && (
        <div className="px-5 py-10 text-center text-xs text-muted-foreground">
          No corridor activity recorded in this window.
        </div>
      )}
    </Panel>
  )
}
