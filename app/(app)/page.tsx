import type { Metadata } from 'next'
import { DashboardView } from '@/components/dashboard/dashboard-view'

export const metadata: Metadata = {
  title: 'Overview — Road Safety Intelligence',
  description:
    'Monitor road safety performance across monitored corridors: near-miss trends, risk distribution, road user mix and high-risk locations.',
}

export default function OverviewPage() {
  return <DashboardView />
}
