import './style.css'
import { inject } from '@vercel/analytics'
import { LEVELS } from './levels.ts'
import { parseLevel, trace, isSolved, solve, type Level } from './engine.ts'
import { drawBoard, angleFor, COLORS, type ViewState } from './render.ts'
import { loadProgress, recordWin, type Progress } from './storage.ts'

// Par (fewest taps) per level, computed once by the solver.
const PARS = LEVELS.map((d) => solve(parseLevel(d)).par)

let progress: Progress = loadProgress()

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <section id="home" class="screen">
    <div class="home-inner">
      <h1 class="logo">GLINT</h1>
      <p class="tagline">Bend the light. Wake every crystal.</p>
      <div id="level-grid" class="level-grid"></div>
      <p class="footnote" id="total-stars"></p>
    </div>
  </section>
  <section id="game" class="screen hidden">
    <header class="topbar">
      <button class="icon-btn" id="btn-back" aria-label="Back to levels">
        <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>
      </button>
      <div class="title">
        <div class="lvl-num" id="lvl-num"></div>
        <div class="lvl-name" id="lvl-name"></div>
      </div>
      <div class="taps"><span id="taps">0</span><small id="par"></small></div>
    </header>
    <div class="board-wrap" id="board-wrap">
      <canvas id="board"></canvas>
    </div>
    <p class="hint-text" id="hint-text"></p>
    <footer class="bottombar">
      <button class="pill" id="btn-undo">Undo</button>
      <button class="pill" id="btn-hint">Hint</button>
      <button class="pill" id="btn-reset">Reset</button>
    </footer>
  </section>
  <div id="win" class="overlay hidden" role="dialog" aria-modal="true">
    <div class="card">
      <div class="win-title">Illuminated</div>
      <div class="stars" id="win-stars"></div>
      <p class="win-detail" id="win-detail"></p>
      <div class="win-actions">
        <button class="pill primary" id="btn-next">Next level</button>
        <div class="row">
          <button class="pill" id="btn-share">Share</button>
          <button class="pill" id="btn-replay">Replay</button>
        </div>
      </div>
    </div>
  </div>
  <div id="toast" class="toast"></div>
