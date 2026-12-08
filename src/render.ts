import type { Level, Segment } from './engine.ts'

export const COLORS = {
  bg: '#060818',
  cell: 'rgba(120, 140, 255, 0.06)',
  cellEdge: 'rgba(120, 140, 255, 0.10)',
  beam: '#5ff4ff',
  beamCore: '#e9feff',
  source: '#ffd36b',
  crystal: '#ff5fd2',
  crystalLit: '#ffd1f4',
  dark: '#ff4d5e',
  mirror: '#c8d6ff',
  splitter: '#b78cff',
  wall: '#141a3a',
  hint: '#7dffb0',
}

export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  color: string
}

export interface ViewState {
  level: Level
  /** visual angle per tile index (radians); animates toward target */
  angles: number[]
  segments: Segment[]
  lit: Set<number>
  time: number
  solved: boolean
  solvedAt: number
  hintIndex: number | null
  particles: Particle[]
  /** per tile, time of last tap, for a small pop animation */
  tappedAt: number[]
}

/** Draws the board into ctx. `cs` is the cell size in CSS pixels, origin at the board's top-left. */
export function drawBoard(ctx: CanvasRenderingContext2D, v: ViewState, cs: number) {
  const { level, time } = v
  const { w, h, tiles } = level
  const bw = w * cs
  const bh = h * cs

  ctx.clearRect(-cs, -cs, bw + 2 * cs, bh + 2 * cs)

  // cells
  const pad = cs * 0.06
  const r = cs * 0.16
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = tiles[y * w + x]
      roundRect(ctx, x * cs + pad, y * cs + pad, cs - 2 * pad, cs - 2 * pad, r)
      if (t.kind === 'wall') {
        ctx.fillStyle = COLORS.wall
        ctx.fill()
        ctx.strokeStyle = 'rgba(140,160,255,0.18)'
        ctx.lineWidth = 1
        ctx.stroke()
        // inner bevel lines
        ctx.save()
        ctx.clip()
        ctx.strokeStyle = 'rgba(140,160,255,0.07)'
        ctx.lineWidth = cs * 0.05
        for (let k = -1; k < 3; k++) {
          ctx.beginPath()
          ctx.moveTo(x * cs + k * cs * 0.35, y * cs + cs)
          ctx.lineTo(x * cs + k * cs * 0.35 + cs, y * cs)
          ctx.stroke()
        }
        ctx.restore()
      } else {
        ctx.fillStyle = COLORS.cell
        ctx.fill()
        ctx.strokeStyle = COLORS.cellEdge
        ctx.lineWidth = 1
        ctx.stroke()
      }
    }
  }

  // hint glow under the hinted tile
  if (v.hintIndex !== null) {
    const hx = (v.hintIndex % w) * cs
    const hy = Math.floor(v.hintIndex / w) * cs
    const a = 0.35 + 0.25 * Math.sin(time * 6)
    roundRect(ctx, hx + pad, hy + pad, cs - 2 * pad, cs - 2 * pad, r)
    ctx.save()
    ctx.strokeStyle = COLORS.hint
    ctx.globalAlpha = a + 0.3
    ctx.lineWidth = cs * 0.05
    ctx.shadowColor = COLORS.hint
    ctx.shadowBlur = cs * 0.3
    ctx.stroke()
    ctx.restore()
  }

  drawBeam(ctx, v, cs)

  // pieces on top of the beam
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i]
    const cx = (i % w) * cs + cs / 2
    const cy = Math.floor(i / w) * cs + cs / 2
    const pop = Math.max(0, 1 - (time - (v.tappedAt[i] ?? -9)) * 6)
    const scale = 1 + pop * 0.12
    switch (t.kind) {
      case 'source':
        drawSource(ctx, cx, cy, cs, t.dir!, time)
        break
      case 'crystal':
        drawCrystal(ctx, cx, cy, cs, v.lit.has(i), time, i)
        break
      case 'dark':
        drawDark(ctx, cx, cy, cs, v.lit.has(i), time)
        break
      case 'mirror':
        drawMirror(ctx, cx, cy, cs * scale, v.angles[i], !!t.locked, false)
        break
      case 'splitter':
        drawMirror(ctx, cx, cy, cs * scale, v.angles[i], false, true)
        break
    }
  }

  // particles
  for (const p of v.particles) {
    ctx.save()
    ctx.globalAlpha = Math.max(0, p.life)
    ctx.fillStyle = p.color
    ctx.shadowColor = p.color
    ctx.shadowBlur = 8
    ctx.beginPath()
    ctx.arc(p.x * cs, p.y * cs, Math.max(0.5, cs * 0.035 * p.life), 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  // victory sweep
  if (v.solved) {
    const k = Math.min(1, (time - v.solvedAt) / 0.8)
    if (k < 1) {
      ctx.save()
      ctx.globalAlpha = 0.25 * (1 - k)
      ctx.fillStyle = COLORS.beamCore
      ctx.fillRect(0, 0, bw, bh)
      ctx.restore()
    }
  }
}

function drawBeam(ctx: CanvasRenderingContext2D, v: ViewState, cs: number) {
  if (!v.segments.length) return
  const path = new Path2D()
  for (const s of v.segments) {
    path.moveTo(s.x1 * cs, s.y1 * cs)
    path.lineTo(s.x2 * cs, s.y2 * cs)
  }
  const pulse = 0.85 + 0.15 * Math.sin(v.time * 3)
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  // wide soft glow
  ctx.strokeStyle = COLORS.beam
  ctx.globalAlpha = 0.18 * pulse
  ctx.lineWidth = cs * 0.32
  ctx.stroke(path)
  ctx.globalAlpha = 0.45 * pulse
  ctx.lineWidth = cs * 0.14
  ctx.shadowColor = COLORS.beam
  ctx.shadowBlur = cs * 0.35
  ctx.stroke(path)
  // bright core
  ctx.shadowBlur = 0
  ctx.globalAlpha = 1
  ctx.strokeStyle = COLORS.beamCore
  ctx.lineWidth = Math.max(1.5, cs * 0.045)
  ctx.stroke(path)
  // travelling sparkles
  ctx.setLineDash([cs * 0.04, cs * 0.46])
  ctx.lineDashOffset = -v.time * cs * 1.6
  ctx.lineWidth = Math.max(2, cs * 0.08)
  ctx.strokeStyle = '#ffffff'
  ctx.globalAlpha = 0.9
  ctx.stroke(path)
  ctx.restore()
}

function drawSource(ctx: CanvasRenderingContext2D, cx: number, cy: number, cs: number, dir: number, time: number) {
  const rad = cs * 0.26
  ctx.save()
  ctx.translate(cx, cy)
  ctx.shadowColor = COLORS.source
  ctx.shadowBlur = cs * (0.35 + 0.1 * Math.sin(time * 4))
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rad)
  g.addColorStop(0, '#fffbe8')
  g.addColorStop(0.5, COLORS.source)
  g.addColorStop(1, '#ff9d3a')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(0, 0, rad, 0, Math.PI * 2)
  ctx.fill()
  // direction nub
  ctx.rotate((dir * Math.PI) / 2)
  ctx.shadowBlur = 0
  ctx.fillStyle = '#fff6d6'
  ctx.beginPath()
  ctx.moveTo(rad + cs * 0.14, 0)
  ctx.lineTo(rad - cs * 0.02, -cs * 0.1)
  ctx.lineTo(rad - cs * 0.02, cs * 0.1)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function drawCrystal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cs: number,
  lit: boolean,
  time: number,
  seed: number,
) {
  const s = cs * 0.24 * (lit ? 1 + 0.06 * Math.sin(time * 5 + seed) : 1)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.beginPath()
  ctx.moveTo(0, -s * 1.15)
  ctx.lineTo(s * 0.8, 0)
  ctx.lineTo(0, s * 1.15)
  ctx.lineTo(-s * 0.8, 0)
  ctx.closePath()
  if (lit) {
    ctx.shadowColor = COLORS.crystal
    ctx.shadowBlur = cs * 0.5
    ctx.fillStyle = COLORS.crystalLit
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = COLORS.crystal
    ctx.stroke()
  } else {
    ctx.fillStyle = 'rgba(255, 95, 210, 0.12)'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = 'rgba(255, 95, 210, 0.75)'
    ctx.stroke()
  }
  // facet line
  ctx.shadowBlur = 0
  ctx.beginPath()
  ctx.moveTo(-s * 0.8, 0)
  ctx.lineTo(s * 0.8, 0)
  ctx.strokeStyle = lit ? 'rgba(255,255,255,0.8)' : 'rgba(255, 95, 210, 0.35)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.restore()
}

