import { NextResponse, type NextRequest } from 'next/server'
import { getVideoJobStatus, getVideoResults } from '@/lib/data/videos'

export const dynamic = 'force-dynamic'

// GET /api/videos/{video_id}/results?filename=&duration=
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ videoId: string }> },
) {
  const { videoId } = await params
  const status = getVideoJobStatus(videoId)
  if (!status) {
    return NextResponse.json({ error: 'Video job not found or expired' }, { status: 404 })
  }
  if (status.stage !== 'complete') {
    return NextResponse.json(
      { error: 'Analysis is still running', stage: status.stage, progress: status.progress },
      { status: 409 },
    )
  }
  const { searchParams } = request.nextUrl
  const duration = Number(searchParams.get('duration'))
  const results = getVideoResults(videoId, {
    filename: searchParams.get('filename'),
    durationSec: Number.isFinite(duration) && duration > 0 ? duration : null,
  })
  if (!results) {
    return NextResponse.json({ error: 'Results unavailable' }, { status: 404 })
  }
  return NextResponse.json(results)
}
