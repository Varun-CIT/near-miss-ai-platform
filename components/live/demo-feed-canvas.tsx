'use client'

import { useEffect, useRef } from 'react'
import {
  PIXELS_PER_METRE,
  SCENE_DURATION,
  SCENE_HEIGHT,
  SCENE_WIDTH,
  sampleScene,
  type EntityState,
  type SceneSnapshot,
} from '@/lib/live/simulator'
import type { RiskLevel, RoadUserType } from '@/lib/types'

export interface FeedOptions {
  boxes: boolean
  trajectories: boolean
  riskOverlay: boolean
}

const BODY_COLORS: Record<RoadUserType, string> = {
  car: '#2f9fd6',
  two_wheeler: '#e3a23c',
  heavy_vehicle: '#8ea2b8',
  pedestrian: '#3ddc97',
}

const RISK_COLORS: Record<RiskLevel, string> = {
  low: '#10B981',
  medium: '#F59E0B',
  high: '#EF4444',
}

const ROAD_TOP = 300
const ROAD_BOTTOM = 420
const ROAD_LEFT = 580
const ROAD_RIGHT = 700

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + width, y, x + width, y + height, r)
  ctx.arcTo(x + width, y + height, x, y + height, r)
  ctx.arcTo(x, y + height, x, y, r)
  ctx.arcTo(x, y, x + width, y, r)
  ctx.closePath()
}

function dashedLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dash: number[],
  color: string,
  width = 1,
) {
  ctx.save()
  ctx.setLineDash(dash)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
  ctx.restore()
}