`

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const home = $('home')
const game = $('game')
const win = $('win')
const canvas = $<HTMLCanvasElement>('board')
const ctx = canvas.getContext('2d')!
const boardWrap = $('board-wrap')

// ---------- home ----------
function renderHome() {
  const grid = $('level-grid')
  grid.innerHTML = ''
  let total = 0
  LEVELS.forEach((def, i) => {
    const unlocked = i === 0 || progress.best[i - 1] !== undefined
    const stars = progress.stars[i] ?? 0
    total += stars
    const b = document.createElement('button')
    b.className = 'level-tile' + (unlocked ? '' : ' locked') + (stars ? ' done' : '')
    b.disabled = !unlocked
    b.setAttribute('aria-label', `Level ${i + 1}: ${def.name}${unlocked ? '' : ' (locked)'}`)
    b.innerHTML = `
      <span class="n">${unlocked ? i + 1 : '🔒'}</span>
      <span class="s">${unlocked ? starString(stars) : ''}</span>`
    b.onclick = () => startLevel(i)
    grid.appendChild(b)
  })
  $('total-stars').textContent = `★ ${total} / ${LEVELS.length * 3}`
}

function starString(n: number) {
  return '★'.repeat(n) + '☆'.repeat(3 - n)
}

function show(screen: 'home' | 'game') {
  home.classList.toggle('hidden', screen !== 'home')
  game.classList.toggle('hidden', screen !== 'game')
  if (screen === 'home') renderHome()
}

// ---------- game state ----------
let levelIndex = 0
let level: Level
let orients: (0 | 1)[] = []
let targetAngles: number[] = []
let history: number[] = []
let taps = 0
let usedHint = false
let view: ViewState
let cellSize = 48

function startLevel(i: number) {
  levelIndex = i
  level = parseLevel(LEVELS[i])
  orients = level.tiles.map((t) => (t.orient ?? 0) as 0 | 1)
  targetAngles = orients.map((o) => angleFor(o))
  history = []
  taps = 0
  usedHint = false
  view = {
    level,
    angles: targetAngles.slice(),
    segments: [],
    lit: new Set(),
    time: now(),
    solved: false,
    solvedAt: 0,
    hintIndex: null,
    particles: [],
    tappedAt: [],
  }
  $('lvl-num').textContent = `Level ${i + 1}`
  $('lvl-name').textContent = level.name
  $('par').textContent = ` / par ${PARS[i]}`
  $('hint-text').textContent = level.hint ?? ''
  win.classList.add('hidden')
  show('game')
  layout()
  retrace(false)
  updateHud()
}

function updateHud() {
  $('taps').textContent = String(taps)
  $<HTMLButtonElement>('btn-undo').disabled = history.length === 0 || view.solved
  $<HTMLButtonElement>('btn-reset').disabled = history.length === 0 || view.solved
  $<HTMLButtonElement>('btn-hint').disabled = view.solved
}

function retrace(celebrate = true) {
  const prevLit = view.lit
  const res = trace(level, orients)
  view.segments = res.segments
  view.lit = res.lit
  // sparkle on newly lit crystals
  for (const i of res.lit) {
    if (level.tiles[i].kind === 'crystal' && !prevLit.has(i)) burst(i, COLORS.crystal, 10)
  }
  if (celebrate && isSolved(level, res.lit)) onSolved()
}

function rotate(i: number, record = true) {
  orients[i] = (1 - orients[i]) as 0 | 1
  targetAngles[i] += Math.PI / 2
  view.tappedAt[i] = view.time
  if (record) {
    history.push(i)
    taps++
  }
  if (view.hintIndex === i) view.hintIndex = null
  buzz(8)
  retrace()
  updateHud()
}

function onSolved() {
  view.solved = true
  view.solvedAt = view.time
  view.hintIndex = null
  level.tiles.forEach((t, i) => {
    if (t.kind === 'crystal') burst(i, COLORS.crystalLit, 24)
  })
  buzz([12, 40, 20])
  const par = PARS[levelIndex]
  let stars = taps <= par ? 3 : taps <= par + 2 ? 2 : 1
  if (usedHint) stars = Math.min(stars, 2)
  progress = recordWin(progress, levelIndex, taps, stars)
  lastWin = { stars }
  setTimeout(() => showWin(stars), 900)
}

let lastWin = { stars: 0 }

function showWin(stars: number) {
  $('win-stars').innerHTML = [0, 1, 2]
    .map((k) => `<span class="star ${k < stars ? 'on' : ''}" style="animation-delay:${k * 0.15}s">★</span>`)
    .join('')
  const par = PARS[levelIndex]
  $('win-detail').textContent =
    `${taps} tap${taps === 1 ? '' : 's'} · par ${par}` +
    (usedHint ? ' · hint used' : '') +
    (stars < 3 && !usedHint ? `. Hit par for ★★★` : '')
  const last = levelIndex === LEVELS.length - 1
  $('btn-next').textContent = last ? 'All levels' : 'Next level'
  win.classList.remove('hidden')
  $('btn-next').focus()
}

// ---------- input ----------
canvas.addEventListener('pointerdown', (e) => {
  if (!level || view.solved) return
  const rect = canvas.getBoundingClientRect()
  const x = Math.floor((e.clientX - rect.left) / cellSize)
  const y = Math.floor((e.clientY - rect.top) / cellSize)
  if (x < 0 || y < 0 || x >= level.w || y >= level.h) return
  const i = y * level.w + x
  const t = level.tiles[i]
  if ((t.kind === 'mirror' || t.kind === 'splitter') && !t.locked) {
    e.preventDefault()
    rotate(i)
  } else if (t.kind === 'mirror' && t.locked) {
    view.tappedAt[i] = view.time
    toast('That mirror is fixed in place')
  }
})

$('btn-back').onclick = () => // Vercel Web Analytics (page views). Only reports on the deployed site, not in local dev.
inject()

show('home')
$('btn-undo').onclick = () => {
  const i = history.pop()
  if (i === undefined) return
  taps = Math.max(0, taps - 1)
  orients[i] = (1 - orients[i]) as 0 | 1
  targetAngles[i] -= Math.PI / 2
  view.tappedAt[i] = view.time
  retrace()
  updateHud()
}
$('btn-reset').onclick = () => startLevel(levelIndex)
$('btn-hint').onclick = () => {
  const copy: Level = {
    ...level,
    tiles: level.tiles.map((t, i) => (t.orient !== undefined ? { ...t, orient: orients[i] } : t)),
  }
  const { best } = solve(copy)
  if (!best.length) return
  view.hintIndex = best[Math.floor(Math.random() * best.length)]
  if (!usedHint) toast('Hints cap this level at ★★')
  usedHint = true
}
$('btn-next').onclick = () => {
  if (levelIndex + 1 < LEVELS.length) startLevel(levelIndex + 1)
  else {
    win.classList.add('hidden')
    // Vercel Web Analytics (page views). Only reports on the deployed site, not in local dev.
inject()

show('home')
  }
}
$('btn-replay').onclick = () => startLevel(levelIndex)
$('btn-share').onclick = async () => {
  const text = `I lit up Glint level ${levelIndex + 1} "${level.name}" in ${taps} taps ${'★'.repeat(lastWin.stars)}. Can you beat par ${PARS[levelIndex]}?`
  const url = location.origin + location.pathname
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Glint', text, url })
      return
    }
  } catch {
    return // user cancelled the share sheet
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`)
    toast('Copied to clipboard')
  } catch {
    toast(text)
  }
}

