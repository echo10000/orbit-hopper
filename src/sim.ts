import { captureCallout, hopPoints } from './content'
import { growChain, type ChainCursor } from './galaxy'
import {
  TAU,
  clamp,
  forwardDelta,
  idealAngle,
  mulberry32,
  smoothstep,
  spring,
  tangent,
} from './math'
import type { GameEvent, Hazard, Input, Snapshot, State, Viewport } from './types'

export const CONFIG = {
  launchBoost: 1.52,
  basePeriod: 3.25,
  minPeriod: 1.72,
  periodStep: 0.06,
  captureIn: 0.86,
  captureOut: 1.22,
  hitstop: 0.07,
  settle: 0.16,
  windup: 2.2,
  perfectAlign: 0.986,
  armAlign: 0.9,
  missTime: 5.4,
  missDist: 1120,
  shardCollect: 26,
  orbRadius: 9,
  maxSpeed: 940,
  trailLimit: 76,
}

export const NO_INPUT: Input = { start: false, launch: false, restart: false }
export const VIEW: Viewport = { w: 1280, h: 720 }

export function periodFor(hops: number): number {
  return Math.max(CONFIG.minPeriod, CONFIG.basePeriod - hops * CONFIG.periodStep)
}

export function syncOrb(s: State): void {
  const planet = s.planets[s.index]
  s.x = planet.x + Math.cos(s.angle) * planet.orbitR
  s.y = planet.y + Math.sin(s.angle) * planet.orbitR
}

export function aimAlignment(s: State): number {
  const next = s.planets[s.index + 1]
  if (!next) return 0
  const t = tangent(s.angle, s.dir)
  const dx = next.x - s.x
  const dy = next.y - s.y
  const len = Math.hypot(dx, dy) || 1
  return (t.x * dx + t.y * dy) / len
}

export function timeUntilWindow(s: State): number {
  if (s.phase !== 'orbit' && s.phase !== 'title' && s.phase !== 'settle') return -1
  const next = s.planets[s.index + 1]
  if (!next) return -1
  const ideal = idealAngle(s.planets[s.index].x, s.planets[s.index].y, next.x, next.y, s.dir, s.planets[s.index].orbitR)
  const delta = forwardDelta(s.angle, ideal, s.dir)
  const w = Math.abs(s.omega) > 0.2 ? Math.abs(s.omega) : Math.abs(s.omegaTarget)
  if (w < 0.001) return -1
  return delta / w
}

export function snapshot(s: State): Snapshot {
  const next = s.planets[s.index + 1]
  return {
    phase: s.phase,
    alignment: s.alignment,
    sinceCapture: s.sinceCapture,
    orbitAccum: s.orbitAccum,
    timeUntil: timeUntilWindow(s),
    flightTime: s.flightTime,
    combo: s.combo,
    score: s.score,
    best: s.best,
    hops: s.hops,
    planet: s.planets[s.index]?.name ?? '',
    next: next?.name ?? '',
    death: s.death,
    x: s.x,
    y: s.y,
  }
}

function updateAim(s: State): void {
  const t = tangent(s.angle, s.dir)
  s.aimX = t.x
  s.aimY = t.y
  if (s.phase === 'orbit' || s.phase === 'title' || s.phase === 'settle') {
    s.alignment = aimAlignment(s)
  } else {
    s.alignment = 0
  }
}

function armWindow(s: State): void {
  const planet = s.planets[s.index]
  const next = s.planets[s.index + 1]
  if (!planet || !next) return
  s.dir = 1
  const ideal = idealAngle(planet.x, planet.y, next.x, next.y, s.dir, planet.orbitR)
  s.angle = ideal - CONFIG.windup * s.dir
  const period = periodFor(s.hops)
  s.omegaTarget = (s.dir * TAU) / period
  s.omega = s.omegaTarget
  s.orbitAccum = 0
  s.sinceCapture = 0
  s.armed = false
  s.missedWindow = false
  syncOrb(s)
  updateAim(s)
}