function drawStaticScene(ctx: CanvasRenderingContext2D) {
  // Asphalt base
  ctx.fillStyle = '#070b12'
  ctx.fillRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT)

  // Corner blocks (footpath / built environment)
  const corners: [number, number, number, number][] = [
    [0, 0, ROAD_LEFT - 34, ROAD_TOP - 34],
    [ROAD_RIGHT + 34, 0, SCENE_WIDTH - ROAD_RIGHT - 34, ROAD_TOP - 34],
    [0, ROAD_BOTTOM + 34, ROAD_LEFT - 34, SCENE_HEIGHT - ROAD_BOTTOM - 34],
    [ROAD_RIGHT + 34, ROAD_BOTTOM + 34, SCENE_WIDTH - ROAD_RIGHT - 34, SCENE_HEIGHT - ROAD_BOTTOM - 34],
  ]
  for (const [x, y, w, h] of corners) {
    roundedRect(ctx, x, y, w, h, 14)
    ctx.fillStyle = '#0b1320'
    ctx.fill()
    ctx.strokeStyle = 'rgba(148,163,184,0.16)'
    ctx.lineWidth = 1
    ctx.stroke()

    // Footpath paving hatch
    ctx.save()
    roundedRect(ctx, x, y, w, h, 14)
    ctx.clip()
    ctx.strokeStyle = 'rgba(148,163,184,0.06)'
    ctx.lineWidth = 1
    for (let gx = x; gx < x + w + h; gx += 26) {
      ctx.beginPath()
      ctx.moveTo(gx, y)
      ctx.lineTo(gx - h, y + h)
      ctx.stroke()
    }
    ctx.restore()
  }

  // Road surface
  ctx.fillStyle = '#0c1420'
  ctx.fillRect(0, ROAD_TOP, SCENE_WIDTH, ROAD_BOTTOM - ROAD_TOP)
  ctx.fillRect(ROAD_LEFT, 0, ROAD_RIGHT - ROAD_LEFT, SCENE_HEIGHT)

  // Road edge lines
  ctx.strokeStyle = 'rgba(148,163,184,0.28)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(0, ROAD_TOP)
  ctx.lineTo(ROAD_LEFT, ROAD_TOP)
  ctx.moveTo(ROAD_RIGHT, ROAD_TOP)
  ctx.lineTo(SCENE_WIDTH, ROAD_TOP)
  ctx.moveTo(0, ROAD_BOTTOM)
  ctx.lineTo(ROAD_LEFT, ROAD_BOTTOM)
  ctx.moveTo(ROAD_RIGHT, ROAD_BOTTOM)
  ctx.lineTo(SCENE_WIDTH, ROAD_BOTTOM)
  ctx.moveTo(ROAD_LEFT, 0)
  ctx.lineTo(ROAD_LEFT, ROAD_TOP)
  ctx.moveTo(ROAD_LEFT, ROAD_BOTTOM)
  ctx.lineTo(ROAD_LEFT, SCENE_HEIGHT)
  ctx.moveTo(ROAD_RIGHT, 0)
  ctx.lineTo(ROAD_RIGHT, ROAD_TOP)
  ctx.moveTo(ROAD_RIGHT, ROAD_BOTTOM)
  ctx.lineTo(ROAD_RIGHT, SCENE_HEIGHT)
  ctx.stroke()

  // Lane separators - horizontal road
  for (const y of [330, 390]) {
    dashedLine(ctx, 0, y, ROAD_LEFT - 36, y, [16, 14], 'rgba(148,163,184,0.22)', 1.5)
    dashedLine(ctx, ROAD_RIGHT + 36, y, SCENE_WIDTH, y, [16, 14], 'rgba(148,163,184,0.22)', 1.5)
  }
  dashedLine(ctx, 0, 360, ROAD_LEFT - 36, 360, [22, 16], 'rgba(234,179,8,0.35)', 2)
  dashedLine(ctx, ROAD_RIGHT + 36, 360, SCENE_WIDTH, 360, [22, 16], 'rgba(234,179,8,0.35)', 2)

  // Lane separators - vertical road
  for (const x of [610, 670]) {
    dashedLine(ctx, x, 0, x, ROAD_TOP - 36, [16, 14], 'rgba(148,163,184,0.22)', 1.5)
    dashedLine(ctx, x, ROAD_BOTTOM + 36, x, SCENE_HEIGHT, [16, 14], 'rgba(148,163,184,0.22)', 1.5)
  }
  dashedLine(ctx, 640, 0, 640, ROAD_TOP - 36, [22, 16], 'rgba(234,179,8,0.35)', 2)
  dashedLine(ctx, 640, ROAD_BOTTOM + 36, 640, SCENE_HEIGHT, [22, 16], 'rgba(234,179,8,0.35)', 2)

  // Junction box tint
  ctx.fillStyle = 'rgba(34,211,238,0.025)'
  ctx.fillRect(ROAD_LEFT, ROAD_TOP, ROAD_RIGHT - ROAD_LEFT, ROAD_BOTTOM - ROAD_TOP)

  // Crosswalk zebra bands
  const drawZebra = (x: number, y: number, w: number, h: number, horizontal: boolean) => {
    ctx.save()
    ctx.fillStyle = 'rgba(226,232,240,0.5)'
    if (horizontal) {
      // Stripes run parallel to the road direction (travelling along x crosses a band that spans y)
      for (let sy = y; sy < y + h; sy += 12) {
        ctx.fillRect(x + 6, sy, w - 12, 6)
      }
    } else {
      for (let sx = x; sx < x + w; sx += 12) {
        ctx.fillRect(sx, y + 6, 6, h - 12)
      }
    }
    ctx.restore()
  }
  // South & north crossings span the vertical road (stripes along x)
  drawZebra(ROAD_LEFT + 2, ROAD_BOTTOM + 8, ROAD_RIGHT - ROAD_LEFT - 4, 26, true)
  drawZebra(ROAD_LEFT + 2, ROAD_TOP - 34, ROAD_RIGHT - ROAD_LEFT - 4, 26, true)
  // East & west crossings span the horizontal road (stripes along y)
  drawZebra(ROAD_RIGHT + 8, ROAD_TOP + 2, 26, ROAD_BOTTOM - ROAD_TOP - 4, false)
  drawZebra(ROAD_LEFT - 34, ROAD_TOP + 2, 26, ROAD_BOTTOM - ROAD_TOP - 4, false)

  // Stop lines
  ctx.fillStyle = 'rgba(226,232,240,0.45)'
  ctx.fillRect(ROAD_LEFT - 44, 360, 4, 58) // eastbound stop line (south half, before west crossing)
  ctx.fillRect(ROAD_RIGHT + 40, ROAD_TOP, 4, 58) // westbound stop line (north half)
  ctx.fillRect(ROAD_LEFT, ROAD_TOP - 44, 58, 4) // southbound stop line (west half)
  ctx.fillRect(640, ROAD_BOTTOM + 40, 58, 4) // northbound stop line (east half)

  // Direction arrows
  ctx.strokeStyle = 'rgba(148,163,184,0.28)'
  ctx.fillStyle = 'rgba(148,163,184,0.28)'
  ctx.lineWidth = 2
  const arrow = (x: number, y: number, angle: number) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.beginPath()
    ctx.moveTo(-14, 0)
    ctx.lineTo(10, 0)
    ctx.moveTo(4, -5)
    ctx.lineTo(12, 0)
    ctx.lineTo(4, 5)
    ctx.stroke()
    ctx.restore()
  }
  arrow(170, 390, 0)
  arrow(1110, 330, Math.PI)
  arrow(610, 150, Math.PI / 2)
  arrow(670, 570, -Math.PI / 2)
}