document.addEventListener('keydown', (e) => {
  if (game.classList.contains('hidden')) return
  if (e.key === 'Escape') // Vercel Web Analytics (page views). Only reports on the deployed site, not in local dev.
inject()

show('home')
  else if ((e.key === 'z' && (e.metaKey || e.ctrlKey)) || e.key === 'u') $('btn-undo').click()
  else if (e.key === 'r') $('btn-reset').click()
  else if (e.key === 'Enter' && !win.classList.contains('hidden')) $('btn-next').click()
})

// ---------- helpers ----------
function burst(i: number, color: string, n: number) {
  const cx = (i % level.w) + 0.5
  const cy = Math.floor(i / level.w) + 0.5
  for (let k = 0; k < n; k++) {
    const a = Math.random() * Math.PI * 2
    const sp = 0.6 + Math.random() * 1.8
    view.particles.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, color })
  }
}

function buzz(p: number | number[]) {
  try {
    navigator.vibrate?.(p)
  } catch {
    /* not supported */
  }
}

let toastTimer = 0
function toast(msg: string) {
  const t = $('toast')
  t.textContent = msg
  t.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => t.classList.remove('show'), 1800)
}

const now = () => performance.now() / 1000

// ---------- layout & loop ----------
function layout() {
  if (!level) return
  const dpr = Math.min(window.devicePixelRatio || 1, 3)
  const cs = getComputedStyle(boardWrap)
  const availW = boardWrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
  const availH = boardWrap.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
  cellSize = Math.floor(Math.min(availW / level.w, availH / level.h, 96))
  const w = cellSize * level.w
  const h = cellSize * level.h
  canvas.style.width = `${w}px`
  canvas.style.height = `${h}px`
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

new ResizeObserver(layout).observe(boardWrap)

let last = now()
function frame() {
  const t = now()
  const dt = Math.min(0.05, t - last)
  last = t
  if (view && !game.classList.contains('hidden')) {
    view.time = t
    // ease mirror angles toward their targets
    const k = 1 - Math.pow(0.0001, dt)
    for (let i = 0; i < targetAngles.length; i++) {
      view.angles[i] += (targetAngles[i] - view.angles[i]) * k
    }
    view.particles = view.particles.filter((p) => {
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= 0.94
      p.vy *= 0.94
      p.life -= dt * 1.4
      return p.life > 0
    })
    drawBoard(ctx, view, cellSize)
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

// Vercel Web Analytics (page views). Only reports on the deployed site, not in local dev.
inject()

show('home')
