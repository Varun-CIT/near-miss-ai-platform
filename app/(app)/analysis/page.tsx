import type { Metadata } from 'next'
import { AnalysisWorkbench } from '@/components/analysis/analysis-workbench'

export const metadata: Metadata = {
  title: 'Video Analysis',
  description:
    'Upload traffic footage, run near-miss detection and TTC risk scoring, and export incident results and reports.',
}

export default function AnalysisPage() {
  return <AnalysisWorkbench />
}
