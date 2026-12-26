'use client'

import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { SWRConfig } from 'swr'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Toaster } from '@/components/ui/sonner'
import { apiFetcher } from '@/lib/api'
import { RANGE_OPTIONS, REGIONS, getRegion } from '@/lib/data/catalog'
import type { RangeKey, Region } from '@/lib/types'

interface FilterState {
  regionId: string
  region: Region
  setRegionId: (id: string) => void
  rangeKey: RangeKey
  rangeLabel: string
  rangeDays: number
  setRangeKey: (key: RangeKey) => void
  filters: { region: string; range: RangeKey }
  resetFilters: () => void
}

const FiltersContext = createContext<FilterState | null>(null)

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [regionId, setRegionId] = useState('chennai-metro')
  const [rangeKey, setRangeKey] = useState<RangeKey>('30d')

  const region = useMemo(() => getRegion(regionId), [regionId])
  const rangeOption = RANGE_OPTIONS.find((option) => option.key === rangeKey) ?? RANGE_OPTIONS[1]

  const resetFilters = useCallback(() => {
    setRegionId(REGIONS[0].id)
    setRangeKey('30d')
  }, [])

  const value = useMemo<FilterState>(
    () => ({
      regionId,
      region,
      setRegionId,
      rangeKey,
      rangeLabel: rangeOption.label,
      rangeDays: rangeOption.days,
      setRangeKey,
      filters: { region: regionId, range: rangeKey },
      resetFilters,
    }),
    [regionId, region, rangeKey, rangeOption.label, rangeOption.days, resetFilters],
  )

  return (
    <SWRConfig
      value={{
        fetcher: apiFetcher,
        revalidateOnFocus: false,
        shouldRetryOnError: false,
        keepPreviousData: true,
      }}
    >
      <TooltipProvider>
        <FiltersContext.Provider value={value}>{children}</FiltersContext.Provider>
        <Toaster position="bottom-right" closeButton />
      </TooltipProvider>
    </SWRConfig>
  )
}

export function useFilters() {
  const context = useContext(FiltersContext)
  if (!context) throw new Error('useFilters must be used inside AppProviders')
  return context
}