function chooseDir(s: State): 1 | -1 {
  const planet = s.planets[s.index]
  const next = s.planets[s.index + 1]
  if (!next) return 1
  let best: 1 | -1 = 1
  let bestScore = Infinity
  for (const dir of [1, -1] as const) {
    const ideal = idealAngle(planet.x, planet.y, next.x, next.y, dir, planet.orbitR)
    const delta = forwardDelta(s.angle, ideal, dir)
    let score = Math.abs(delta - CONFIG.windup)
    if (delta < 1.05) score += 4
    if (delta > 3.4) score += 1.2
    if (score < bestScore) {
      bestScore = score
      best = dir
    }
  }
  return best
}

function burst(
  s: State,
  x: number,
  y: number,
  count: number,
  colors: string[],
  biasX = 0,
  biasY = 0,
  speed = 190,
): void {
  for (let i = 0; i < count; i++) {
    const a = s.rng() * TAU
    const sp = speed * (0.35 + s.rng() * 0.75)
    s.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp + biasX * speed,
      vy: Math.sin(a) * sp + biasY * speed,
      life: 0,
      max: 0.32 + s.rng() * 0.42,
      size: 1.4 + s.rng() * 2.4,
      color: colors[i % colors.length],
      kind: 'spark',
    })
  }
  if (s.particles.length > 220) s.particles.splice(0, s.particles.length - 220)
}

function popup(
  s: State,
  text: string,
  color: string,
  size: number,
  slot: number,
  at?: { x: number; y: number },
  max = 1.05,
): void {
  let x = s.x
  let y = s.y
  if (at) {
    x = at.x
    y = at.y
  } else {
    const planet = s.planets[s.index]
    if (planet) {
      const dx = s.x - planet.x
      const dy = s.y - planet.y
      const len = Math.hypot(dx, dy) || 1
      x = planet.x + (dx / len) * (len + 108)
      y = planet.y + (dy / len) * (len + 108)
    }
  }
  s.popups.push({ x, y, text, color, size, slot, life: 0, max })
  if (s.popups.length > 8) s.popups.splice(0, s.popups.length - 8)
}

function spawnLeg(s: State): void {
  const from = s.planets[s.index]
  const to = s.planets[s.index + 1]
  s.shards = []
  s.hazards = []
  if (!from || !to) return
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.hypot(dx, dy) || 1
  const nx = dx / len
  const ny = dy / len
  const px = -ny
  const py = nx
  const side = ((s.seed + s.index) & 1) === 0 ? 1 : -1
  const along = 0.36
  s.shards.push({
    x: from.x + dx * along + px * side * 62,
    y: from.y + dy * along + py * side * 62,
    taken: false,
    phase: (s.index * 1.7) % TAU,
  })

  if (s.hops >= 2) {
    const entry = Math.atan2(-dy, -dx)
    const far = entry + Math.PI
    const count = s.hops >= 7 ? 3 : s.hops >= 4 ? 2 : 1
    for (let k = 0; k < count; k++) {
      const spread = (k - (count - 1) / 2) * 0.62
      const hazard: Hazard = {
        kind: 'gas',
        x: 0,
        y: 0,
        planetIndex: to.index,
        angle: far + spread,
        orbitR: to.orbitR * (k === 1 ? 1.16 : 1.04),
        omega: (k % 2 === 0 ? 0.52 : -0.38) * (1 + s.hops * 0.03),
        radius: 15 + (k % 2) * 4,
      }
      s.hazards.push(hazard)
    }
  }

  if (s.hops >= 3) {
    s.hazards.push({
      kind: 'rug',
      x: from.x + dx * 0.58 + px * -side * 176,
      y: from.y + dy * 0.58 + py * -side * 176,
      planetIndex: -1,
      angle: 0,
      orbitR: 0,
      omega: 0,
      radius: 24 + Math.min(8, s.hops),
    })
  }
}

function frameCamera(s: State): void {
  const a = s.planets[0]
  const b = s.planets[1]
  if (!a || !b) return
  s.camX = a.x * 0.56 + b.x * 0.44
  s.camY = a.y * 0.56 + b.y * 0.44
  s.zoom = 0.84
}

