// key keeps the old name so existing progress survives the rename
const KEY = 'lumen:v1'

export interface Progress {
  /** best tap count per level index */
  best: Record<number, number>
  /** best star rating per level index */
  stars: Record<number, number>
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const p = JSON.parse(raw)
      return { best: p.best ?? {}, stars: p.stars ?? {} }
    }
  } catch {
    // storage unavailable or corrupt: start fresh
  }
  return { best: {}, stars: {} }
}

export function saveProgress(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    // private mode etc. Progress just won't persist.
  }
}

export function recordWin(p: Progress, level: number, taps: number, stars: number): Progress {
  const best = { ...p.best }
  const st = { ...p.stars }
  if (best[level] === undefined || taps < best[level]) best[level] = taps
  if (st[level] === undefined || stars > st[level]) st[level] = stars
  const next = { best, stars: st }
  saveProgress(next)
  return next
}
