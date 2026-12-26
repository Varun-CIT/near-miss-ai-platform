import { NextResponse, type NextRequest } from 'next/server'
import { buildRiskAnalytics } from '@/lib/data/queries'

export const dynamic = 'force-dynamic'

// GET /api/analytics/risk?region=chennai-metro&range=30d
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  try {
    return NextResponse.json(
      buildRiskAnalytics(searchParams.get('region'), searchParams.get('range')),
    )
  } catch (error) {
    console.error('[v0] analytics query failed', error)
    return NextResponse.json({ error: 'Unable to build risk analytics' }, { status: 500 })
  }
}
