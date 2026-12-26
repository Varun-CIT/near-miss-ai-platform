'use client'

export interface TooltipEntry {
  name?: string | number
  value?: number | string
  color?: string
  dataKey?: string | number
  payload?: Record<string, unknown>
}

export function ChartTooltip({
  active,
  payload,
  label,
  valueSuffix = '',
  labelPrefix = '',
}: {
  active?: boolean
  payload?: TooltipEntry[]
  label?: string | number
  valueSuffix?: string
  labelPrefix?: string
}) {
  if (!active || !payload || payload.length === 0) return null
  return (
    <div className="min-w-[150px] rounded-lg border border-border bg-popover/95 px-3 py-2 text-xs shadow-xl backdrop-blur-sm">
      {label !== undefined && (
        <p className="mb-1.5 font-mono text-[10px] tracking-[0.08em] text-muted-foreground uppercase">
          {labelPrefix}
          {label}
        </p>
      )}
      <div className="flex flex-col gap-1">
        {payload.map((entry, index) => (
          <div key={`${entry.dataKey ?? index}`} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className="size-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: entry.color ?? '#22d3ee' }}
                aria-hidden
              />
              {entry.name}
            </span>
            <span className="font-mono tabular text-foreground">
              {typeof entry.value === 'number' ? entry.value.toLocaleString('en-US') : entry.value}
              {valueSuffix}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
