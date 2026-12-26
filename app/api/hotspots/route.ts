import { NextResponse, type NextRequest } from 'next/server'
import { buildHotspots } from '@/lib/data/queries'

export const dynamic = 'force-dynamic'

// GET /api/hotspots?region=chennai-metro&range=30d
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  try {
    return NextResponse.json(buildHotspots(searchParams.get('region'), searchParams.get('range')))
  } catch (error) {
    console.error('[v0] hotspots query failed', error)
    return NextResponse.json({ error: 'Unable to build hotspot map' }, { status: 500 })
  }
}
