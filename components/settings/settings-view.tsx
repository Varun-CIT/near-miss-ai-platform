'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import {
  BellRing,
  Check,
  CircleAlert,
  Database,
  Gauge,
  Plug,
  Server,
  ShieldCheck,
  User,
} from 'lucide-react'
import { toast } from 'sonner'
import { useFilters } from '@/components/app-providers'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/controls'
import { Panel, PanelHeader } from '@/components/panel'
import { apiPaths } from '@/lib/api'
import { RANGE_OPTIONS, REGIONS } from '@/lib/data/catalog'
import { formatClock } from '@/lib/format'
import type { RangeKey, SystemHealth } from '@/lib/types'
import { cn } from '@/lib/utils'

const ENDPOINTS = [
  { method: 'GET', path: '/api/dashboard/overview', purpose: 'KPI cards, trends and distributions' },
  { method: 'GET', path: '/api/events', purpose: 'Searchable near-miss event records' },
  { method: 'GET', path: '/api/events/{event_id}', purpose: 'Investigation detail with trajectories' },
  { method: 'POST', path: '/api/videos/upload', purpose: 'Register footage and queue analysis' },
  { method: 'GET', path: '/api/videos/{video_id}/status', purpose: 'Processing stage and progress' },
  { method: 'GET', path: '/api/videos/{video_id}/results', purpose: 'Incident results for a clip' },
  { method: 'GET', path: '/api/analytics/risk', purpose: 'Frequency, TTC, severity and insights' },
  { method: 'GET', path: '/api/hotspots', purpose: 'Corridor risk, heatmap and zones' },
  { method: 'GET', path: '/api/system/health', purpose: 'Service health and backend mode' },
]

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p className="text-xs font-medium text-foreground">{label}</p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors focus-ring',
          checked ? 'bg-primary' : 'bg-muted',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 size-4 rounded-full bg-foreground shadow transition-transform',
            checked && 'translate-x-4',
          )}
        />
      </button>
    </div>
  )
}