function drawTrajectory(
  ctx: CanvasRenderingContext2D,
  entity: EntityState,
  horizon: number,
  color: string,
  alpha: number,
) {
  const speed = Math.hypot(entity.vx, entity.vy)
  if (speed < 1) return
  const ux = (entity.vx / speed) * (entity.length * 0.45 + 3)
  const uy = (entity.vy / speed) * (entity.length * 0.45 + 3)
  const x1 = entity.x + ux
  const y1 = entity.y + uy
  const x2 = x1 + entity.vx * horizon
  const y2 = y1 + entity.vy * horizon
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.setLineDash([6, 5])
  ctx.strokeStyle = color
  ctx.lineWidth = entity.kind === 'pedestrian' ? 1.2 : 1.8
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x2, y2, 2.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  accent?: string,
) {
  ctx.save()
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace'
  const width = ctx.measureText(text).width
  const boxW = width + 14
  const boxH = 18
  const boxX = x - boxW / 2
  const boxY = y - boxH
  roundedRect(ctx, boxX, boxY, boxW, boxH, 4)
  ctx.fillStyle = 'rgba(6,10,17,0.88)'
  ctx.fill()
  ctx.strokeStyle = accent ?? color
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = color
  ctx.fillText(text, boxX + 8, boxY + 12.5)
  ctx.restore()
}