function drawDark(ctx: CanvasRenderingContext2D, cx: number, cy: number, cs: number, lit: boolean, time: number) {
  const rad = cs * 0.2
  ctx.save()
  ctx.translate(cx, cy)
  const flash = lit ? 0.6 + 0.4 * Math.sin(time * 14) : 1
  ctx.globalAlpha = flash
  ctx.beginPath()
  ctx.arc(0, 0, rad, 0, Math.PI * 2)
  ctx.fillStyle = lit ? 'rgba(255,77,94,0.45)' : '#0b0d22'
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = lit ? COLORS.dark : 'rgba(255,77,94,0.6)'
  if (lit) {
    ctx.shadowColor = COLORS.dark
    ctx.shadowBlur = cs * 0.4
  }
  ctx.stroke()
  const k = rad * 0.45
  ctx.beginPath()
  ctx.moveTo(-k, -k)
  ctx.lineTo(k, k)
  ctx.moveTo(k, -k)
  ctx.lineTo(-k, k)
  ctx.stroke()
  ctx.restore()
}

function drawMirror(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cs: number,
  angle: number,
  locked: boolean,
  splitter: boolean,
) {
  const len = cs * 0.36
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(angle)
  ctx.lineCap = 'round'
  const color = splitter ? COLORS.splitter : COLORS.mirror
  if (!locked) {
    // faint rotation ring tells the player "this turns"
    ctx.beginPath()
    ctx.arc(0, 0, len * 1.05, 0, Math.PI * 2)
    ctx.strokeStyle = splitter ? 'rgba(183,140,255,0.16)' : 'rgba(200,214,255,0.10)'
    ctx.lineWidth = 1
    ctx.stroke()
  }
  ctx.shadowColor = color
  ctx.shadowBlur = locked ? 0 : cs * 0.18
  ctx.strokeStyle = color
  ctx.globalAlpha = locked ? 0.55 : 1
  if (splitter) {
    // two thin parallel panes
    ctx.lineWidth = Math.max(2, cs * 0.045)
    for (const o of [-cs * 0.045, cs * 0.045]) {
      ctx.beginPath()
      ctx.moveTo(-len, o)
      ctx.lineTo(len, o)
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(183,140,255,0.25)'
    ctx.fillRect(-len, -cs * 0.045, len * 2, cs * 0.09)
  } else {
    ctx.lineWidth = Math.max(3, cs * 0.075)
    ctx.beginPath()
    ctx.moveTo(-len, 0)
    ctx.lineTo(len, 0)
    ctx.stroke()
  }
  ctx.restore()
  if (locked) {
    ctx.save()
    ctx.fillStyle = '#8a95c8'
    ctx.beginPath()
    ctx.arc(cx, cy, cs * 0.06, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** Visual angle for an orientation: '/' rises to the right, '\' falls to the right. */
export function angleFor(orient: 0 | 1) {
  return orient === 0 ? -Math.PI / 4 : Math.PI / 4
}
