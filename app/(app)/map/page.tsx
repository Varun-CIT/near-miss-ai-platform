import type { Metadata } from 'next'
import { HotspotMapLoader } from '@/components/map/hotspot-map-loader'

export const metadata: Metadata = {
  title: 'Accident Hotspot Map',
  description:
    'Explore geospatial road safety risk: high-risk corridors, near-miss density, pedestrian and two-wheeler conflict zones around Chennai.',
}

export default function MapPage() {
  return <HotspotMapLoader />
}