function ThresholdSlider({
  label,
  description,
  value,
  min,
  max,
  step,
  suffix,
  onChange,
}: {
  label: string
  description: string
  value: number
  min: number
  max: number
  step: number
  suffix: string
  onChange: (value: number) => void
}) {
  return (
    <div className="py-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={`threshold-${label}`} className="text-xs font-medium text-foreground">
          {label}
        </label>
        <span className="font-mono text-xs tabular text-primary">
          {value.toFixed(step < 0.1 ? 1 : step < 1 ? 1 : 0)}
          {suffix}
        </span>
      </div>
      <input
        id={`threshold-${label}`}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-2 h-1.5 w-full cursor-pointer accent-[#22d3ee]"
      />
      <p className="mt-1 text-[11px] text-muted-foreground">{description}</p>
    </div>
  )
}

const STATUS_STYLES = {
  operational: { dot: 'bg-risk-low', text: 'text-risk-low', label: 'Operational' },
  degraded: { dot: 'bg-risk-medium', text: 'text-risk-medium', label: 'Degraded' },
  outage: { dot: 'bg-risk-high', text: 'text-risk-high', label: 'Outage' },
} as const

export function SettingsView() {
  const { regionId, setRegionId, rangeKey, setRangeKey } = useFilters()
  const { data: health, error: healthError, mutate } = useSWR<SystemHealth>('/api/system/health')

  const [profile, setProfile] = useState({
    name: 'A. Ramanathan',
    role: 'Road Safety Analyst',
    email: 'a.ramanathan@nearmiss.example',
    organisation: 'Chennai Metropolitan Traffic Intelligence Cell',
  })
  const [ttcThreshold, setTtcThreshold] = useState(1.5)
  const [highThreshold, setHighThreshold] = useState(68)
  const [mediumThreshold, setMediumThreshold] = useState(40)
  const [minConfidence, setMinConfidence] = useState(0.8)
  const [refreshSeconds, setRefreshSeconds] = useState(30)
  const [notifications, setNotifications] = useState({
    highRisk: true,
    analysisComplete: true,
    weeklyReport: true,
    corridorIncrease: false,
    emailDigest: true,
  })
  const [clock, setClock] = useState<string | null>(null)

  useEffect(() => {
    const update = () => setClock(formatClock(new Date()))
    update()
    const id = window.setInterval(update, 1000)
    return () => window.clearInterval(id)
  }, [])

  const backendConnected = health?.backend.mode === 'connected'

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8">
      <header className="max-w-2xl">
        <span className="eyebrow">Workspace</span>
        <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Settings</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground text-pretty">
          Profile, monitoring preferences, alert thresholds, notification routing and integration health
          for your NearMiss AI workspace.
        </p>
      </header>

      <div className="mt-6 grid gap-4 lg:grid-cols-12">
        {/* Left column */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
          <Panel>
            <PanelHeader
              title={
                <span className="flex items-center gap-2">
                  <User className="size-3.5 text-primary" aria-hidden />
                  User Profile
                </span>
              }
              description="Shown on generated reports and review logs"
            />
            <form
              className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5"
              onSubmit={(event) => {
                event.preventDefault()
                toast.success('Profile saved for this session', { description: profile.name })
              }}
            >
              {(
                [
                  { key: 'name', label: 'Full name', type: 'text' },
                  { key: 'role', label: 'Role', type: 'text' },
                  { key: 'email', label: 'Work email', type: 'email' },
                  { key: 'organisation', label: 'Organisation', type: 'text' },
                ] as const
              ).map((field) => (
                <label key={field.key} className="flex flex-col gap-1.5">
                  <span className="eyebrow">{field.label}</span>
                  <input
                    type={field.type}
                    value={profile[field.key]}
                    onChange={(event) =>
                      setProfile((current) => ({ ...current, [field.key]: event.target.value }))
                    }
                    className="h-9 w-full rounded-lg border border-border bg-background/50 px-3 text-sm text-foreground outline-none transition-colors focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
                  />
                </label>
              ))}
              <div className="flex items-center gap-2 sm:col-span-2">
                <Button type="submit" size="lg" className="h-9">
                  <Check className="size-3.5" aria-hidden />
                  Save changes
                </Button>
                <span className="text-[11px] text-muted-foreground">
                  Preferences apply to this workspace session.
                </span>
              </div>
            </form>
          </Panel>

          <Panel>
            <PanelHeader
              title={
                <span className="flex items-center gap-2">
                  <Gauge className="size-3.5 text-primary" aria-hidden />
                  Monitoring Region Preferences
                </span>
              }
              description="Defaults applied across the dashboard and filters"
            />
            <div className="flex flex-col gap-4 p-4 sm:p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <span className="eyebrow">Default monitoring region</span>
                  <SelectField
                    ariaLabel="Default monitoring region"
                    value={regionId}
                    onChange={setRegionId}
                    options={REGIONS.map((region) => ({ value: region.id, label: region.name }))}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="eyebrow">Default date range</span>
                  <SelectField
                    ariaLabel="Default date range"
                    value={rangeKey}
                    onChange={(value) => setRangeKey(value as RangeKey)}
                    options={RANGE_OPTIONS.map((option) => ({ value: option.key, label: option.label }))}
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="eyebrow">Live feed refresh interval</span>
                <SelectField
                  ariaLabel="Live feed refresh interval"
                  value={String(refreshSeconds)}
                  onChange={(value) => {
                    setRefreshSeconds(Number(value))
                    toast.success(`Refresh interval set to ${value} seconds`)
                  }}
                  options={[
                    { value: '10', label: 'Every 10 seconds' },
                    { value: '30', label: 'Every 30 seconds' },
                    { value: '60', label: 'Every minute' },
                    { value: '300', label: 'Every 5 minutes' },
                  ]}
                />
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Changing the region or date range here updates the global filter used by every
                intelligence page.
              </p>
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title={
                <span className="flex items-center gap-2">
                  <CircleAlert className="size-3.5 text-primary" aria-hidden />
                  Alert Thresholds &amp; Risk Classification
                </span>
              }
              description="Thresholds used when flagging interactions"
              actions={
                <button
                  type="button"
                  onClick={() => {
                    setTtcThreshold(1.5)
                    setHighThreshold(68)
                    setMediumThreshold(40)
                    setMinConfidence(0.8)
                    toast.info('Thresholds reset to defaults')
                  }}
                  className="text-[11px] text-primary transition-opacity hover:opacity-80 focus-ring"
                >
                  Reset defaults
                </button>
              }
            />
            <div className="grid gap-x-6 p-4 sm:grid-cols-2 sm:p-5">
              <ThresholdSlider
                label="TTC alert threshold"
                description="Interactions with a predicted TTC at or below this value trigger an alert."
                value={ttcThreshold}
                min={0.5}
                max={3}
                step={0.1}
                suffix=" s"
                onChange={setTtcThreshold}
              />
              <ThresholdSlider
                label="High-risk score threshold"
                description="Risk score at or above this value is classified as high risk."
                value={highThreshold}
                min={55}
                max={90}
                step={1}
                suffix="/100"
                onChange={setHighThreshold}
              />
              <ThresholdSlider
                label="Medium-risk score threshold"
                description="Risk score at or above this value is classified as medium risk."
                value={mediumThreshold}
                min={20}
                max={60}
                step={1}
                suffix="/100"
                onChange={(value) => setMediumThreshold(Math.min(value, highThreshold - 5))}
              />
              <ThresholdSlider
                label="Minimum model confidence"
                description="Detections below this confidence are excluded from event counts."
                value={minConfidence}
                min={0.5}
                max={0.99}
                step={0.01}
                suffix=""
                onChange={setMinConfidence}
              />
            </div>
            <div className="grid gap-2 border-t border-border/70 px-4 py-4 sm:grid-cols-3 sm:px-5">
              {[
                { label: 'High risk', range: `Score ≥ ${highThreshold}`, color: 'border-risk-high/30 bg-risk-high/[0.06]', text: 'text-risk-high' },
                { label: 'Medium risk', range: `Score ${mediumThreshold}–${highThreshold - 1}`, color: 'border-risk-medium/30 bg-risk-medium/[0.06]', text: 'text-risk-medium' },
                { label: 'Low risk', range: `Score < ${mediumThreshold}`, color: 'border-risk-low/30 bg-risk-low/[0.06]', text: 'text-risk-low' },
              ].map((tier) => (
                <div key={tier.label} className={cn('rounded-lg border p-3', tier.color)}>
                  <p className={cn('font-mono text-[10px] tracking-[0.1em] uppercase', tier.text)}>{tier.label}</p>
                  <p className="mt-1.5 text-xs text-foreground/90">{tier.range}</p>
                </div>
              ))}
            </div>
            <div className="border-t border-border/70 px-4 py-3 sm:px-5">
              <Button
                size="lg"
                className="h-9"
                onClick={() =>
                  toast.success('Thresholds saved', {
                    description: `TTC ≤ ${ttcThreshold.toFixed(1)} s triggers alerts; high risk ≥ ${highThreshold}; medium ≥ ${mediumThreshold}.`,
                  })
                }
              >
                <Check className="size-3.5" aria-hidden />
                Save thresholds
              </Button>
            </div>
          </Panel>
        </div>

        {/* Right column */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
          <Panel>
            <PanelHeader
              title={
                <span className="flex items-center gap-2">
                  <BellRing className="size-3.5 text-primary" aria-hidden />
                  Notification Settings
                </span>
              }
              description="Choose which events route to your inbox"
            />
            <div className="divide-y divide-border/60 px-4 sm:px-5">
              <ToggleRow
                label="High-risk event flagged"
                description="Notify when a new interaction crosses the high-risk tier."
                checked={notifications.highRisk}
                onChange={(value) => setNotifications((current) => ({ ...current, highRisk: value }))}
              />
              <ToggleRow
                label="Analysis job completed"
                description="Notify when uploaded footage finishes processing."
                checked={notifications.analysisComplete}
                onChange={(value) =>
                  setNotifications((current) => ({ ...current, analysisComplete: value }))
                }
              />
              <ToggleRow
                label="Weekly report ready"
                description="Receive the recurring road safety brief for the default region."
                checked={notifications.weeklyReport}
                onChange={(value) => setNotifications((current) => ({ ...current, weeklyReport: value }))}
              />
              <ToggleRow
                label="Corridor risk increase"
                description="Notify when a monitored corridor's risk score rises by 5 points or more."
                checked={notifications.corridorIncrease}
                onChange={(value) =>
                  setNotifications((current) => ({ ...current, corridorIncrease: value }))
                }
              />
              <ToggleRow
                label="Email digest"
                description="Batch non-urgent notifications into a daily summary."
                checked={notifications.emailDigest}
                onChange={(value) => setNotifications((current) => ({ ...current, emailDigest: value }))}
              />
            </div>
            <div className="border-t border-border/70 px-4 py-3 sm:px-5">
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Notification delivery connects to your messaging provider in production. In
                demonstration mode, alerts appear in the notification tray.
              </p>
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title={
                <span className="flex items-center gap-2">
                  <Plug className="size-3.5 text-primary" aria-hidden />
                  API Integration Status
                </span>
              }
              description="Service layer endpoints ready for a FastAPI backend"
              actions={
                <span
                  className={cn(
                    'rounded-md border px-2 py-0.5 font-mono text-[9px] tracking-wide uppercase',
                    backendConnected
                      ? 'border-risk-low/30 bg-risk-low/10 text-risk-low'
                      : 'border-risk-medium/30 bg-risk-medium/10 text-risk-medium',
                  )}
                >
                  {backendConnected ? 'Backend connected' : 'Demonstration adapter'}
                </span>
              }
            />
            <div className="flex flex-col gap-3 p-4 sm:p-5">
              <div className="flex items-start gap-2.5 rounded-lg border border-border bg-background/40 p-3">
                <Database className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground">
                    {backendConnected ? 'Connected inference backend' : 'Built-in sample API'}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed break-words text-muted-foreground">
                    {health?.backend.note ??
                      'Serving the demonstration dataset. Set NEXT_PUBLIC_API_BASE_URL to point the service layer at a FastAPI inference service.'}
                  </p>
                  {health?.backend.apiBaseUrl && (
                    <p className="mt-1.5 font-mono text-[10px] break-all text-primary">
                      {health.backend.apiBaseUrl}
                    </p>
                  )}
                </div>
              </div>
              <div className="overflow-hidden rounded-lg border border-border">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-muted/40 font-mono text-[9px] tracking-[0.08em] text-muted-foreground uppercase">
                    <tr>
                      <th scope="col" className="px-2.5 py-2 font-medium">Method</th>
                      <th scope="col" className="px-2.5 py-2 font-medium">Endpoint</th>
                      <th scope="col" className="px-2.5 py-2 text-right font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {ENDPOINTS.map((endpoint) => (
                      <tr key={endpoint.path}>
                        <td className="px-2.5 py-2">
                          <span
                            className={cn(
                              'rounded px-1 py-0.5 font-mono text-[9px] font-semibold',
                              endpoint.method === 'POST'
                                ? 'bg-risk-medium/15 text-risk-medium'
                                : 'bg-primary/10 text-primary',
                            )}
                          >
                            {endpoint.method}
                          </span>
                        </td>
                        <td className="px-2.5 py-2">
                          <span className="block font-mono text-[10px] text-foreground/90">{endpoint.path}</span>
                          <span className="mt-0.5 block text-[10px] text-muted-foreground">{endpoint.purpose}</span>
                        </td>
                        <td className="px-2.5 py-2 text-right">
                          <span className="font-mono text-[9px] text-risk-low">Ready</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                The UI calls these routes through <code className="font-mono text-foreground/80">lib/api.ts</code>.
                Point <code className="font-mono text-foreground/80">NEXT_PUBLIC_API_BASE_URL</code> at your FastAPI
                service to switch backends without component changes.
              </p>
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title={
                <span className="flex items-center gap-2">
                  <Server className="size-3.5 text-primary" aria-hidden />
                  System Health
                </span>
              }
              description="Service status for the intelligence pipeline"
              actions={
                <button
                  type="button"
                  onClick={() => {
                    mutate()
                    toast.info('Health check refreshed')
                  }}
                  className="text-[11px] text-primary transition-opacity hover:opacity-80 focus-ring"
                >
                  Recheck
                </button>
              }
            />
            {healthError && (
              <p className="px-4 py-4 text-xs text-muted-foreground sm:px-5">
                Health endpoint unreachable. Retry the check or verify the API service.
              </p>
            )}
            {!health && !healthError && (
              <div className="flex flex-col gap-2 p-4 sm:p-5">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="h-10 animate-pulse rounded-lg bg-muted/60" />
                ))}
              </div>
            )}
            {health && (
              <>
                <div className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-3 sm:px-5">
                  <span className="flex items-center gap-2 text-xs font-medium text-foreground">
                    <ShieldCheck className="size-3.5 text-risk-low" aria-hidden />
                    {health.status === 'operational' ? 'All pipeline services operational' : 'Pipeline partially degraded'}
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground tabular">
                    {clock ?? formatClock(health.checkedAt)} IST
                  </span>
                </div>
                <ul className="divide-y divide-border/60">
                  {health.services.map((service) => {
                    const style = STATUS_STYLES[service.status]
                    return (
                      <li key={service.id} className="flex items-start justify-between gap-3 px-4 py-2.5 sm:px-5">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-foreground">{service.name}</p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">{service.description}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className={cn('inline-flex items-center gap-1.5 font-mono text-[10px] uppercase', style.text)}>
                            <span className={cn('size-1.5 rounded-full', style.dot)} aria-hidden />
                            {style.label}
                          </span>
                          <p className="mt-1 font-mono text-[10px] text-muted-foreground tabular">
                            {service.latencyMs} ms · {service.uptimePct}%
                          </p>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border/70 px-4 py-3 text-[11px] sm:px-5">
                  {health.pipeline.map((item) => (
                    <div key={item.label} className="flex flex-col">
                      <dt className="font-mono text-[9px] tracking-[0.08em] text-muted-foreground uppercase">
                        {item.label}
                      </dt>
                      <dd className="mt-0.5 text-foreground/90">{item.value}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </Panel>
        </div>
      </div>

      <p className="mt-6 text-[11px] leading-relaxed text-muted-foreground/80">
        Configuration changes in this workspace apply to the current session. Sample metrics are
        generated demonstration data. API status is reported by{' '}
        <code className="font-mono">{apiPaths.systemHealth}</code>.
      </p>
    </div>
  )
}
