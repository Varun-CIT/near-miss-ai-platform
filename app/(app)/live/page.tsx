import type { Metadata } from 'next'
import { LiveIntelligence } from '@/components/live/live-intelligence'

export const metadata: Metadata = {
  title: 'Live Video Intelligence',
  description:
    'Monitor a junction feed with detection overlays, object tracking IDs, trajectory prediction, TTC estimates and risk alerts.',
}

export default function LivePage() {
  return <LiveIntelligence />
}
