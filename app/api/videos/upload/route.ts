import { NextResponse } from 'next/server'
import { createVideoJob, getVideoJobStatus } from '@/lib/data/videos'

export const dynamic = 'force-dynamic'

// POST /api/videos/upload — registers footage metadata and queues an analysis job.
// The binary file is kept in the browser for preview; a production FastAPI backend
// would receive the multipart body at the same endpoint.
export async function POST(request: Request) {
  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ error: 'Expected a JSON request body' }, { status: 400 })
  }
  if (!payload || typeof payload !== 'object') {
    return NextResponse.json({ error: 'Invalid upload payload' }, { status: 400 })
  }
  const job = createVideoJob(payload as Record<string, unknown>)
  return NextResponse.json(
    { ...job, status: getVideoJobStatus(job.videoId) },
    { status: 201 },
  )
}
