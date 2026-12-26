'use client'

import { useMemo, useState } from 'react'
import useSWR from 'swr'
import {
  Check,
  Clock,
  FileDown,
  FileSpreadsheet,
  FileText,
  History,
  Lightbulb,
  ShieldAlert,
  Target,
} from 'lucide-react'
import { toast } from 'sonner'
import { useFilters } from '@/components/app-providers'
import { DeltaBadge, EmptyState, ErrorState, SkeletonBlock } from '@/components/controls'
import { FilterControls } from '@/components/filter-controls'
import { LogoMark } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { Panel, PanelHeader } from '@/components/panel'
import { apiPaths } from '@/lib/api'
import { RANGE_OPTIONS } from '@/lib/data/catalog'
import { formatDateTime, formatNumber, riskLabel } from '@/lib/format'
import {
  REPORT_SECTIONS,
  buildReportModel,
  exportEventsCsv,
  exportReportPdf,
  type ReportModel,
} from '@/lib/report'
import type {
  DashboardOverview,
  EventsResponse,
  ReportSectionKey,
  RiskAnalyticsResponse,
} from '@/lib/types'
import { cn } from '@/lib/utils'

interface HistoryEntry {
  id: string
  model: ReportModel
  sections: ReportSectionKey[]
  savedAt: string
  rangeKey: string
}

const ALL_SECTIONS = REPORT_SECTIONS.map((section) => section.key)

