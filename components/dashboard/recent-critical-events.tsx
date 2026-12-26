'use client'

import { ArrowUpRight, ChevronRight } from 'lucide-react'
import { RiskBadge } from '@/components/controls'
import { Panel, PanelHeader } from '@/components/panel'
import { formatShortClock, formatDate, formatSeconds } from '@/lib/format'
import type { NearMissEvent } from '@/lib/types'

export function RecentCriticalEvents({
  events,
  onSelect,
  onViewAll,
}: {
  events: NearMissEvent[]
  onSelect: (eventId: string) => void
  onViewAll?: () => void
}) {
  return (
    <Panel className="flex flex-col">
      <PanelHeader
        title="Recent Critical Events"
        description="Highest-severity interactions in the selected window"
        actions={
          onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-primary transition-colors hover:bg-primary/10 focus-ring"
            >
              All events
              <ArrowUpRight className="size-3" aria-hidden />
            </button>
          )
        }
      />

      {events.length === 0 ? (
        <div className="px-5 py-10 text-center text-xs text-muted-foreground">
          No critical events in the selected window.
        </div>
      ) : (
        <ul className="divide-y divide-border/60">
          {events.map((event) => (
            <li key={event.id}>
              <button
                type="button"
                onClick={() => onSelect(event.id)}
                className="group grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3 text-left transition-colors hover:bg-accent/40 focus-ring sm:grid-cols-[86px_minmax(0,1.5fr)_minmax(0,1fr)_auto_auto] sm:px-5"
              >
                <span className="order-1 hidden flex-col sm:flex">
                  <span className="font-mono text-xs tabular text-foreground">
                    {formatShortClock(event.timestamp)}
                  </span>
                  <span className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                    {formatDate(event.timestamp).slice(0, 6)}
                  </span>
                </span>

                <span className="order-1 min-w-0 sm:order-2">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-foreground">
                      {event.interactionLabel}
                    </span>
                    <span className="sm:hidden">
                      <RiskBadge level={event.riskLevel} label={event.riskLevel} />
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {event.roadName}
                    <span className="mx-1.5 text-muted-foreground/40">·</span>
                    <span className="font-mono text-[11px]">{event.id}</span>
                  </span>
                  <span className="mt-1 flex items-center gap-3 font-mono text-[10px] text-muted-foreground sm:hidden">
                    <span>{formatShortClock(event.timestamp)}</span>
                    <span>TTC {formatSeconds(event.ttc)}</span>
                  </span>
                </span>

                <span className="order-3 hidden min-w-0 sm:block">
                  <span className="block truncate text-xs text-foreground/85">{event.segmentName}</span>
                  <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">
                    {event.cameraId}
                  </span>
                </span>

                <span className="order-4 hidden flex-col items-end gap-1 sm:flex">
                  <RiskBadge level={event.riskLevel} label={event.riskLevel} />
                  <span className="font-mono text-[10px] text-muted-foreground tabular">
                    TTC {formatSeconds(event.ttc)}
                  </span>
                </span>

                <span className="order-2 inline-flex items-center gap-1 self-center rounded-md border border-border px-2 py-1 text-[11px] font-medium text-foreground/85 transition-colors group-hover:border-primary/40 group-hover:text-primary sm:order-5">
                  Details
                  <ChevronRight className="size-3" aria-hidden />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
