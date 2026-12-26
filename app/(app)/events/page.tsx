import { Suspense } from 'react'
import type { Metadata } from 'next'
import { EventsExplorer } from '@/components/events/events-explorer'
import { SkeletonBlock } from '@/components/controls'

export const metadata: Metadata = {
  title: 'Near-Miss Events',
  description:
    'Search and investigate flagged vehicle, two-wheeler and pedestrian near-miss interactions with TTC, PET, confidence scores and trajectory reconstructions.',
}

function EventsFallback() {
  return (
    <div className="mx-auto w-full max-w-[1560px] px-4 py-6 sm:px-6 lg:px-8" aria-busy="true">
      <SkeletonBlock className="h-4 w-28" />
      <SkeletonBlock className="mt-4 h-9 w-72" />
      <SkeletonBlock className="mt-3 h-4 w-full max-w-xl" />
      <SkeletonBlock className="mt-6 h-28 w-full" />
      <SkeletonBlock className="mt-4 h-[420px] w-full" />
    </div>
  )
}

export default function EventsPage() {
  return (
    <Suspense fallback={<EventsFallback />}>
      <EventsExplorer />
    </Suspense>
  )
}
