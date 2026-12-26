import type { Metadata } from 'next'
import { RiskAnalyticsView } from '@/components/analytics/risk-analytics-view'

export const metadata: Metadata = {
  title: 'Risk Analytics',
  description:
    'Explore near-miss frequency, TTC distribution, severity, conflict trends, corridor comparisons and time-of-day risk patterns.',
}

export default function AnalyticsPage() {
  return <RiskAnalyticsView />
}
