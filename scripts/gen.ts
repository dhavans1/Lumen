// Level generator helper: random puzzles with a unique solution, printed for hand curation.
// usage: node scripts/gen.ts W H mirrors splitters crystals darks walls tries seed
import { parseLevel, trace, solve, type LevelDef } from '../src/engine.ts'

const [W, H, M, S, C, D, WALLS, TRIES, SEED, LOCK = 0] = process.argv.slice(2).map(Number)
let seed = SEED || 1
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed / 0x7fffffff)
const ri = (n: number) => Math.floor(rnd() * n)

const results: { score: number; map: string[]; info: string }[] = []
for (let t = 0; t < TRIES; t++) {
  const g: string[][] = Array.from({ length: H }, () => Array(W).fill('.'))
  // source on an edge facing inward
  const side = ri(4)
  if (side === 0) g[ri(H)][0] = '>'
  else if (side === 1) g[0][ri(W)] = 'v'
  else if (side === 2) g[ri(H)][W - 1] = '<'
  else g[H - 1][ri(W)] = '^'
  const free = () => {
    for (;;) {
      const x = ri(W), y = ri(H)
      if (g[y][x] === '.') return [x, y]
    }
  }
  for (let i = 0; i < WALLS; i++) { const [x, y] = free(); g[y][x] = '#' }
  const pieces: [number, number][] = []
  // grow pieces along the live beam so every piece matters
  let budgetM = M, budgetS = S, guard = 0
  while ((budgetM > 0 || budgetS > 0) && guard++ < 200) {
    const cur = parseLevel({ name: '', map: g.map((r) => r.join('')) })
    const { lit } = trace(cur)
    const near = (i: number) =>
      pieces.some(([px, py]) => Math.abs(px - (i % W)) <= 1 && Math.abs(py - Math.floor(i / W)) <= 1)
    const cand = [...lit].filter((i) => cur.tiles[i].kind === 'empty' && !near(i))
    if (!cand.length) break
    const k = cand[ri(cand.length)]
    const x = k % W, y = Math.floor(k / W)
    const useS = budgetS > 0 && (budgetM === 0 || rnd() < 0.4)
    g[y][x] = useS ? (rnd() < 0.5 ? 'z' : 'Z') : rnd() < 0.5 ? '/' : '\\'
    if (useS) budgetS--; else budgetM--
    pieces.push([x, y])
  }
  if (budgetM > 0 || budgetS > 0) continue
  // trace the "intended" layout, then place crystals on lit empties and darks on unlit empties
  const lvl = parseLevel({ name: '', map: g.map((r) => r.join('')) })
  const { lit } = trace(lvl)
  const litEmpty = [...lit].filter((i) => lvl.tiles[i].kind === 'empty')
  if (litEmpty.length < C) continue
  // every piece should be on the intended path
  if (!pieces.every(([x, y]) => lit.has(y * W + x))) continue
  for (let i = 0; i < C; i++) {
    const k = litEmpty.splice(ri(litEmpty.length), 1)[0]
    g[Math.floor(k / W)][k % W] = '*'
  }
  const dark: number[] = []
  for (let i = 0; i < W * H; i++) if (g[Math.floor(i / W)][i % W] === '.' && !lit.has(i)) dark.push(i)
  if (dark.length < D) continue
  for (let i = 0; i < D; i++) {
    const k = dark.splice(ri(dark.length), 1)[0]
    g[Math.floor(k / W)][k % W] = 'x'
  }
  // scramble: flip each piece with p=0.6
  for (const [x, y] of pieces) {
    if (rnd() < 0.6) {
      const c = g[y][x]
      g[y][x] = ({ '/': '\\', '\\': '/', z: 'Z', Z: 'z' } as Record<string, string>)[c]
    }
  }
  let def: LevelDef = { name: '', map: g.map((r) => r.join('')) }
  let info = solve(parseLevel(def))
  if (info.solutions !== 1) continue
  if (LOCK) {
    // lock some plain mirrors in their solved orientation
    const solvedTaps = new Set(info.best)
    const mir = pieces.filter(([x, y]) => g[y][x] === '/' || g[y][x] === '\\')
    for (let i = 0; i < LOCK && mir.length; i++) {
      const [x, y] = mir.splice(ri(mir.length), 1)[0]
      let c = g[y][x]
      if (solvedTaps.has(y * W + x)) c = c === '/' ? '\\' : '/'
      g[y][x] = c === '/' ? 'f' : 'b'
    }
    def = { name: '', map: g.map((r) => r.join('')) }
    info = solve(parseLevel(def))
  }
  if (info.par < Math.ceil((pieces.length - LOCK) * 0.5)) continue
  // reject if any piece is irrelevant (flipping it alone keeps it solved -> impossible w/ unique) - covered by uniqueness
  const pathLen = trace(parseLevel(def)).lit.size
  const score = info.par * 3 + pathLen * 0 + (() => {
    // reward beams that wander: count solved-path cells
    const L2 = parseLevel(def)
    const o = L2.tiles.map((t) => (t.orient ?? 0) as 0 | 1)
    for (const i of info.best) o[i] = (1 - o[i]) as 0 | 1
    return trace(L2, o).lit.size / 2
  })()
  results.push({ score, map: def.map, info: `sol=${info.solutions} par=${info.par} pieces=${pieces.length}` })
}
results.sort((a, b) => b.score - a.score)
for (const r of results.slice(0, 4)) {
  console.log(r.info)
  console.log(r.map.map((l) => '      ' + JSON.stringify(l) + ',').join('\n'))
  console.log()
}
console.log(`found ${results.length}`)