function ReportDocument({
  model,
  sections,
}: {
  model: ReportModel
  sections: ReportSectionKey[]
}) {
  const show = (key: ReportSectionKey) => sections.includes(key)
  let step = 0
  const stepLabel = () => String(++step).padStart(2, '0')

  return (
    <article className="rounded-xl border border-border bg-card">
      <header className="relative overflow-hidden border-b border-border px-5 py-6 sm:px-8 sm:py-8">
        <div className="hairline-grid pointer-events-none absolute inset-0 opacity-40" aria-hidden />
        <div className="relative">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <LogoMark className="size-7" />
              <span className="font-mono text-[10px] tracking-[0.16em] text-primary uppercase">
                NearMiss AI · Road Safety Brief
              </span>
            </div>
            <span className="rounded-md border border-risk-medium/30 bg-risk-medium/[0.08] px-2 py-1 font-mono text-[9px] tracking-[0.1em] text-risk-medium uppercase">
              Demonstration dataset
            </span>
          </div>
          <h2 className="mt-5 text-2xl leading-tight font-semibold tracking-tight text-foreground text-balance sm:text-3xl">
            {model.title}
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">{model.subtitle}</p>
          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-2 border-t border-border/70 pt-4 font-mono text-[10px] sm:grid-cols-4">
            <div>
              <dt className="text-muted-foreground/70 uppercase">Region</dt>
              <dd className="mt-1 text-[11px] text-foreground/90">{model.regionName}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground/70 uppercase">Window</dt>
              <dd className="mt-1 text-[11px] text-foreground/90">{model.rangeLabel}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground/70 uppercase">Period</dt>
              <dd className="mt-1 text-[11px] text-foreground/90">
                {model.periodStart} → {model.periodEnd}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground/70 uppercase">Generated</dt>
              <dd className="mt-1 text-[11px] text-foreground/90">{model.generatedAt} IST</dd>
            </div>
          </dl>
        </div>
      </header>

      <div className="flex flex-col gap-7 px-5 py-6 sm:px-8 sm:py-8">
        {show('executive_summary') && (
          <section aria-label="Executive summary">
            <h3 className="flex items-center gap-2 text-sm font-medium tracking-tight text-foreground">
              <span className="font-mono text-[10px] text-primary">{stepLabel()}</span>
              Executive summary
            </h3>
            <ul className="mt-3 flex flex-col gap-2.5">
              {model.executiveSummary.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-foreground/85 text-pretty">
                  <span className="mt-2 size-1 shrink-0 rounded-full bg-primary" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </section>
        )}

        {show('monitoring_overview') && (
          <section aria-label="Monitoring overview">
            <h3 className="flex items-center gap-2 text-sm font-medium tracking-tight text-foreground">
              <span className="font-mono text-[10px] text-primary">{stepLabel()}</span>
              Monitoring overview
            </h3>
            <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {model.stats.map((stat) => (
                <div key={stat.label} className="rounded-lg border border-border/70 bg-background/40 p-3">
                  <dt className="font-mono text-[9px] tracking-[0.1em] text-muted-foreground uppercase">
                    {stat.label}
                  </dt>
                  <dd className="mt-1.5 font-mono text-xl leading-none font-medium tabular text-foreground">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {(show('near_miss_statistics') || show('risk_classification')) && (
          <section aria-label="Near-miss statistics and risk classification">
            <h3 className="flex items-center gap-2 text-sm font-medium tracking-tight text-foreground">
              <span className="font-mono text-[10px] text-primary">{stepLabel()}</span>
              Near-miss statistics &amp; risk classification
            </h3>
            <div className="mt-3 overflow-hidden rounded-lg border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 font-mono text-[10px] tracking-[0.08em] text-muted-foreground uppercase">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-medium">Classification</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Events</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Share of flagged</th>
                  </tr>
                </thead>
                <tbody>
                  {model.riskRows.map((row) => (
                    <tr key={row.label} className="border-t border-border/60">
                      <td className="px-3 py-2 text-foreground/90">{row.label}</td>
                      <td className="px-3 py-2 text-right font-mono tabular text-foreground">{row.count}</td>
                      <td className="px-3 py-2 text-right font-mono tabular text-muted-foreground">{row.share}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {show('high_risk_locations') && (
          <section aria-label="High-risk locations">
            <h3 className="flex items-center gap-2 text-sm font-medium tracking-tight text-foreground">
              <span className="font-mono text-[10px] text-primary">{stepLabel()}</span>
              High-risk locations
            </h3>
            {model.locations.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">No corridor activity recorded in this selection.</p>
            ) : (
              <ol className="mt-3 flex flex-col gap-2">
                {model.locations.map((location, index) => (
                  <li
                    key={location.name}
                    className="flex items-start gap-3 rounded-lg border border-border/70 bg-background/30 p-3"
                  >
                    <span className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-foreground">{location.name}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {location.nearMisses} near-miss events · most frequent: {location.topConflict} · trend{' '}
                        {location.trendPct >= 0 ? '+' : ''}
                        {location.trendPct}%
                      </p>
                    </div>
                    <span className="shrink-0 text-right">
                      <span className="block font-mono text-sm tabular text-foreground">{location.riskScore}</span>
                      <span className="block font-mono text-[9px] tracking-wide text-muted-foreground uppercase">
                        {location.riskLevel}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        {show('identified_patterns') && (
          <section aria-label="Identified patterns">
            <h3 className="flex items-center gap-2 text-sm font-medium tracking-tight text-foreground">
              <span className="font-mono text-[10px] text-primary">{stepLabel()}</span>
              Identified patterns
            </h3>
            {model.patterns.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">No patterns could be derived from the selected sample.</p>
            ) : (
              <div className="mt-3 flex flex-col gap-3">
                {model.patterns.map((pattern) => (
                  <div key={pattern.title} className="rounded-lg border border-border/70 bg-background/30 p-3.5">
                    <p className="flex items-start gap-2 text-xs font-medium text-foreground">
                      <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                      {pattern.title}
                    </p>
                    <p className="mt-1.5 pl-5.5 text-[12px] leading-relaxed text-muted-foreground text-pretty">
                      {pattern.body}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {show('recommended_interventions') && (
          <section aria-label="Recommended safety interventions">
            <h3 className="flex items-center gap-2 text-sm font-medium tracking-tight text-foreground">
              <span className="font-mono text-[10px] text-primary">{stepLabel()}</span>
              Recommended safety interventions
            </h3>
            {model.interventions.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">No interventions available for this window.</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2.5">
                {model.interventions.map((intervention, index) => (
                  <li key={`${intervention.title}-${index}`} className="rounded-lg border border-border/70 bg-background/30 p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-xs font-medium text-foreground">{intervention.title}</p>
                      <span className="rounded-md border border-border px-1.5 py-0.5 font-mono text-[9px] tracking-wide text-muted-foreground uppercase">
                        {intervention.horizon}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[10px] text-primary/90">{intervention.segment}</p>
                    <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">{intervention.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <footer className="rounded-lg border border-dashed border-border px-4 py-3">
          <p className="font-mono text-[9px] tracking-[0.12em] text-muted-foreground uppercase">
            Methodology &amp; data notice
          </p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">{model.methodology}</p>
        </footer>
      </div>
    </article>
  )
}

export function ReportsView() {
  const { filters, region, rangeLabel, rangeKey } = useFilters()
  const { data: overview, error, isLoading, mutate } = useSWR<DashboardOverview>(
    apiPaths.overview(filters),
  )
  const { data: analytics } = useSWR<RiskAnalyticsResponse>(apiPaths.analytics(filters))
  const { data: eventsData } = useSWR<EventsResponse>(apiPaths.events(filters))

  const [title, setTitle] = useState('')
  const [sections, setSections] = useState<ReportSectionKey[]>(ALL_SECTIONS)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)

  const effectiveTitle = title.trim() || `${region.shortName} Road Safety Brief`
  const liveModel = useMemo(
    () =>
      overview
        ? buildReportModel(overview, analytics, {
            title: effectiveTitle,
            rangeLabel,
            sections,
          })
        : null,
    [overview, analytics, effectiveTitle, rangeLabel, sections],
  )

  const activeEntry = history.find((entry) => entry.id === activeId) ?? null
  const previewModel = activeEntry ? activeEntry.model : liveModel
  const previewSections = activeEntry ? activeEntry.sections : sections

  const toggleSection = (key: ReportSectionKey) => {
    setSections((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    )
  }

  const handleGenerate = () => {
    if (!liveModel) return
    if (sections.length === 0) {
      toast.warning('Select at least one report section')
      return
    }
    const id = `RPT-${Date.now().toString(36).toUpperCase()}`
    const entry: HistoryEntry = {
      id,
      model: liveModel,
      sections: [...sections],
      savedAt: new Date().toISOString(),
      rangeKey,
    }
    setHistory((current) => [entry, ...current])
    setActiveId(id)
    toast.success('Report generated', {
      description: `${effectiveTitle} added to report history with ${sections.length} sections.`,
    })
  }

  const handlePdf = () => {
    if (!previewModel) return
    if (previewSections.length === 0) {
      toast.warning('Select at least one report section')
      return
    }
    exportReportPdf(
      previewModel,
      `nearmiss-report-${region.id}-${rangeKey}.pdf`,
      previewSections,
    )
    toast.success('PDF downloaded', {
      description: `${previewModel.title} · ${previewSections.length} sections`,
    })
  }

  const handleCsv = () => {
    const events = eventsData?.events ?? []
    if (events.length === 0) {
      toast.warning('No event records available to export')
      return
    }
    exportEventsCsv(events, `nearmiss-events-${region.id}-${rangeKey}.csv`)
    toast.success('Event records exported', { description: `${events.length} CSV rows downloaded` })
  }

  const rangeOption = RANGE_OPTIONS.find((option) => option.key === rangeKey) ?? RANGE_OPTIONS[1]
  const comparisonKpis = overview?.kpis ?? []

  return (
    <div className="mx-auto w-full max-w-[1560px] px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <span className="eyebrow">Reporting</span>
          <h1 className="mt-2.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Reports &amp; Insights
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground text-pretty">
            Assemble a road safety brief from the selected region and window, export event records
            and download a formatted analytical report.
          </p>
        </div>
        <FilterControls />
      </header>

      {error && (
        <ErrorState
          className="mt-5"
          message={error instanceof Error ? error.message : 'Unable to load reporting data.'}
          onRetry={() => mutate()}
        />
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-12">
        {/* Left builder rail */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-4 xl:col-span-4">
          <Panel>
            <PanelHeader title="Build your report" description="Title, sections and output format" />
            <div className="flex flex-col gap-3.5 p-4 sm:p-5">
              <label className="flex flex-col gap-1.5">
                <span className="eyebrow">Report title</span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder={`${region.shortName} Road Safety Brief`}
                  maxLength={80}
                  className="h-9 w-full rounded-lg border border-border bg-background/50 px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
                />
              </label>

              <fieldset>
                <legend className="eyebrow">Sections</legend>
                <div className="mt-2 flex flex-col gap-1.5">
                  {REPORT_SECTIONS.map((section) => {
                    const checked = sections.includes(section.key)
                    return (
                      <button
                        key={section.key}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        onClick={() => toggleSection(section.key)}
                        className={cn(
                          'flex items-start gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors focus-ring',
                          checked
                            ? 'border-primary/25 bg-primary/[0.04]'
                            : 'border-border bg-background/30 hover:border-border/80',
                        )}
                      >
                        <span
                          className={cn(
                            'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border',
                            checked ? 'border-primary bg-primary text-primary-foreground' : 'border-border',
                          )}
                          aria-hidden
                        >
                          {checked && <Check className="size-3" />}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-medium text-foreground">{section.label}</span>
                          <span className="mt-0.5 block text-[11px] text-muted-foreground">
                            {section.description}
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setSections(ALL_SECTIONS)}
                    className="text-[11px] text-primary transition-opacity hover:opacity-80 focus-ring"
                  >
                    Select all
                  </button>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {sections.length}/{ALL_SECTIONS.length} included
                  </span>
                </div>
              </fieldset>

              <div className="flex flex-col gap-2 border-t border-border/70 pt-3">
                <Button size="lg" className="h-10 w-full" onClick={handleGenerate} disabled={!overview}>
                  <FileText className="size-4" aria-hidden />
                  Generate report
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline" size="lg" className="h-9" onClick={handlePdf} disabled={!previewModel}>
                    <FileDown className="size-3.5" aria-hidden />
                    Download PDF
                  </Button>
                  <Button variant="outline" size="lg" className="h-9" onClick={handleCsv} disabled={!eventsData}>
                    <FileSpreadsheet className="size-3.5" aria-hidden />
                    Export CSV
                  </Button>
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Reports are generated from the demonstration dataset for {region.name} · {rangeLabel.toLowerCase()}.
                </p>
              </div>
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title="Compare Monitoring Periods"
              description={`Current ${rangeOption.days} days vs previous ${rangeOption.days} days`}
            />
            {comparisonKpis.length === 0 ? (
              <div className="p-4">
                <SkeletonBlock className="h-24 w-full" />
              </div>
            ) : (
              <ul className="divide-y divide-border/60">
                {comparisonKpis.map((kpi) => (
                  <li key={kpi.id} className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
                    <span className="min-w-0">
                      <span className="block truncate text-xs text-foreground/90">{kpi.label}</span>
                      <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground tabular">
                        {formatNumber(kpi.previous)} → {formatNumber(kpi.value)}
                      </span>
                    </span>
                    <DeltaBadge deltaPct={kpi.deltaPct} positiveWhen={kpi.positiveWhen} suffix="" />
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHeader
              title="Report History"
              description="Reports generated in this session"
              actions={
                history.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setActiveId(null)}
                    className={cn(
                      'text-[11px] text-primary transition-opacity hover:opacity-80 focus-ring',
                      activeId === null && 'pointer-events-none opacity-40',
                    )}
                  >
                    View live preview
                  </button>
                ) : undefined
              }
            />
            {history.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={History}
                  title="No generated reports yet"
                  description="Use “Generate report” to snapshot the current analysis. Each snapshot can be reviewed and downloaded again."
                  className="border-0 py-6"
                />
              </div>
            ) : (
              <ul className="divide-y divide-border/60">
                {history.map((entry) => (
                  <li key={entry.id} className="flex items-start gap-2.5 px-4 py-3 sm:px-5">
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-background/40 text-primary">
                      <FileText className="size-3.5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-foreground">{entry.model.title}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                        {entry.id} · {entry.sections.length} sections · {formatDateTime(entry.savedAt)} IST
                      </p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveId(entry.id)}
                          className={cn(
                            'rounded-md border px-2 py-1 text-[11px] font-medium transition-colors focus-ring',
                            activeId === entry.id
                              ? 'border-primary/40 bg-primary/10 text-primary'
                              : 'border-border text-foreground/85 hover:border-primary/40 hover:text-primary',
                          )}
                        >
                          {activeId === entry.id ? 'Viewing' : 'View'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            exportReportPdf(
                              entry.model,
                              `nearmiss-report-${entry.id}.pdf`,
                              entry.sections,
                            )
                            toast.success('PDF downloaded', { description: entry.model.title })
                          }}
                          className="rounded-md border border-border px-2 py-1 text-[11px] text-foreground/85 transition-colors hover:border-primary/40 hover:text-primary focus-ring"
                        >
                          PDF
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        {/* Preview */}
        <div className="min-w-0 lg:col-span-8">
          {isLoading && !overview && (
            <div className="flex flex-col gap-3" aria-busy="true">
              <SkeletonBlock className="h-40 w-full" />
              <SkeletonBlock className="h-6 w-1/2" />
              <SkeletonBlock className="h-24 w-full" />
              <SkeletonBlock className="h-32 w-full" />
            </div>
          )}
          {overview && previewModel && (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="eyebrow">{activeEntry ? `Snapshot ${activeEntry.id}` : 'Live preview'}</span>
                  {activeEntry && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      <Clock className="size-2.5" aria-hidden />
                      {formatDateTime(activeEntry.savedAt)} IST
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="hidden items-center gap-2 font-mono text-[10px] text-muted-foreground sm:flex">
                    <Target className="size-3" aria-hidden />
                    {riskLabel(overview.highRiskLocations[0]?.riskLevel ?? 'low')} leading tier
                  </span>
                  <Button variant="outline" size="sm" className="h-8" onClick={handlePdf}>
                    <FileDown className="size-3.5" aria-hidden />
                    Download PDF
                  </Button>
                </div>
              </div>
              {previewSections.length === 0 ? (
                <EmptyState
                  icon={ShieldAlert}
                  title="No sections selected"
                  description="Choose at least one section in the report builder to preview the document."
                  className="bg-card/40 py-16"
                />
              ) : (
                <ReportDocument model={previewModel} sections={previewSections} />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
