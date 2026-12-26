import { NextResponse, type NextRequest } from 'next/server'
import { buildEvents } from '@/lib/data/queries'

export const dynamic = 'force-dynamic'

// GET /api/events?region=chennai-metro&range=30d
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  try {
    return NextResponse.json(buildEvents(searchParams.get('region'), searchParams.get('range')))
  } catch (error) {
    console.error('[v0] events query failed', error)
    return NextResponse.json({ error: 'Unable to load near-miss events' }, { status: 500 })
  }
}
