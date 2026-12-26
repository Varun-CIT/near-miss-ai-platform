'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import useSWR from 'swr'
import {
  Bell,
  Building2,
  ChevronDown,
  Database,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  TriangleAlert,
  User,
} from 'lucide-react'
import { toast } from 'sonner'
import { useFilters } from '@/components/app-providers'
import { CommandPalette } from '@/components/shell/command-palette'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { formatRelative } from '@/lib/format'
import { pageMetaFor } from '@/lib/nav'
import type { SystemHealth } from '@/lib/types'
import { cn } from '@/lib/utils'

const NOTIFICATIONS = [
  {
    id: 'n1',
    title: 'High-risk interaction flagged',
    detail: 'Anna Salai · Teynampet — pedestrian × car, TTC 0.7 s',
    minutesAgo: 4,
    level: 'high' as const,
    href: '/events?risk=high',
  },
  {
    id: 'n2',
    title: 'Video analysis completed',
    detail: 'OMR · Perungudi clip processed — 3 incidents detected',
    minutesAgo: 22,
    level: 'medium' as const,
    href: '/analysis',
  },
  {
    id: 'n3',
    title: 'Corridor risk increased',
    detail: 'Kathipara Junction risk score moved up 6 points this week',
    minutesAgo: 68,
    level: 'medium' as const,
    href: '/map?segment=seg-kathipara',
  },
  {
    id: 'n4',
    title: 'New report available',
    detail: 'Weekly road safety brief — Chennai Metropolitan Region',
    minutesAgo: 190,
    level: 'low' as const,
    href: '/reports',
  },
]

const LEVEL_DOT = {
  high: 'bg-risk-high',
  medium: 'bg-risk-medium',
  low: 'bg-risk-low',
}

export function Topbar({ onOpenMobile }: { onOpenMobile: () => void }) {
  const pathname = usePathname()
  const router = useRouter()
  const { region } = useFilters()
  const meta = pageMetaFor(pathname)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [lastOpened, setLastOpened] = useState<number | null>(null)

  const { data: health } = useSWR<SystemHealth>('/api/system/health')

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const statusLabel =
    health?.status === 'operational'
      ? 'All systems operational'
      : health?.status === 'degraded'
        ? 'Partial degradation'
        : health
          ? 'Service disruption'
          : 'Checking systems'

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur-md sm:gap-3 sm:px-4 lg:px-6">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation"
          className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-ring md:hidden"
        >
          <Menu className="size-4.5" aria-hidden />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="hidden font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase lg:inline">
              {meta.section} /
            </span>
            <span className="truncate text-sm font-medium text-foreground">{meta.title}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="flex h-9 items-center gap-2 rounded-lg border border-border bg-card/70 px-2.5 text-xs text-muted-foreground transition-colors hover:border-border/80 hover:text-foreground focus-ring sm:w-56 lg:w-64"
          aria-label="Open global search"
        >
          <Search className="size-3.5 shrink-0" aria-hidden />
          <span className="hidden flex-1 text-left sm:inline">Search events, corridors…</span>
          <kbd className="hidden items-center gap-0.5 rounded border border-border px-1.5 py-0.5 font-mono text-[10px] lg:inline-flex">
            ⌘K
          </kbd>
        </button>

        <div className="hidden h-9 items-center gap-2 rounded-lg border border-border bg-card/70 px-2.5 text-xs text-foreground/90 xl:flex">
          <Building2 className="size-3.5 text-primary" aria-hidden />
          <span className="max-w-[170px] truncate">{region.name}</span>
        </div>

        <div
          className="hidden h-9 items-center gap-2 rounded-lg border border-border bg-card/70 px-2.5 text-xs lg:flex"
          title={health?.backend.note}
        >
          <span className="relative flex size-2">
            <span
              className={cn(
                'absolute inline-flex size-full rounded-full',
                !health
                  ? 'bg-muted-foreground'
                  : health.status === 'operational'
                    ? 'animate-pulse-dot bg-risk-low'
                    : 'bg-risk-medium',
              )}
            />
          </span>
          <span className="text-foreground/90">{statusLabel}</span>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Notifications"
            className="relative flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-ring"
          >
            <Bell className="size-4.5" aria-hidden />
            <span className="absolute top-2 right-2.5 size-1.5 rounded-full bg-primary" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[320px] p-0">
            <div className="flex items-center justify-between px-3 py-2.5">
              <p className="text-sm font-medium">Notifications</p>
              <span className="rounded-md bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] text-primary">
                4 recent
              </span>
            </div>
            <DropdownMenuSeparator />
            <div className="max-h-[320px] overflow-y-auto p-1">
              {NOTIFICATIONS.map((item) => (
                <DropdownMenuItem
                  key={item.id}
                  onClick={() => router.push(item.href)}
                  className="flex items-start gap-2.5 px-2 py-2.5"
                >
                  <span
                    className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', LEVEL_DOT[item.level])}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium text-foreground">{item.title}</span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
                      {item.detail}
                    </span>
                    <span className="mt-1 block font-mono text-[10px] text-muted-foreground/80">
                      {formatRelative(Date.now() - item.minutesAgo * 60_000)}
                    </span>
                  </span>
                </DropdownMenuItem>
              ))}
            </div>
            <DropdownMenuSeparator />
            <div className="px-3 py-2 text-[10px] text-muted-foreground">
              Sample workspace notifications — demonstration mode
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Account menu"
            className="flex h-9 items-center gap-2 rounded-lg pr-1 pl-1 transition-colors hover:bg-muted focus-ring sm:pr-2"
          >
            <span className="flex size-7 items-center justify-center rounded-full border border-primary/30 bg-primary/10 font-mono text-[10px] font-semibold text-primary">
              AR
            </span>
            <span className="hidden text-left leading-tight sm:block">
              <span className="block text-xs font-medium text-foreground">A. Ramanathan</span>
              <span className="block text-[10px] text-muted-foreground">Road Safety Analyst</span>
            </span>
            <ChevronDown className="hidden size-3.5 text-muted-foreground sm:block" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel>
              <span className="block text-xs font-medium text-foreground">A. Ramanathan</span>
              <span className="block text-[11px] font-normal text-muted-foreground">
                Road Safety Analyst · {region.shortName}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => router.push('/settings')}>
              <User aria-hidden />
              Profile & preferences
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => router.push('/settings')}>
              <Settings aria-hidden />
              Workspace settings
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                setLastOpened(Date.now())
                toast.info('Demonstration dataset active', {
                  description: 'All metrics are sample data until a backend is connected.',
                })
              }}
            >
              <Database aria-hidden />
              Data mode: demonstration
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => toast.success('Signed-in session is local to this preview')}
            >
              <ShieldCheck aria-hidden />
              Security & sessions
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {lastOpened && (
          <span className="sr-only" aria-live="polite">
            Data mode information shown
          </span>
        )}
      </header>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </>
  )
}
