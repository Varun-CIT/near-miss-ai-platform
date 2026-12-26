import { USER_HEX } from '@/lib/chart'
import { ROAD_USER_LABELS } from '@/lib/data/catalog'
import type { TrackedObject } from '@/lib/types'

function toPoint(point: { x: number; y: number }) {
  return { x: point.x * 100, y: point.y * 58 }
}

export function TrajectorySnapshot({
  objects,
  minDistanceM,
  riskLevel,
}: {
  objects: TrackedObject[]
  minDistanceM: number
  riskLevel: 'low' | 'medium' | 'high'
}) {
  const paths = objects.map((object, index) => {
    const points = object.trajectory.map(toPoint)
    const marker = points[Math.min(points.length - 2, 5 + (index % 2))]
    const path = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
    return { object, points, marker, path }
  })

  let conflict = { x: 50, y: 29 }
  if (paths.length >= 2) {
    let best = { distance: Infinity, x: 50, y: 29 }
    for (const a of paths[0].points) {
      for (const b of paths[1].points) {
        const distance = Math.hypot(a.x - b.x, a.y - b.y)
        if (distance < best.distance) {
          best = { distance, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
        }
      }
    }
    conflict = { x: best.x, y: best.y }
  }

  const riskColor = riskLevel === 'high' ? '#EF4444' : riskLevel === 'medium' ? '#F59E0B' : '#10B981'

  return (
    <div className="relative overflow-hidden rounded-lg border border-border bg-[#070b12]">
      <svg
        viewBox="0 0 100 58"
        className="block h-auto w-full"
        role="img"
        aria-label={`Trajectory reconstruction of ${objects.length} tracked road users approaching a conflict point, minimum separation ${minDistanceM.toFixed(1)} metres`}
      >
        <defs>
          <pattern id="snapshot-grid" width="5" height="5" patternUnits="userSpaceOnUse">
            <path d="M 5 0 L 0 0 0 5" fill="none" stroke="rgba(148,163,184,0.07)" strokeWidth="0.2" />
          </pattern>
          <radialGradient id="conflict-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={riskColor} stopOpacity="0.32" />
            <stop offset="100%" stopColor={riskColor} stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="100" height="58" fill="url(#snapshot-grid)" />

        {/* Junction arms */}
        <rect x="0" y="23" width="100" height="12" fill="#0d1622" opacity="0.85" />
        <rect x="43" y="0" width="14" height="58" fill="#0d1622" opacity="0.85" />
        <line x1="0" y1="29" x2="100" y2="29" stroke="rgba(148,163,184,0.22)" strokeWidth="0.35" strokeDasharray="2 2" />
        <line x1="50" y1="0" x2="50" y2="58" stroke="rgba(148,163,184,0.22)" strokeWidth="0.35" strokeDasharray="2 2" />

        {/* Crosswalk ticks */}
        {Array.from({ length: 6 }, (_, i) => (
          <line
            key={`cw-${i}`}
            x1={36 + i * 1.6}
            y1="23"
            x2={36 + i * 1.6}
            y2="35"
            stroke="rgba(226,232,240,0.16)"
            strokeWidth="0.5"
          />
        ))}

        {/* Conflict zone */}
        <circle cx={conflict.x} cy={conflict.y} r="11" fill="url(#conflict-glow)" />
        <circle
          cx={conflict.x}
          cy={conflict.y}
          r="5.5"
          fill="none"
          stroke={riskColor}
          strokeOpacity="0.6"
          strokeWidth="0.4"
          strokeDasharray="1.4 1.2"
        />
        <line x1={conflict.x - 1.6} y1={conflict.y} x2={conflict.x + 1.6} y2={conflict.y} stroke={riskColor} strokeWidth="0.4" />
        <line x1={conflict.x} y1={conflict.y - 1.6} x2={conflict.x} y2={conflict.y + 1.6} stroke={riskColor} strokeWidth="0.4" />

        {paths.map(({ object, points, marker, path }, index) => {
          const color = USER_HEX[object.type]
          const isPrimary = index < 2
          const labelSide = marker.x > 74 ? 'end' : 'start'
          const labelX = labelSide === 'end' ? marker.x - 2.4 : marker.x + 2.4
          const labelY = marker.y > 46 ? marker.y - 3.2 : marker.y - 2.6
          return (
            <g key={object.trackId} opacity={isPrimary ? 1 : 0.6}>
              <polyline
                points={path}
                fill="none"
                stroke={color}
                strokeWidth={isPrimary ? 0.75 : 0.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={index === 0 ? undefined : '1.6 1.1'}
                opacity="0.85"
              />
              {points.map((point, pointIndex) => (
                <circle
                  key={pointIndex}
                  cx={point.x}
                  cy={point.y}
                  r={pointIndex === 0 ? 0.55 : 0.35}
                  fill={color}
                  opacity={pointIndex === 0 ? 0.9 : 0.45}
                />
              ))}
              <rect
                x={marker.x - 1.6}
                y={marker.y - 1.1}
                width="3.2"
                height="2.2"
                rx="0.5"
                fill={color}
                fillOpacity="0.22"
                stroke={color}
                strokeWidth="0.4"
              />
              <circle cx={marker.x} cy={marker.y} r="0.55" fill={color} />
              <text
                x={labelX}
                y={labelY}
                textAnchor={labelSide}
                fill={color}
                fontSize="2.1"
                fontFamily="var(--font-mono)"
              >
                {object.trackId}
              </text>
            </g>
          )
        })}
      </svg>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-card/60 px-3 py-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {Array.from(new Set(objects.map((object) => object.type))).map((type) => (
            <span key={type} className="inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
              <span
                className="size-1.5 rounded-full"
                style={{ backgroundColor: USER_HEX[type] }}
                aria-hidden
              />
              {ROAD_USER_LABELS[type]}
            </span>
          ))}
        </div>
        <span className="font-mono text-[10px] text-muted-foreground">
          min separation {minDistanceM.toFixed(1)} m
        </span>
      </div>
    </div>
  )
}