function drawEntity(
  ctx: CanvasRenderingContext2D,
  entity: EntityState,
  options: FeedOptions,
  isPrimaryPair: boolean,
) {
  const bodyColor = BODY_COLORS[entity.kind]
  const risky = entity.riskLevel !== 'low'
  const riskColor = RISK_COLORS[entity.riskLevel]
  const emphasized = isPrimaryPair && options.riskOverlay

  ctx.save()
  ctx.translate(entity.x, entity.y)
  ctx.rotate(entity.heading)

  if (entity.kind === 'pedestrian') {
    ctx.beginPath()
    ctx.arc(0, 0, 5, 0, Math.PI * 2)
    ctx.fillStyle = bodyColor
    ctx.fill()
    ctx.strokeStyle = 'rgba(4,11,16,0.9)'
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(4, 0)
    ctx.lineTo(10, 0)
    ctx.strokeStyle = bodyColor
    ctx.lineWidth = 2
    ctx.stroke()
  } else {
    const { length, width } = entity
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = 8
    ctx.shadowOffsetY = 2
    roundedRect(ctx, -length / 2, -width / 2, length, width, Math.min(5, width / 2))
    ctx.fillStyle = bodyColor
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0

    // Cabin / roof detail
    roundedRect(ctx, -length * 0.18, -width * 0.32, length * 0.38, width * 0.64, 2)
    ctx.fillStyle = 'rgba(6,12,20,0.45)'
    ctx.fill()

    // Lights
    ctx.fillStyle = 'rgba(255,244,214,0.9)'
    ctx.fillRect(length / 2 - 2.5, -width / 2 + 2, 2, 3)
    ctx.fillRect(length / 2 - 2.5, width / 2 - 5, 2, 3)
    ctx.fillStyle = 'rgba(248,113,113,0.85)'
    ctx.fillRect(-length / 2 + 0.5, -width / 2 + 2, 2, 3)
    ctx.fillRect(-length / 2 + 0.5, width / 2 - 5, 2, 3)
  }
  ctx.restore()

  if (!options.boxes && !emphasized) return

  // Bounding box
  const horizontal = Math.abs(entity.vx) >= Math.abs(entity.vy)
  const boxW = horizontal ? entity.length + 16 : entity.width + 16
  const boxH = horizontal ? entity.width + 16 : entity.length + 16
  const bx = entity.x - boxW / 2
  const by = entity.y - boxH / 2

  ctx.save()
  if (emphasized) ctx.setLineDash([])
  else ctx.setLineDash([5, 4])
  if (emphasized) {
    ctx.shadowColor = riskColor
    ctx.shadowBlur = 14
  }
  roundedRect(ctx, bx, by, boxW, boxH, 3)
  ctx.strokeStyle = risky && options.riskOverlay ? riskColor : emphasized ? riskColor : bodyColor
  ctx.lineWidth = emphasized ? 2.2 : 1.2
  ctx.globalAlpha = emphasized ? 1 : risky ? 0.9 : 0.5
  ctx.stroke()
  ctx.restore()

  if (options.boxes || emphasized) {
    const speedKmh = Math.round((Math.hypot(entity.vx, entity.vy) / PIXELS_PER_METRE) * 3.6)
    const text =
      entity.kind === 'pedestrian' ? entity.trackId : `${entity.trackId} ${speedKmh}km/h`
    drawLabel(
      ctx,
      text,
      entity.x,
      by - 4,
      emphasized ? riskColor : bodyColor,
      risky && options.riskOverlay ? riskColor : bodyColor,
    )
  }
}

