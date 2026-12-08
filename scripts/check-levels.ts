// Verifies every level has exactly one solution and is not solved at the start.
import { LEVELS } from '../src/levels.ts'
import { parseLevel, solve, trace, isSolved } from '../src/engine.ts'

let ok = true
LEVELS.forEach((def, n) => {
  const L = parseLevel(def)
  const info = solve(L)
  const startSolved = isSolved(L, trace(L).lit)
  const bad = info.solutions !== 1 || startSolved
  if (bad) ok = false
  console.log(
    `${String(n + 1).padStart(2)} ${def.name.padEnd(18)} ${L.w}x${L.h} pieces=${L.movable.length} solutions=${info.solutions} par=${info.par}${startSolved ? ' SOLVED-AT-START' : ''}${bad ? '  <-- FAIL' : ''}`,
  )
})
process.exit(ok ? 0 : 1)
