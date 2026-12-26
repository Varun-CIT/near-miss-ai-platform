import type { Metadata } from 'next'
import { SettingsView } from '@/components/settings/settings-view'

export const metadata: Metadata = {
  title: 'Settings',
  description:
    'Manage your profile, monitoring region preferences, alert thresholds, notification routing, API integration status and pipeline health.',
}

export default function SettingsPage() {
  return <SettingsView />
}
