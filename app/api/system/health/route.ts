import { NextResponse } from 'next/server'
import { buildSystemHealth } from '@/lib/data/queries'

export const dynamic = 'force-dynamic'

// GET /api/system/health
export async function GET() {
  return NextResponse.json(buildSystemHealth(), { headers: { 'Cache-Control': 'no-store' } })
}
