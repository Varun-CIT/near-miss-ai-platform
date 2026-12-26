'use client'

import { Suspense } from 'react'
import dynamic from 'next/dynamic'

function MapSkeleton() {
  return (
    <div
      className="relative flex h-[calc(100svh-3.5rem)] min-h-[600px] w-full overflow-hidden bg-[#070b12]"
      aria-busy="true"
      aria-label="Loading hotspot map"
    >
      <div className="hairline-grid absolute inset-0 opacity-50" aria-hidden />
      <div className="hidden h-full w-[384px] shrink-0 flex-col gap-3 border-r border-border bg-card p-4 lg:flex">
        <div className="h-4 w-28 animate-pulse rounded bg-muted" />
        <div className="h-6 w-48 animate-pulse rounded bg-muted" />
        <div className="h-20 w-full animate-pulse rounded-lg bg-muted/70" />
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="h-14 w-full animate-pulse rounded-lg bg-muted/60" />
        ))}
      </div>
      <div className="flex flex-1 items-center justify-center">
        <div className="rounded-lg border border-border bg-card/90 px-3 py-2 font-mono text-[11px] text-muted-foreground">
          Initialising geospatial view…
        </div>
      </div>
    </div>
  )
}

const HotspotMapView = dynamic(
  () => import('@/components/map/hotspot-map-view').then((mod) => mod.HotspotMapView),
  { ssr: false, loading: () => <MapSkeleton /> },
)

export function HotspotMapLoader() {
  return (
    <Suspense fallback={<MapSkeleton />}>
      <HotspotMapView />
    </Suspense>
  )
}
