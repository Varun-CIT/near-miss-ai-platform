import type { LucideIcon } from 'lucide-react'
import {
  ChartNoAxesColumn,
  FileText,
  LayoutDashboard,
  Map,
  Radio,
  ScanSearch,
  Settings,
  TriangleAlert,
} from 'lucide-react'

export interface NavItem {
  href: string
  label: string
  shortLabel: string
  icon: LucideIcon
  description: string
  badge?: 'live'
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Operations',
    items: [
      {
        href: '/',
        label: 'Overview',
        shortLabel: 'Overview',
        icon: LayoutDashboard,
        description: 'Road safety intelligence dashboard',
      },
      {
        href: '/live',
        label: 'Live Intelligence',
        shortLabel: 'Live',
        icon: Radio,
        description: 'Monitor feeds with detection overlays',
        badge: 'live',
      },
      {
        href: '/analysis',
        label: 'Video Analysis',
        shortLabel: 'Analysis',
        icon: ScanSearch,
        description: 'Upload footage and run conflict analysis',
      },
      {
        href: '/events',
        label: 'Near-Miss Events',
        shortLabel: 'Events',
        icon: TriangleAlert,
        description: 'Search, filter and investigate events',
      },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      {
        href: '/analytics',
        label: 'Risk Analytics',
        shortLabel: 'Analytics',
        icon: ChartNoAxesColumn,
        description: 'Patterns, distribution and comparison',
      },
      {
        href: '/map',
        label: 'Hotspot Map',
        shortLabel: 'Map',
        icon: Map,
        description: 'Geospatial risk and conflict zones',
      },
      {
        href: '/reports',
        label: 'Reports & Insights',
        shortLabel: 'Reports',
        icon: FileText,
        description: 'Generate and export safety reports',
      },
    ],
  },
]

export const SETTINGS_NAV: NavItem = {
  href: '/settings',
  label: 'Settings',
  shortLabel: 'Settings',
  icon: Settings,
  description: 'Thresholds, notifications and integrations',
}

export const PAGE_META: { href: string; title: string; section: string }[] = [
  { href: '/', title: 'Road Safety Intelligence', section: 'Operations' },
  { href: '/live', title: 'Live Video Intelligence', section: 'Operations' },
  { href: '/analysis', title: 'Video Analysis', section: 'Operations' },
  { href: '/events', title: 'Near-Miss Events', section: 'Operations' },
  { href: '/analytics', title: 'Risk Analytics', section: 'Intelligence' },
  { href: '/map', title: 'Accident Hotspot Map', section: 'Intelligence' },
  { href: '/reports', title: 'Reports & Insights', section: 'Intelligence' },
  { href: '/settings', title: 'Settings', section: 'Workspace' },
]

export function pageMetaFor(pathname: string) {
  if (pathname === '/') return PAGE_META[0]
  return (
    PAGE_META.filter((item) => item.href !== '/').find(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
    ) ?? PAGE_META[0]
  )
}
