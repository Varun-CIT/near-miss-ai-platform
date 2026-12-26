'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { BrandWordmark, LogoMark } from '@/components/brand'
import { NAV_GROUPS, SETTINGS_NAV, type NavItem } from '@/lib/nav'
import { cn } from '@/lib/utils'

function isActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/'
  return pathname === href || pathname.startsWith(`${href}/`)
}

function NavRow({
  item,
  active,
  collapsed,
  onNavigate,
}: {
  item: NavItem
  active: boolean
  collapsed: boolean
  onNavigate?: () => void
}) {
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? item.label : undefined}
      className={cn(
        'group relative flex h-9 items-center gap-3 rounded-md px-3 text-sm transition-colors focus-ring',
        collapsed && 'justify-center px-0',
        active
          ? 'bg-sidebar-accent text-foreground'
          : 'text-sidebar-foreground/65 hover:bg-white/[0.03] hover:text-foreground',
      )}
    >
      {active && (
        <span
          className="absolute top-1/2 left-0 h-5 w-[2px] -translate-y-1/2 rounded-r bg-primary"
          aria-hidden
        />
      )}
      <Icon
        className={cn('size-4 shrink-0', active ? 'text-primary' : 'text-muted-foreground')}
        aria-hidden
      />
      {!collapsed && (
        <>
          <span className="truncate">{item.label}</span>
          {item.badge === 'live' && (
            <span className="ml-auto flex items-center gap-1.5 font-mono text-[9px] tracking-[0.14em] text-risk-low uppercase">
              <span className="size-1.5 animate-pulse-dot rounded-full bg-risk-low" aria-hidden />
              Live
            </span>
          )}
        </>
      )}
    </Link>
  )
}

export function SidebarContent({
  collapsed = false,
  onNavigate,
  onToggle,
}: {
  collapsed?: boolean
  onNavigate?: () => void
  onToggle?: () => void
}) {
  const pathname = usePathname()

  return (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          'flex h-14 shrink-0 items-center border-b border-sidebar-border px-4',
          collapsed && 'justify-center px-0',
        )}
      >
        {collapsed ? <LogoMark /> : <BrandWordmark />}
        {onToggle && !collapsed && (
          <button
            type="button"
            onClick={onToggle}
            aria-label="Collapse sidebar"
            className="ml-auto flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-white/[0.04] hover:text-foreground focus-ring"
          >
            <PanelLeftClose className="size-4" aria-hidden />
          </button>
        )}
      </div>

      <nav aria-label="Primary" className="flex-1 overflow-y-auto px-2.5 py-4">
        {NAV_GROUPS.map((group, groupIndex) => (
          <div key={group.label} className={cn(groupIndex > 0 && 'mt-6')}>
            {collapsed ? (
              <div className="mx-auto mb-2 h-px w-6 bg-sidebar-border" aria-hidden />
            ) : (
              <p className="mb-2 px-3 font-mono text-[9px] tracking-[0.16em] text-muted-foreground/70 uppercase">
                {group.label}
              </p>
            )}
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => (
                <li key={item.href}>
                  <NavRow
                    item={item}
                    active={isActive(pathname, item.href)}
                    collapsed={collapsed}
                    onNavigate={onNavigate}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="mt-auto shrink-0 border-t border-sidebar-border p-2.5">
        <NavRow
          item={SETTINGS_NAV}
          active={isActive(pathname, SETTINGS_NAV.href)}
          collapsed={collapsed}
          onNavigate={onNavigate}
        />
        {!collapsed && (
          <div className="mt-3 rounded-lg border border-sidebar-border bg-white/[0.02] p-3">
            <div className="flex items-center gap-2">
              <span className="relative flex size-1.5">
                <span className="absolute inline-flex size-full animate-pulse-dot rounded-full bg-primary" />
              </span>
              <span className="font-mono text-[9px] tracking-[0.16em] text-primary uppercase">
                Demonstration dataset
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
              Metrics are generated sample data for product evaluation.
            </p>
          </div>
        )}
        {onToggle && collapsed && (
          <button
            type="button"
            onClick={onToggle}
            aria-label="Expand sidebar"
            className="mt-2 flex h-9 w-full items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-white/[0.04] hover:text-foreground focus-ring"
          >
            <PanelLeftOpen className="size-4" aria-hidden />
          </button>
        )}
      </div>
    </div>
  )
}

export function Sidebar({
  collapsed,
  onToggle,
}: {
  collapsed: boolean
  onToggle: () => void
}) {
  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 md:flex',
        collapsed ? 'w-[68px]' : 'w-[248px]',
      )}
    >
      <SidebarContent collapsed={collapsed} onToggle={onToggle} />
    </aside>
  )
}