export function createState(seed: number, best = 0): State {
  const safeSeed = seed >>> 0 || 1
  const chain: ChainCursor = { planets: [], heading: -0.18, x: 0, y: 0 }
  growChain(chain, 8)
  const s: State = {
    phase: 'title',
    time: 0,
    seed: safeSeed,
    rng: mulberry32(safeSeed),
    planets: chain.planets,
    heading: chain.heading,
    cursorX: chain.x,
    cursorY: chain.y,
    index: 0,
    targetIndex: 1,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    omega: 1,
    omegaTarget: 1,
    dir: 1,
    orbitAccum: 0,
    sinceCapture: 0,
    flightTime: 0,
    prevDist: 1e9,
    assist: 0,
    perfect: false,
    pendingQuick: false,
    alignment: 0,
    aimX: 1,
    aimY: 0,
    armed: false,
    missedWindow: false,
    combo: 1,
    score: 0,
    best,
    bestAtStart: best,
    hops: 0,
    shards: [],
    hazards: [],
    particles: [],
    popups: [],
    trail: [],
    shake: 0,
    flash: 0,
    zoomKick: 0,
    zoom: 0.84,
    zoomV: 0,
    camX: 0,
    camY: 0,
    camVX: 0,
    camVY: 0,
    hitstopLeft: 0,
    settleT: 0,
    settleFrom: 0,
    death: null,
    deathAge: 0,
  }
  armWindow(s)
  spawnLeg(s)
  frameCamera(s)
  return s
}

function ensureHorizon(s: State): void {
  while (s.planets.length < s.index + 7) {
    const cursor = {
      planets: s.planets,
      heading: s.heading,
      x: s.cursorX,
      y: s.cursorY,
    }
    growChain(cursor, 1)
    s.heading = cursor.heading
    s.cursorX = cursor.x
    s.cursorY = cursor.y
  }
}

export function resetRun(s: State): void {
  const best = Math.max(s.best, s.score)
  const seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0
  const fresh = createState(seed || 1, best)
  fresh.phase = 'orbit'
  fresh.bestAtStart = best
  Object.assign(s, fresh)
}

function pushTrail(s: State): void {
  const last = s.trail[s.trail.length - 1]
  if (last) {
    const dx = last.x - s.x
    const dy = last.y - s.y
    if (dx * dx + dy * dy < 8) return
  }
  s.trail.push({ x: s.x, y: s.y })
  if (s.trail.length > CONFIG.trailLimit) s.trail.splice(0, s.trail.length - CONFIG.trailLimit)
}

function updateJuice(s: State, dt: number): void {
  for (let i = s.particles.length - 1; i >= 0; i--) {
    const p = s.particles[i]
    p.life += dt
    if (p.life >= p.max) {
      s.particles.splice(i, 1)
      continue
    }
    if (p.kind === 'spark') {
      p.x += p.vx * dt
      p.y += p.vy * dt
      const damp = Math.exp(-1.6 * dt)
      p.vx *= damp
      p.vy *= damp
    }
  }
  for (let i = s.popups.length - 1; i >= 0; i--) {
    s.popups[i].life += dt
    if (s.popups[i].life >= s.popups[i].max) s.popups.splice(i, 1)
  }
  s.shake *= Math.exp(-3.4 * dt)
  s.flash *= Math.exp(-6.5 * dt)
  s.zoomKick *= Math.exp(-7 * dt)
}

function updateHazards(s: State, dt: number): void {
  for (const h of s.hazards) {
    if (h.kind !== 'gas') continue
    const planet = s.planets[h.planetIndex]
    if (!planet) continue
    h.angle += h.omega * dt
    h.x = planet.x + Math.cos(h.angle) * h.orbitR
    h.y = planet.y + Math.sin(h.angle) * h.orbitR
  }
}

function updateCamera(s: State, dt: number, view: Viewport): void {
  let tx = s.x
  let ty = s.y
  let tz = 1
  if (s.phase === 'title') {
    const a = s.planets[0]
    const b = s.planets[1]
    tx = a.x * 0.56 + b.x * 0.44
    ty = a.y * 0.56 + b.y * 0.44
    const dx = Math.abs(b.x - a.x) + a.radius + b.radius + 190
    const dy = Math.abs(b.y - a.y) + a.radius + b.radius + 280
    tz = clamp(Math.min(view.w / dx, view.h / dy), 0.36, 1.02)
  } else if (s.phase === 'flight') {
    tx = s.x + s.vx * 0.28
    ty = s.y + s.vy * 0.28
    tz = 0.74
  } else if (s.phase === 'dead') {
    tx = s.x
    ty = s.y
    tz = 1.05
  } else {
    const next = s.planets[s.index + 1]
    if (next) {
      tx = s.x * 0.68 + next.x * 0.32
      ty = s.y * 0.68 + next.y * 0.32
    }
    tz = 1
  }
  tz += s.zoomKick
  const px = spring(s.camX, s.camVX, tx, dt, 4.5, 0.86)
  s.camX = px.pos
  s.camVX = px.vel
  const py = spring(s.camY, s.camVY, ty, dt, 4.5, 0.86)
  s.camY = py.pos
  s.camVY = py.vel
  const pz = spring(s.zoom, s.zoomV, tz, dt, 3.3, 0.9)
  s.zoom = pz.pos
  s.zoomV = pz.vel
}

