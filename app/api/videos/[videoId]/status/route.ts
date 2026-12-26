import { NextResponse } from 'next/server'
import { getVideoJobStatus } from '@/lib/data/videos'

export const dynamic = 'force-dynamic'

// GET /api/videos/{video_id}/status
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ videoId: string }> },
) {
  const { videoId } = await params
  const status = getVideoJobStatus(videoId)
  if (!status) {
    return NextResponse.json({ error: 'Video job not found or expired' }, { status: 404 })
  }
  return NextResponse.json(status, { headers: { 'Cache-Control': 'no-store' } })
}
