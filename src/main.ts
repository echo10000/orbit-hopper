import '@fontsource/outfit/500.css'
import '@fontsource/outfit/600.css'
import '@fontsource/outfit/700.css'
import '@fontsource/syne/800.css'
import './styles.css'
import { AudioBus } from './audio'
import { deathCopy, rankFor, shareText, shareUrl } from './content'
import { render, Starfield } from './render'
import { createState, snapshot, step } from './sim'
import type { GameEvent, Input, State, Viewport } from './types'

const BEST_KEY = 'orbit-hopper-best'
const MUTE_KEY = 'orbit-hopper-mute'
const STEP = 1 / 120

const canvasEl = document.querySelector<HTMLCanvasElement>('#game')
if (!canvasEl) throw new Error('canvas missing')
const canvas: HTMLCanvasElement = canvasEl
const ctxEl = canvas.getContext('2d', { alpha: false })
if (!ctxEl) throw new Error('2d context missing')
const ctx: CanvasRenderingContext2D = ctxEl

const hud = must('#hud')
const scoreEl = must('#score')
const bestEl = must('#best')
const comboEl = must('#combo')
const titleEl = must('#title')
const hintEl = must('#hint')
const keysEl = must('#keys')
const overEl = must('#over')
const causeEl = must('#cause')
const causeLineEl = must('#cause-line')
const rankEl = must('#rank')
const rankLineEl = must('#rank-line')
const finalEl = must('#final')
const metaEl = must('#meta')
const muteBtn = must<HTMLButtonElement>('#mute')
const againBtn = must<HTMLButtonElement>('#again')
const shareBtn = must<HTMLButtonElement>('#share')
const rampStops = must('#ramp-stops')
const beyondEl = must('#beyond')
const rampItems = [...rampStops.querySelectorAll('li')]

function must<T extends Element = HTMLElement>(sel: string): T {
  const node = document.querySelector<T>(sel)
  if (!node) throw new Error(`missing ${sel}`)
  return node
}

function readNumber(key: string): number {
  try {
    return Number(localStorage.getItem(key)) || 0
  } catch {
    return 0
  }
}

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function writeStore(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* private mode */
  }
}

const audio = new AudioBus(readFlag(MUTE_KEY))
const stars = new Starfield()
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const view: Viewport = { w: window.innerWidth, h: window.innerHeight }
let dpr = 1
let state: State = createState((Date.now() ^ (Math.random() * 0x100000000)) >>> 0 || 1, readNumber(BEST_KEY))
let bestSaved = state.best
const input: Input = { start: false, launch: false, restart: false }
let acc = 0
let last = performance.now()
let shownScore = ''
let shownBest = ''
let shownCombo = ''

function resize(): void {
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  view.w = window.innerWidth
  view.h = window.innerHeight
  canvas.width = Math.max(1, Math.round(view.w * dpr))
  canvas.height = Math.max(1, Math.round(view.h * dpr))
  canvas.style.width = `${view.w}px`
  canvas.style.height = `${view.h}px`
}

function paintMute(): void {
  muteBtn.classList.toggle('is-muted', audio.muted)
  muteBtn.setAttribute('aria-pressed', audio.muted ? 'true' : 'false')
  muteBtn.setAttribute('aria-label', audio.muted ? 'Unmute sound' : 'Mute sound')
}

function bump(el: HTMLElement): void {
  el.classList.remove('bump')
  void el.offsetWidth
  el.classList.add('bump')
}