function doLaunch(s: State, events: GameEvent[]): void {
  const planet = s.planets[s.index]
  const w = Math.abs(s.omega) > 0.35 ? Math.abs(s.omega) : Math.abs(s.omegaTarget)
  const speed = w * planet.orbitR * CONFIG.launchBoost
  const t = tangent(s.angle, s.dir)
  s.vx = t.x * speed
  s.vy = t.y * speed
  s.pendingQuick = !s.missedWindow && s.orbitAccum < TAU + 0.45
  s.perfect = s.alignment >= CONFIG.perfectAlign
  s.assist = clamp(s.alignment, 0, 1)
  s.phase = 'flight'
  s.flightTime = 0
  s.prevDist = 1e9
  s.targetIndex = s.index + 1
  ensureHorizon(s)
  burst(s, s.x, s.y, 10, ['#E879F9', '#FFFFFF', '#A855F7'], -t.x, -t.y, 160)
  events.push({ type: 'launch' })
}

function doCapture(s: State, events: GameEvent[]): void {
  const fromName = s.planets[s.index]?.name ?? ''
  const planet = s.planets[s.targetIndex]
  const combo = s.pendingQuick ? s.combo + 1 : 1
  const perfect = s.perfect
  const points = hopPoints(s.hops, combo, perfect)
  s.combo = combo
  s.score += points
  if (s.score > s.best) s.best = s.score
  s.hops += 1
  s.index = s.targetIndex
  s.angle = Math.atan2(s.y - planet.y, s.x - planet.x)
  s.dir = chooseDir(s)
  const period = periodFor(s.hops)
  s.omegaTarget = (s.dir * TAU) / period
  const tang = tangent(s.angle, s.dir)
  const incoming = (s.vx * tang.x + s.vy * tang.y) / planet.orbitR
  s.omega = clamp(incoming, -5.2, 5.2)
  if (s.omega * s.dir <= 0.15) s.omega = s.omegaTarget * 0.62
  s.vx = 0
  s.vy = 0
  s.settleFrom = Math.hypot(s.x - planet.x, s.y - planet.y)
  s.settleT = 0
  s.orbitAccum = 0
  s.sinceCapture = 0
  s.hitstopLeft = CONFIG.hitstop
  s.phase = 'hitstop'
  s.shake = Math.min(9, 4.5 + combo * 0.25)
  s.flash = perfect ? 0.55 : 0.38
  s.zoomKick = perfect ? 0.12 : 0.08
  s.armed = false
  s.missedWindow = false
  burst(s, s.x, s.y, perfect ? 28 : 18, ['#FFFFFF', '#E879F9', '#A855F7', '#F5D0FE'], 0, 0, perfect ? 260 : 200)
  s.particles.push({
    x: planet.x,
    y: planet.y,
    vx: 0,
    vy: 0,
    life: 0,
    max: 0.42,
    size: planet.orbitR * 0.55,
    color: '#F5D0FE',
    kind: 'ring',
  })
  const callout = captureCallout(fromName, planet.name, perfect)
  const banner = planet.moon || fromName === 'FIAT'
  popup(s, `+${points}`, '#FFFFFF', 22, 0)
  popup(s, callout, '#F5D0FE', banner ? 26 : 24, 1, undefined, 1.28)
  if (combo >= 2) popup(s, `x${combo} COMBO`, '#FDE68A', 18, 2)
  events.push({ type: 'capture', combo, perfect })
  ensureHorizon(s)
  spawnLeg(s)
}