function drawSnapshot(canvas: HTMLCanvasElement, snapshot: SceneSnapshot, options: FeedOptions) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const scale = canvas.width / SCENE_WIDTH
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT)

  drawStaticScene(ctx)

  const primary = options.riskOverlay ? snapshot.primary : null
  const primaryIds = new Set<string>()
  if (primary) {
    primaryIds.add(primary.vehicle.trackId)
    primaryIds.add(primary.pedestrian.trackId)
  }

  // Predicted conflict zone around the risky pair
  if (primary) {
    const riskColor = RISK_COLORS[primary.level]
    const impactV = {
      x: primary.vehicle.x + primary.vehicle.vx * primary.ttc,
      y: primary.vehicle.y + primary.vehicle.vy * primary.ttc,
    }
    const impactP = {
      x: primary.pedestrian.x + primary.pedestrian.vx * primary.ttc,
      y: primary.pedestrian.y + primary.pedestrian.vy * primary.ttc,
    }
    const ix = (impactV.x + impactP.x) / 2
    const iy = (impactV.y + impactP.y) / 2

    const glow = ctx.createRadialGradient(ix, iy, 0, ix, iy, 54)
    glow.addColorStop(0, `${riskColor}55`)
    glow.addColorStop(1, `${riskColor}00`)
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(ix, iy, 54, 0, Math.PI * 2)
    ctx.fill()

    // Predicted paths to the conflict point
    dashedLine(
      ctx,
      primary.vehicle.x,
      primary.vehicle.y,
      impactV.x,
      impactV.y,
      [7, 5],
      riskColor,
      2,
    )
    dashedLine(
      ctx,
      primary.pedestrian.x,
      primary.pedestrian.y,
      impactP.x,
      impactP.y,
      [7, 5],
      riskColor,
      1.6,
    )

    // Tether between the two current positions
    dashedLine(
      ctx,
      primary.vehicle.x,
      primary.vehicle.y,
      primary.pedestrian.x,
      primary.pedestrian.y,
      [3, 4],
      `${riskColor}AA`,
      1,
    )

    // Conflict crosshair
    ctx.save()
    ctx.strokeStyle = riskColor
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.arc(ix, iy, 12, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(ix - 18, iy)
    ctx.lineTo(ix - 6, iy)
    ctx.moveTo(ix + 6, iy)
    ctx.lineTo(ix + 18, iy)
    ctx.moveTo(ix, iy - 18)
    ctx.lineTo(ix, iy - 6)
    ctx.moveTo(ix, iy + 6)
    ctx.lineTo(ix, iy + 18)
    ctx.stroke()
    ctx.restore()

    drawLabel(
      ctx,
      `TTC ${primary.ttc.toFixed(2)}s · ${primary.score}/100`,
      ix,
      iy - 22,
      riskColor,
      riskColor,
    )
  }

  // Entity trajectories
  for (const entity of snapshot.entities) {
    if (!entity.visible) continue
    const risky = entity.riskLevel !== 'low' && options.riskOverlay
    if (!options.trajectories && !risky) continue
    if (entity.kind !== 'pedestrian' && Math.hypot(entity.vx, entity.vy) < 1) continue
    drawTrajectory(
      ctx,
      entity,
      risky ? Math.max(0.6, Math.min(2, primary ? primary.ttc + 0.5 : 1.6)) : 1.4,
      risky ? RISK_COLORS[entity.riskLevel] : BODY_COLORS[entity.kind],
      risky ? 0.9 : 0.4,
    )
  }

  // Entities: draw pedestrians last so they stay visible in the junction.
  const ordered = [...snapshot.entities].sort((a, b) => {
    const rank = (kind: RoadUserType) => (kind === 'pedestrian' ? 2 : kind === 'heavy_vehicle' ? 1 : 0)
    return rank(a.kind) - rank(b.kind)
  })
  for (const entity of ordered) {
    if (!entity.visible) continue
    drawEntity(ctx, entity, options, primaryIds.has(entity.trackId))
  }

  // Vignette
  const vignette = ctx.createRadialGradient(
    SCENE_WIDTH / 2,
    SCENE_HEIGHT / 2,
    SCENE_HEIGHT * 0.35,
    SCENE_WIDTH / 2,
    SCENE_HEIGHT / 2,
    SCENE_WIDTH * 0.72,
  )
  vignette.addColorStop(0, 'rgba(0,0,0,0)')
  vignette.addColorStop(1, 'rgba(0,0,0,0.42)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT)
}

export function DemoFeedCanvas({
  timeRef,
  options,
}: {
  timeRef: React.RefObject<number>
  options: FeedOptions
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const optionsRef = useRef(options)
  optionsRef.current = options

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const width = Math.max(320, Math.round(rect.width * dpr))
      const height = Math.round((width * SCENE_HEIGHT) / SCENE_WIDTH)
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    let frame = 0
    let lastDraw = 0
    const render = (now: number) => {
      if (now - lastDraw >= 28) {
        lastDraw = now
        const time = ((timeRef.current ?? 0) % SCENE_DURATION + SCENE_DURATION) % SCENE_DURATION
        drawSnapshot(canvas, sampleScene(time), optionsRef.current)
      }
      frame = requestAnimationFrame(render)
    }
    frame = requestAnimationFrame(render)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [timeRef])

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full"
      aria-label="Simulated top-down junction camera feed with detection overlays"
      role="img"
    />
  )
}
