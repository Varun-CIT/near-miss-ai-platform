import type {
  AnalysisConfig,
  DashboardOverview,
  EventsResponse,
  HotspotsResponse,
  NearMissEventDetail,
  RiskAnalyticsResponse,
  SystemHealth,
  VideoAnalysisResult,
  VideoJobStatus,
} from '@/lib/types'

/**
 * Base URL for the inference backend.
 * Leave NEXT_PUBLIC_API_BASE_URL unset to use the bundled Next.js API routes that
 * serve the demonstration dataset. Point it at the FastAPI service to switch over
 * without touching component code.
 */
export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/+$/, '')

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function buildUrl(path: string, params?: Record<string, string | number | undefined | null>) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const query = search.toString()
  return `${API_BASE_URL}${path}${query ? `?${query}` : ''}`
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, {
      ...init,
      headers: { Accept: 'application/json', ...(init?.headers ?? {}) },
    })
  } catch {
    throw new ApiError('Analysis service is unreachable. Check the API connection and retry.', 0)
  }
  if (!response.ok) {
    let message = `Request failed with status ${response.status}`
    try {
      const body = (await response.json()) as { error?: string; detail?: string }
      message = body.error ?? body.detail ?? message
    } catch {
      // Non-JSON error body — keep the status message.
    }
    throw new ApiError(message, response.status)
  }
  return (await response.json()) as T
}

export interface FilterArgs {
  region: string
  range: string
}

const withFilters = ({ region, range }: FilterArgs) => ({ region, range })

/** SWR fetcher: accepts the API path as the key. */
export const apiFetcher = <T,>(key: string): Promise<T> => request<T>(buildUrl(key))

export const api = {
  overview: (filters: FilterArgs, extra?: Record<string, string | number | undefined>) =>
    request<DashboardOverview>(buildUrl('/api/dashboard/overview', { ...withFilters(filters), ...extra })),

  events: (filters: FilterArgs) =>
    request<EventsResponse>(buildUrl('/api/events', withFilters(filters))),

  eventDetail: (eventId: string) =>
    request<NearMissEventDetail>(buildUrl(`/api/events/${encodeURIComponent(eventId)}`)),

  riskAnalytics: (filters: FilterArgs) =>
    request<RiskAnalyticsResponse>(buildUrl('/api/analytics/risk', withFilters(filters))),

  hotspots: (filters: FilterArgs) =>
    request<HotspotsResponse>(buildUrl('/api/hotspots', withFilters(filters))),

  systemHealth: () => request<SystemHealth>(buildUrl('/api/system/health')),

  uploadVideo: (payload: {
    filename: string
    sizeBytes: number
    durationSec: number
    config: AnalysisConfig
  }) =>
    request<{ videoId: string; status: VideoJobStatus }>(buildUrl('/api/videos/upload'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  videoStatus: (videoId: string) =>
    request<VideoJobStatus>(buildUrl(`/api/videos/${encodeURIComponent(videoId)}/status`)),

  videoResults: (
    videoId: string,
    options: { filename?: string; durationSec?: number } = {},
  ) =>
    request<VideoAnalysisResult>(
      buildUrl(`/api/videos/${encodeURIComponent(videoId)}/results`, options),
    ),
}

export const apiPaths = {
  overview: (filters: FilterArgs, extra?: Record<string, string | number | undefined>) => {
    const search = new URLSearchParams()
    for (const [key, value] of Object.entries({ ...withFilters(filters), ...extra })) {
      if (value !== undefined && value !== null) search.set(key, String(value))
    }
    return `/api/dashboard/overview?${search.toString()}`
  },
  events: (filters: FilterArgs) =>
    `/api/events?region=${encodeURIComponent(filters.region)}&range=${encodeURIComponent(filters.range)}`,
  analytics: (filters: FilterArgs) =>
    `/api/analytics/risk?region=${encodeURIComponent(filters.region)}&range=${encodeURIComponent(filters.range)}`,
  hotspots: (filters: FilterArgs) =>
    `/api/hotspots?region=${encodeURIComponent(filters.region)}&range=${encodeURIComponent(filters.range)}`,
  eventDetail: (eventId: string) => `/api/events/${encodeURIComponent(eventId)}`,
  systemHealth: '/api/system/health',
}
