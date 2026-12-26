'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { CornerDownLeft, MapPin, Search, TriangleAlert, Waypoints } from 'lucide-react'
import { useFilters } from '@/components/app-providers'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { apiPaths } from '@/lib/api'
import { RANGE_OPTIONS, ROAD_SEGMENTS } from '@/lib/data/catalog'
import { PAGE_META } from '@/lib/nav'
import { formatShortClock, riskLabel } from '@/lib/format'
import type { EventsResponse } from '@/lib/types'
import { cn } from '@/lib/utils'

interface PaletteItem {
  id: string
  kind: 'page' | 'event' | 'corridor'
  label: string
  sub: string
  href: string
  risk?: 'low' | 'medium' | 'high'
}

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const { region, regionId, rangeKey, filters } = useFilters()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  const { data: eventsData } = useSWR<EventsResponse>(
    open && query.trim().length >= 2 ? apiPaths.events(filters) : null,
  )

  const items = useMemo<PaletteItem[]>(() => {
    const trimmed = query.trim().toLowerCase()
    const results: PaletteItem[] = []

    for (const page of PAGE_META) {
      if (!trimmed || page.title.toLowerCase().includes(trimmed)) {
        results.push({
          id: `page-${page.href}`,
          kind: 'page',
          label: page.title,
          sub: `${page.section} · navigate`,
          href: page.href,
        })
      }
    }

    for (const segment of ROAD_SEGMENTS.filter(
      (item) => region.zone === 'all' || item.zone === region.zone,
    )) {
      if (trimmed && !`${segment.name} ${segment.landmark}`.toLowerCase().includes(trimmed)) continue
      results.push({
        id: `corridor-${segment.id}`,
        kind: 'corridor',
        label: segment.name,
        sub: `Corridor ${segment.code} · view on hotspot map`,
        href: `/map?segment=${segment.id}`,
      })
    }

    if (trimmed && eventsData) {
      const matches = eventsData.events
        .filter((event) =>
          `${event.id} ${event.segmentName} ${event.roadName} ${event.interactionLabel}`
            .toLowerCase()
            .includes(trimmed),
        )
        .slice(0, 6)
      for (const event of matches) {
        results.push({
          id: event.id,
          kind: 'event',
          label: `${event.id} · ${event.interactionLabel}`,
          sub: `${event.segmentName} · ${formatShortClock(event.timestamp)} · ${riskLabel(event.riskLevel)} risk`,
          href: `/events?event=${encodeURIComponent(event.id)}`,
          risk: event.riskLevel,
        })
      }
    }

    return results.slice(0, 14)
  }, [query, eventsData, region.zone])

  useEffect(() => {
    setActiveIndex(0)
  }, [query, open])

  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  const navigate = (item: PaletteItem) => {
    onOpenChange(false)
    router.push(item.href)
  }

  const rangeLabel = RANGE_OPTIONS.find((option) => option.key === rangeKey)?.label ?? ''

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[14%] max-w-[calc(100%-2rem)] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
      >
        <DialogTitle className="sr-only">Search NearMiss AI</DialogTitle>
        <div className="flex items-center gap-3 border-b border-border px-4">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setActiveIndex((index) => Math.min(items.length - 1, index + 1))
              } else if (event.key === 'ArrowUp') {
                event.preventDefault()
                setActiveIndex((index) => Math.max(0, index - 1))
              } else if (event.key === 'Enter' && items[activeIndex]) {
                event.preventDefault()
                navigate(items[activeIndex])
              }
            }}
            placeholder="Search events, corridors, pages…"
            aria-label="Global search"
            className="h-13 w-full bg-transparent py-4 text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          <kbd className="hidden rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:block">
            ESC
          </kbd>
        </div>

        <div className="max-h-[56vh] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="px-3 py-10 text-center">
              <p className="text-sm text-foreground">No matches for “{query}”</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Try an event ID, corridor name, or road user pair.
              </p>
            </div>
          ) : (
            <ul role="listbox" aria-label="Search results" className="flex flex-col gap-0.5">
              {items.map((item, index) => (
                <li key={item.id} role="option" aria-selected={index === activeIndex}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => navigate(item)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors',
                      index === activeIndex ? 'bg-accent text-foreground' : 'text-foreground/85',
                    )}
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-card">
                      {item.kind === 'event' ? (
                        <TriangleAlert
                          className={cn(
                            'size-3.5',
                            item.risk === 'high'
                              ? 'text-risk-high'
                              : item.risk === 'medium'
                                ? 'text-risk-medium'
                                : 'text-risk-low',
                          )}
                          aria-hidden
                        />
                      ) : item.kind === 'corridor' ? (
                        <Waypoints className="size-3.5 text-primary" aria-hidden />
                      ) : (
                        <MapPin className="size-3.5 text-muted-foreground" aria-hidden />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{item.label}</span>
                      <span className="block truncate text-xs text-muted-foreground">{item.sub}</span>
                    </span>
                    {index === activeIndex && (
                      <CornerDownLeft className="size-3.5 text-muted-foreground" aria-hidden />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2.5 font-mono text-[10px] tracking-wide text-muted-foreground">
          <span>{region.name}</span>
          <span>
            {rangeLabel} · Sample data
          </span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
