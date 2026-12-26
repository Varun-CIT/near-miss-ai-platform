import { NextResponse, type NextRequest } from 'next/server'
import { buildOverview } from '@/lib/data/queries'

export const dynamic = 'force-dynamic'

// GET /api/dashboard/overview?region=chennai-metro&range=30d
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  try {
    return NextResponse.json(buildOverview(searchParams.get('region'), searchParams.get('range')))
  } catch (error) {
    console.error('[v0] overview query failed', error)
    return NextResponse.json({ error: 'Unable to build dashboard overview' }, { status: 500 })
  }
}