function die(s: State, cause: 'void' | 'gas' | 'rug', events: GameEvent[]): void {
  if (s.phase === 'dead') return
  s.phase = 'dead'
  s.death = cause
  s.deathAge = 0
  s.shake = cause === 'void' ? 8 : 16
  s.flash = 0.48
  s.vx = 0
  s.vy = 0
  const colors = cause === 'gas' ? ['#FDBA74', '#F97316', '#FFFFFF'] : cause === 'rug' ? ['#FB7185', '#7F1D1D', '#FFFFFF'] : ['#E879F9', '#FFFFFF', '#7D00FF']
  burst(s, s.x, s.y, 36, colors, 0, 0, 280)
  events.push({ type: 'die', cause })
}

function applyGravity(s: State, dt: number): void {
  const target = s.planets[s.targetIndex]
  if (!target) return
  const dx = target.x - s.x
  const dy = target.y - s.y
  const dist = Math.hypot(dx, dy) || 1
  const nx = dx / dist
  const ny = dy / dist
  const speed = Math.hypot(s.vx, s.vy) || 1
  const toward = (s.vx * nx + s.vy * ny) / speed
  const near = target.orbitR * 2.65
  let pull = 0
  if (dist < near) {
    const u = 1 - dist / near
    const assist = 0.42 + 0.7 * s.assist
    pull = (420 + u * u * 1680) * assist
    if (toward < 0.05) pull *= 0.3
  } else if (dist < 700 && s.assist > 0.55 && toward > 0) {
    pull = 80 * (1 - dist / 700) * s.assist
  }
  s.vx += nx * pull * dt
  s.vy += ny * pull * dt
  const sp = Math.hypot(s.vx, s.vy)
  if (sp > CONFIG.maxSpeed) {
    s.vx *= CONFIG.maxSpeed / sp
    s.vy *= CONFIG.maxSpeed / sp
  }
}

function checkHazards(s: State, dt: number, events: GameEvent[]): boolean {
  for (const h of s.hazards) {
    const dx = h.x - s.x
    const dy = h.y - s.y
    const dist = Math.hypot(dx, dy) || 1
    if (h.kind === 'gas') {
      const touch = h.radius + CONFIG.orbRadius
      if (dist < touch) {
        die(s, 'gas', events)
        return true
      }
      if (!h.grazed && dist < touch + 26) {
        h.grazed = true
        if (!s.popups.some((p) => p.text === 'ZERO GAS!')) {
          popup(s, 'ZERO GAS!', '#E9D5FF', 24, 1, { x: s.x, y: s.y }, 1.2)
        }
      }
    } else {
      if (dist < h.radius) {
        die(s, 'rug', events)
        return true
      }
      const range = 118
      if (dist < range) {
        const u = 1 - dist / range
        const pull = 980 * u * u
        s.vx += (dx / dist) * pull * dt
        s.vy += (dy / dist) * pull * dt
      }
    }
  }
  return false
}

function checkShards(s: State, events: GameEvent[]): void {
  for (const shard of s.shards) {
    if (shard.taken) continue
    if (Math.hypot(shard.x - s.x, shard.y - s.y) <= CONFIG.shardCollect) {
      shard.taken = true
      const points = 200 * s.combo
      s.score += points
      if (s.score > s.best) s.best = s.score
      popup(s, `+${points}`, '#F5D0FE', 20, 0, shard)
      if (s.combo >= 2) popup(s, 'SWISH!', '#FFFFFF', 16, 1, shard)
      burst(s, shard.x, shard.y, 12, ['#F5D0FE', '#FFFFFF', '#E879F9'], 0, 0, 150)
      s.shake = Math.max(s.shake, 2.5)
      events.push({ type: 'shard', points })
    }
  }
}

function maybeCapture(s: State, events: GameEvent[]): boolean {
  const target = s.planets[s.targetIndex]
  if (!target || s.flightTime < 0.08) return false
  const dist = Math.hypot(target.x - s.x, target.y - s.y)
  const inner = target.orbitR * CONFIG.captureIn
  const outer = target.orbitR * CONFIG.captureOut
  const inBand = dist <= outer && dist >= inner
  const crossed = s.prevDist > outer && dist <= outer && dist >= inner * 0.45
  s.prevDist = dist
  if (inBand || crossed) {
    doCapture(s, events)
    return true
  }
  return false
}

