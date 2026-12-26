'use client'

import { CalendarDays, MapPin } from 'lucide-react'
import { useFilters } from '@/components/app-providers'
import { SelectField } from '@/components/controls'
import { RANGE_OPTIONS, REGIONS } from '@/lib/data/catalog'
import type { RangeKey } from '@/lib/types'
import { cn } from '@/lib/utils'

export function FilterControls({
  className,
  showRegion = true,
  showRange = true,
  align = 'start',
}: {
  className?: string
  showRegion?: boolean
  showRange?: boolean
  align?: 'start' | 'end'
}) {
  const { regionId, setRegionId, rangeKey, setRangeKey } = useFilters()

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-2',
        align === 'end' && 'justify-end',
        className,
      )}
    >
      {showRegion && (
        <SelectField
          ariaLabel="Monitoring region"
          icon={MapPin}
          value={regionId}
          onChange={setRegionId}
          options={REGIONS.map((region) => ({ value: region.id, label: region.shortName }))}
          className="min-w-[164px]"
        />
      )}
      {showRange && (
        <SelectField
          ariaLabel="Date range"
          icon={CalendarDays}
          value={rangeKey}
          onChange={(value) => setRangeKey(value as RangeKey)}
          options={RANGE_OPTIONS.map((option) => ({ value: option.key, label: option.label }))}
          className="min-w-[148px]"
        />
      )}
    </div>
  )
}