function syncDom(): void {
  const playing = state.phase !== 'title'
  const dead = state.phase === 'dead' && state.deathAge > 0.32
  hud.hidden = !playing || dead
  titleEl.hidden = state.phase !== 'title'
  const showHint = state.phase === 'orbit' && state.hops === 0
  hintEl.hidden = !showHint
  hintEl.classList.toggle('hot', showHint && state.alignment >= 0.9)
  keysEl.hidden = !playing || dead || showHint
  overEl.hidden = !dead

  if (playing && !dead) {
    const score = state.score.toLocaleString('en-US')
    const best = state.best.toLocaleString('en-US')
    if (score !== shownScore) {
      if (shownScore) bump(scoreEl)
      scoreEl.textContent = score
      shownScore = score
    }
    if (best !== shownBest) {
      bestEl.textContent = best
      shownBest = best
    }
    const combo = state.combo >= 2 ? `x${state.combo}` : ''
    if (combo !== shownCombo) {
      comboEl.textContent = combo || 'x2'
      comboEl.classList.toggle('show', combo !== '')
      if (combo) bump(comboEl)
      shownCombo = combo
    }
    syncRamp()
  }

  if (dead) {
    const copy = deathCopy(state.death)
    const rank = rankFor(state.score)
    causeEl.textContent = copy.title
    causeLineEl.textContent = copy.line
    rankEl.textContent = rank.title
    rankLineEl.textContent = rank.line
    finalEl.textContent = state.score.toLocaleString('en-US')
    const fresh = state.score > state.bestAtStart
    const planet = state.planets[state.index]?.name ?? 'FIAT'
    metaEl.innerHTML = `${fresh ? '<span class="new-best">NEW BEST</span> · ' : ''}BEST ${state.best.toLocaleString('en-US')} · ${state.hops} HOPS · x${state.combo} · ${planet}`
  }

  if (state.best > bestSaved) {
    bestSaved = state.best
    writeStore(BEST_KEY, String(state.best))
  }
}

function syncRamp(): void {
  const index = state.index
  const past = index >= rampItems.length
  rampItems.forEach((li, i) => {
    const current = !past && i === index
    li.classList.toggle('now', current)
    li.classList.toggle('on', past || i < index)
    if (current) li.setAttribute('aria-current', 'step')
    else li.removeAttribute('aria-current')
  })
  beyondEl.hidden = !past
}

function playEvents(events: GameEvent[]): void {
  for (const event of events) {
    if (event.type === 'launch') audio.whoosh()
    else if (event.type === 'capture') audio.chime(event.combo)
    else if (event.type === 'shard') audio.ping()
    else if (event.type === 'die') audio.thud()
    else if (event.type === 'arm') audio.tick()
  }
}

function consume(): Input {
  const next = { ...input }
  input.start = false
  input.launch = false
  input.restart = false
  return next
}

function requestLaunch(): void {
  if (state.phase === 'title') input.start = true
  else if (state.phase === 'dead') input.restart = true
  else input.launch = true
}

window.addEventListener('pointerdown', (event) => {
  const target = event.target
  if (target instanceof Element && target.closest('button')) return
  event.preventDefault()
  audio.unlock()
  requestLaunch()
})

window.addEventListener('keydown', (event) => {
  if (event.repeat) return
  if (event.code === 'Space') {
    event.preventDefault()
    audio.unlock()
    requestLaunch()
  } else if (event.code === 'KeyR') {
    event.preventDefault()
    audio.unlock()
    input.restart = true
  } else if (event.code === 'KeyM') {
    event.preventDefault()
    audio.setMuted(!audio.muted)
    writeStore(MUTE_KEY, audio.muted ? '1' : '0')
    paintMute()
  }
})

window.addEventListener('contextmenu', (event) => event.preventDefault())

muteBtn.addEventListener('pointerdown', (event) => {
  event.preventDefault()
  event.stopPropagation()
  audio.unlock()
  audio.setMuted(!audio.muted)
  writeStore(MUTE_KEY, audio.muted ? '1' : '0')
  paintMute()
})

againBtn.addEventListener('pointerdown', (event) => {
  event.preventDefault()
  event.stopPropagation()
  input.restart = true
})

shareBtn.addEventListener('pointerdown', (event) => {
  event.preventDefault()
  event.stopPropagation()
  const planet = state.planets[state.index]?.name ?? 'FIAT'
  const text = shareText(state.score, state.hops, state.combo, planet)
  window.open(shareUrl(text), '_blank', 'noopener,noreferrer')
})

const hook = {
  snapshot: () => snapshot(state),
  start: () => {
    input.start = true
  },
  launch: () => {
    input.launch = true
  },
  restart: () => {
    input.restart = true
  },
}

Object.defineProperty(window, '__ORBIT__', { value: hook, configurable: true })

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  acc += dt
  let steps = 0
  let first = true
  while (acc >= STEP && steps < 6) {
    const events = step(state, STEP, first ? consume() : { start: false, launch: false, restart: false }, view)
    playEvents(events)
    first = false
    acc -= STEP
    steps += 1
  }
  render(ctx, state, view.w, view.h, stars, dpr, reduced)
  syncDom()
  requestAnimationFrame(frame)
}

resize()
window.addEventListener('resize', resize)
paintMute()
void document.fonts?.load('800 64px Syne')
void document.fonts?.load('700 28px Outfit')
requestAnimationFrame(frame)
