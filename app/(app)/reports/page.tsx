import type { Metadata } from 'next'
import { ReportsView } from '@/components/reports/reports-view'

export const metadata: Metadata = {
  title: 'Reports & Insights',
  description:
    'Generate road safety briefs, compare monitoring periods, export near-miss event records as CSV and download analytical reports as PDF.',
}

export default function ReportsPage() {
  return <ReportsView />
}