function stepFlight(s: State, dt: number, events: GameEvent[]): void {
  s.flightTime += dt
  applyGravity(s, dt)
  if (checkHazards(s, dt, events)) return
  s.x += s.vx * dt
  s.y += s.vy * dt
  pushTrail(s)
  checkShards(s, events)
  if (s.phase !== 'flight') return
  if (maybeCapture(s, events)) return
  const target = s.planets[s.targetIndex]
  if (!target) {
    die(s, 'void', events)
    return
  }
  const dx = target.x - s.x
  const dy = target.y - s.y
  const dist = Math.hypot(dx, dy)
  const closing = s.vx * dx + s.vy * dy
  if (s.flightTime > 0.55 && dist > CONFIG.missDist && closing < 0) {
    die(s, 'void', events)
    return
  }
  if (s.flightTime > CONFIG.missTime) die(s, 'void', events)
}

function stepOrbit(s: State, dt: number, input: Input, events: GameEvent[], allowLaunch: boolean): void {
  const blend = 1 - Math.exp(-4.5 * dt)
  s.omega += (s.omegaTarget - s.omega) * blend
  updateAim(s)
  if (s.phase === 'orbit' && s.alignment >= CONFIG.armAlign && !s.armed) {
    s.armed = true
    events.push({ type: 'arm' })
  } else if (s.alignment < CONFIG.armAlign - 0.18) {
    if (s.armed && s.phase === 'orbit') s.missedWindow = true
    s.armed = false
  }
  if (allowLaunch && input.launch && s.phase === 'orbit' && s.sinceCapture > 0.12) {
    doLaunch(s, events)
    return
  }
  s.angle += s.omega * dt
  s.orbitAccum += Math.abs(s.omega) * dt
  s.sinceCapture += dt
  syncOrb(s)
  updateAim(s)
  pushTrail(s)
}

export function step(s: State, dt: number, input: Input, view: Viewport): GameEvent[] {
  const events: GameEvent[] = []
  const stepDt = clamp(dt, 0, 0.05)
  s.time += stepDt

  if (input.restart) {
    if (s.phase === 'title') {
      s.phase = 'orbit'
      s.orbitAccum = 0
      s.sinceCapture = 0
      s.armed = false
      s.missedWindow = false
      events.push({ type: 'start' })
    } else {
      resetRun(s)
      events.push({ type: 'start' })
    }
    updateHazards(s, stepDt)
    updateJuice(s, stepDt)
    updateCamera(s, stepDt, view)
    return events
  }

  let allowLaunch = true
  if (input.start && s.phase === 'title') {
    s.phase = 'orbit'
    s.orbitAccum = 0
    s.sinceCapture = 0
    s.armed = false
    s.missedWindow = false
    allowLaunch = false
    events.push({ type: 'start' })
  }

  if (s.phase === 'dead') {
    s.deathAge += stepDt
    updateHazards(s, stepDt)
    updateJuice(s, stepDt)
    updateCamera(s, stepDt, view)
    return events
  }

  if (s.phase === 'hitstop') {
    s.hitstopLeft -= stepDt
    updateJuice(s, stepDt * 0.45)
    updateCamera(s, stepDt, view)
    if (s.hitstopLeft <= 0) s.phase = 'settle'
    return events
  }

  if (s.phase === 'settle') {
    const planet = s.planets[s.index]
    s.settleT += stepDt
    const k = Math.min(1, s.settleT / CONFIG.settle)
    const e = smoothstep(k)
    const blend = 1 - Math.exp(-8 * stepDt)
    s.omega += (s.omegaTarget - s.omega) * blend
    s.angle += s.omega * stepDt
    const rad = s.settleFrom + (planet.orbitR - s.settleFrom) * e
    s.x = planet.x + Math.cos(s.angle) * rad
    s.y = planet.y + Math.sin(s.angle) * rad
    s.orbitAccum += Math.abs(s.omega) * stepDt
    s.sinceCapture += stepDt
    pushTrail(s)
    updateAim(s)
    if (k >= 1) {
      s.phase = 'orbit'
      syncOrb(s)
    }
  } else if (s.phase === 'orbit' || s.phase === 'title') {
    stepOrbit(s, stepDt, input, events, allowLaunch && s.phase === 'orbit')
  } else if (s.phase === 'flight') {
    stepFlight(s, stepDt, events)
  }

  updateHazards(s, stepDt)
  updateJuice(s, stepDt)
  updateCamera(s, stepDt, view)
  return events
}
