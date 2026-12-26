import { NextResponse } from 'next/server'
import { getEventDetail } from '@/lib/data/queries'

export const dynamic = 'force-dynamic'

// GET /api/events/{event_id}
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await params
  const detail = getEventDetail(eventId)
  if (!detail) {
    return NextResponse.json({ error: 'Event not found' }, { status: 404 })
  }
  return NextResponse.json(detail)
}
