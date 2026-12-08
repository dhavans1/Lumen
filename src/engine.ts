// Glint core rules. Pure logic, no DOM, so it can be shared by the game and the level solver.

export type Dir = 0 | 1 | 2 | 3 // right, down, left, up
export const DX = [1, 0, -1, 0]
export const DY = [0, 1, 0, -1]

export type Kind = 'empty' | 'wall' | 'source' | 'crystal' | 'dark' | 'mirror' | 'splitter'

export interface Tile {
  kind: Kind
  dir?: Dir // for sources
  orient?: 0 | 1 // for mirrors/splitters: 0 = '/', 1 = '\'
  locked?: boolean // fixed mirrors cannot be rotated
}

export interface LevelDef {
  name: string
  hint?: string
  map: string[]
}

export interface Level {
  w: number
  h: number
  tiles: Tile[]
  /** indexes of tiles the player can rotate */
  movable: number[]
  name: string
  hint?: string
}

// '/' reflects right->up, up->right, left->down, down->left
const SLASH: Dir[] = [3, 2, 1, 0]
// '\' reflects right->down, down->right, left->up, up->left
const BACK: Dir[] = [1, 0, 3, 2]

export function reflect(d: Dir, orient: 0 | 1): Dir {
  return orient === 0 ? SLASH[d] : BACK[d]
}

const SOURCE_DIRS: Record<string, Dir> = { '>': 0, v: 1, '<': 2, '^': 3 }

/**
 * Map legend:
 *  .  empty          #  wall
 *  > v < ^  light source facing that way
 *  *  crystal (must be lit)      x  shadow node (must stay dark)
 *  / \   rotatable mirror        f b   fixed mirror ('/' and '\')
 *  z Z   rotatable splitter ('/' and '\'): reflects AND lets light through
 */
export function parseLevel(def: LevelDef): Level {
  const h = def.map.length
  const w = Math.max(...def.map.map((r) => r.length))
  const tiles: Tile[] = []
  const movable: number[] = []
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = def.map[y][x] ?? '.'
      let t: Tile
      if (c in SOURCE_DIRS) t = { kind: 'source', dir: SOURCE_DIRS[c] }
      else if (c === '#') t = { kind: 'wall' }
      else if (c === '*') t = { kind: 'crystal' }
      else if (c === 'x') t = { kind: 'dark' }
      else if (c === '/') t = { kind: 'mirror', orient: 0 }
      else if (c === '\\') t = { kind: 'mirror', orient: 1 }
      else if (c === 'f') t = { kind: 'mirror', orient: 0, locked: true }
      else if (c === 'b') t = { kind: 'mirror', orient: 1, locked: true }
      else if (c === 'z') t = { kind: 'splitter', orient: 0 }
      else if (c === 'Z') t = { kind: 'splitter', orient: 1 }
      else t = { kind: 'empty' }
      if ((t.kind === 'mirror' || t.kind === 'splitter') && !t.locked) movable.push(tiles.length)
      tiles.push(t)
    }
  }
  return { w, h, tiles, movable, name: def.name, hint: def.hint }
}

/** A beam segment in cell units (cell centers sit at x + 0.5). */
export interface Segment {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface TraceResult {
  segments: Segment[]
  lit: Set<number>
}

const blocks = (t: Tile) => t.kind === 'wall' || t.kind === 'source'

export function trace(level: Level, orients: (0 | 1)[] | null = null): TraceResult {
  const { w, h, tiles } = level
  const orientOf = (i: number) => (orients ? orients[i] : tiles[i].orient) as 0 | 1
  const segments: Segment[] = []
  const lit = new Set<number>()
  const seen = new Set<number>() // (cell, dir) pairs already traversed, guards loops

  const stack: { x: number; y: number; d: Dir }[] = []
  tiles.forEach((t, i) => {
    if (t.kind === 'source') stack.push({ x: i % w, y: Math.floor(i / w), d: t.dir! })
  })

  while (stack.length) {
    const { x, y, d } = stack.pop()!
    const nx = x + DX[d]
    const ny = y + DY[d]
    const cx = x + 0.5
    const cy = y + 0.5
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) {
      segments.push({ x1: cx, y1: cy, x2: cx + DX[d] * 0.5, y2: cy + DY[d] * 0.5 })
      continue
    }
    const ni = ny * w + nx
    const nt = tiles[ni]
    if (blocks(nt)) {
      segments.push({ x1: cx, y1: cy, x2: cx + DX[d] * 0.5, y2: cy + DY[d] * 0.5 })
      continue
    }
    const key = ni * 4 + d
    if (seen.has(key)) {
      segments.push({ x1: cx, y1: cy, x2: nx + 0.5, y2: ny + 0.5 })
      continue
    }
    seen.add(key)
    segments.push({ x1: cx, y1: cy, x2: nx + 0.5, y2: ny + 0.5 })
    lit.add(ni)
    if (nt.kind === 'mirror') {
      stack.push({ x: nx, y: ny, d: reflect(d, orientOf(ni)) })
    } else if (nt.kind === 'splitter') {
      stack.push({ x: nx, y: ny, d })
      stack.push({ x: nx, y: ny, d: reflect(d, orientOf(ni)) })
    } else {
      stack.push({ x: nx, y: ny, d })
    }
  }
  return { segments, lit }
}

export function isSolved(level: Level, lit: Set<number>): boolean {
  for (let i = 0; i < level.tiles.length; i++) {
    const k = level.tiles[i].kind
    if (k === 'crystal' && !lit.has(i)) return false
    if (k === 'dark' && lit.has(i)) return false
  }
  return true
}

export interface SolveInfo {
  solutions: number
  /** fewest taps from the starting layout to a solution */
  par: number
  /** one optimal solution, as the list of tile indexes to tap */
  best: number[]
}

/** Brute-force every orientation combination. Fine for up to ~18 movable pieces. */
export function solve(level: Level): SolveInfo {
  const n = level.movable.length
  const base = level.tiles.map((t) => (t.orient ?? 0) as 0 | 1)
  let solutions = 0
  let par = Infinity
  let bestMask = 0
  const orients = base.slice()
  for (let mask = 0; mask < 1 << n; mask++) {
    let taps = 0
    for (let b = 0; b < n; b++) {
      const i = level.movable[b]
      const flip = (mask >> b) & 1
      orients[i] = (flip ? 1 - base[i] : base[i]) as 0 | 1
      taps += flip
    }
    const { lit } = trace(level, orients)
    if (isSolved(level, lit)) {
      solutions++
      if (taps < par) {
        par = taps
        bestMask = mask
      }
    }
  }
  const best = level.movable.filter((_, b) => (bestMask >> b) & 1)
  return { solutions, par: par === Infinity ? -1 : par, best }
}
