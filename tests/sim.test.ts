import { describe, expect, it } from 'vitest'
import { captureCallout, hopPoints, rankFor, shareText, shareUrl } from '../src/content'
import { idealAngle, tangent } from '../src/math'
import {
  aimAlignment,
  CONFIG,
  createState,
  NO_INPUT,
  snapshot,
  step,
  syncOrb,
  timeUntilWindow,
  VIEW,
} from '../src/sim'
import type { Input, State } from '../src/types'

function launchInput(): Input {
  return { start: false, launch: true, restart: false }
}

function startInput(): Input {
  return { start: true, launch: false, restart: false }
}

function dump(s: State): string {
  const next = s.planets[s.index + 1]
  const dist = next ? Math.hypot(next.x - s.x, next.y - s.y).toFixed(1) : '-'
  return `phase=${s.phase} hops=${s.hops} combo=${s.combo} score=${s.score} planet=${s.planets[s.index]?.name} next=${next?.name ?? '-'} dist=${dist} death=${s.death} ft=${s.flightTime.toFixed(2)} align=${s.alignment.toFixed(3)} until=${timeUntilWindow(s).toFixed(2)}`
}

function playPerfect(seed: number, hops: number): State {
  const s = createState(seed, 0)
  step(s, 1 / 120, startInput(), VIEW)
  let guard = 0
  const windows: number[] = []
  while (s.hops < hops && s.phase !== 'dead' && guard < 120 * 60) {
    if (s.phase === 'orbit' && s.sinceCapture < 1 / 120) windows.push(timeUntilWindow(s))
    const input = s.phase === 'orbit' && s.sinceCapture > 0.2 && s.alignment > 0.992 ? launchInput() : NO_INPUT
    step(s, 1 / 120, input, VIEW)
    guard += 1
  }
  if (s.phase === 'dead' || s.hops < hops) {
    throw new Error(`run stalled after ${guard} steps ${dump(s)} windows=${windows.map((n) => n.toFixed(2)).join(',')}`)
  }
  return s
}

describe('tangent geometry', () => {
  it('points the release straight at the next planet', () => {
    const s = createState(1)
    for (let i = 0; i < 6; i++) {
      const a = s.planets[i]
      const b = s.planets[i + 1]
      for (const dir of [1, -1] as const) {
        const angle = idealAngle(a.x, a.y, b.x, b.y, dir, a.orbitR)
        const t = tangent(angle, dir)
        const ox = a.x + Math.cos(angle) * a.orbitR
        const oy = a.y + Math.sin(angle) * a.orbitR
        const dx = b.x - ox
        const dy = b.y - oy
        const len = Math.hypot(dx, dy)
        expect((t.x * dx + t.y * dy) / len).toBeGreaterThan(0.999)
        const radial = Math.cos(angle) * t.x + Math.sin(angle) * t.y
        expect(Math.abs(radial)).toBeLessThan(1e-6)
        expect(Math.hypot(t.x, t.y)).toBeCloseTo(1, 6)
      }
    }
  })

  it('keeps the orb alignment perfect when it sits on the ideal angle', () => {
    const s = createState(2)
    s.phase = 'orbit'
    s.dir = 1
    s.angle = idealAngle(s.planets[0].x, s.planets[0].y, s.planets[1].x, s.planets[1].y, 1, s.planets[0].orbitR)
    syncOrb(s)
    expect(aimAlignment(s)).toBeGreaterThan(0.999)
  })

  it('separates neighboring capture rings', () => {
    const s = createState(3)
    for (let i = 0; i < 7; i++) {
      const a = s.planets[i]
      const b = s.planets[i + 1]
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      expect(dist).toBeGreaterThan(a.orbitR + b.orbitR + 30)
    }
  })
})

describe('a skilled run', () => {
  it('chains Fiat through the Moon and beyond without dying', () => {
    const s = playPerfect(7, 8)
    expect(s.phase).not.toBe('dead')
    expect(s.hops).toBe(8)
    expect(s.planets[s.index].name).not.toBe('FIAT')
    expect(s.combo).toBe(9)
    let expected = 0
    for (let i = 0; i < 8; i++) expected += hopPoints(i, i + 2, true)
    expect(s.score).toBe(expected)
    expect(s.best).toBe(expected)
    expect(Number.isFinite(s.camX)).toBe(true)
    expect(Number.isFinite(s.zoom)).toBe(true)
  })

  it('opens each new orbit with a readable launch window', () => {
    const s = createState(4)
    step(s, 1 / 120, startInput(), VIEW)
    expect(timeUntilWindow(s)).toBeGreaterThan(0.7)
    expect(timeUntilWindow(s)).toBeLessThan(1.6)
    for (let hop = 0; hop < 5; hop++) {
      let guard = 0
      while (s.hops === hop && s.phase !== 'dead' && guard < 120 * 12) {
        const input = s.phase === 'orbit' && s.sinceCapture > 0.2 && s.alignment > 0.992 ? launchInput() : NO_INPUT
        step(s, 1 / 120, input, VIEW)
        guard += 1
      }
      expect(s.phase, dump(s)).not.toBe('dead')
      let settleGuard = 0
      while (s.phase !== 'orbit' && s.phase !== 'dead' && settleGuard < 120) {
        step(s, 1 / 120, NO_INPUT, VIEW)
        settleGuard += 1
      }
      const until = timeUntilWindow(s)
      expect(until, dump(s)).toBeGreaterThan(0.45)
      expect(until, dump(s)).toBeLessThan(1.85)
    }
  })

  it('still catches a glowing but imperfect release', () => {
    const s = createState(5)
    step(s, 1 / 120, startInput(), VIEW)
    s.sinceCapture = 1
    s.angle = idealAngle(s.planets[0].x, s.planets[0].y, s.planets[1].x, s.planets[1].y, s.dir, s.planets[0].orbitR) + s.dir * 0.36
    syncOrb(s)
    step(s, 1 / 120, launchInput(), VIEW)
    expect(s.phase).toBe('flight')
    let guard = 0
    while (s.phase === 'flight' && guard < 120 * 8) {
      step(s, 1 / 120, NO_INPUT, VIEW)
      guard += 1
    }
    expect(s.phase, dump(s)).not.toBe('dead')
    expect(s.hops).toBe(1)
  })

  it('loses a release that never pointed at the planet', () => {
    const s = createState(6)
    step(s, 1 / 120, startInput(), VIEW)
    s.sinceCapture = 1
    s.angle = idealAngle(s.planets[0].x, s.planets[0].y, s.planets[1].x, s.planets[1].y, s.dir, s.planets[0].orbitR) + s.dir * 1.7
    syncOrb(s)
    step(s, 1 / 120, launchInput(), VIEW)
    let guard = 0
    while (s.phase !== 'dead' && guard < 120 * 8) {
      step(s, 1 / 120, NO_INPUT, VIEW)
      guard += 1
    }
    expect(s.phase).toBe('dead')
    expect(s.death).toBe('void')
  })

  it('drops the combo after a full revolution', () => {
    const s = createState(8)
    step(s, 1 / 120, startInput(), VIEW)
    s.sinceCapture = 1
    s.orbitAccum = Math.PI * 2
    s.missedWindow = true
    s.angle = idealAngle(s.planets[0].x, s.planets[0].y, s.planets[1].x, s.planets[1].y, s.dir, s.planets[0].orbitR)
    syncOrb(s)
    step(s, 1 / 120, launchInput(), VIEW)
    let guard = 0
    while (s.hops < 1 && s.phase !== 'dead' && guard < 120 * 8) {
      step(s, 1 / 120, NO_INPUT, VIEW)
      guard += 1
    }
    expect(s.hops, dump(s)).toBe(1)
    expect(s.combo).toBe(1)
    expect(s.score).toBe(hopPoints(0, 1, true))
  })

  it('cheers a near miss on a gas rock', () => {
    const s = playPerfect(9, 2)
    const gas = s.hazards.find((h) => h.kind === 'gas')
    expect(gas).toBeTruthy()
    if (!gas) return
    s.phase = 'flight'
    s.flightTime = 0.35
    s.vx = 0
    s.vy = 0
    s.prevDist = 1e9
    s.targetIndex = s.index + 1
    const touch = gas.radius + CONFIG.orbRadius
    s.x = gas.x + touch + 14
    s.y = gas.y
    step(s, 1 / 120, NO_INPUT, VIEW)
    expect(s.death).toBeNull()
    expect(s.popups.some((p) => p.text === 'ZERO GAS!')).toBe(true)
  })

  it('keeps the first legs clear, then brings in gas and rugpulls', () => {
    const early = playPerfect(9, 1)
    expect(early.hazards.some((h) => h.kind === 'gas')).toBe(false)
    const mid = playPerfect(9, 2)
    expect(mid.hazards.some((h) => h.kind === 'gas')).toBe(true)
    expect(mid.hazards.some((h) => h.kind === 'rug')).toBe(false)
    const later = playPerfect(9, 3)
    expect(later.hazards.some((h) => h.kind === 'rug')).toBe(true)
  })
})

describe('score, rank, and sharing', () => {
  it('multiplies a perfect hop by the combo', () => {
    expect(hopPoints(0, 1, false)).toBe(120)
    expect(hopPoints(0, 2, true)).toBe(640)
    expect(hopPoints(4, 6, true)).toBe((120 + 240 + 200) * 6)
  })

  it('hands out ranks on the way to the Moon', () => {
    expect(rankFor(0).title).toBe('SPACE DUST')
    expect(rankFor(640).title).toBe('FIAT ESCAPEE')
    expect(rankFor(9000).title).toBe('COMBO COMET')
    expect(rankFor(50000).title).toBe('MOON WHALE')
  })

  it('pre-fills an X post that tags MoonPay', () => {
    const text = shareText(12400, 6, 5, 'MOON')
    expect(text).toContain('12,400')
    expect(text).toContain('@moonpay')
    expect(text).toContain('MOON')
    expect(text).toContain('https://echo10000.github.io/orbit-hopper/')
    const url = shareUrl(text)
    expect(url.startsWith('https://x.com/intent/post?text=')).toBe(true)
    expect(decodeURIComponent(url)).toContain('@moonpay')
    expect(decodeURIComponent(url)).toContain('https://echo10000.github.io/orbit-hopper/')
  })

  it('names captures like an on-ramp', () => {
    expect(captureCallout('FIAT', 'BTC', true)).toBe('ON-RAMPED!')
    expect(captureCallout('FIAT', 'BTC', false)).toBe('ON-RAMPED!')
    expect(captureCallout('BTC', 'ETH', true)).toBe('SWISH!')
    expect(captureCallout('ETH', 'SOL', false)).toBe('INSTANT SWAP!')
    expect(captureCallout('USDC', 'MOON', true)).toBe('TO THE MOON!')
    expect(captureCallout('USDC', 'MOON', false)).toBe('TO THE MOON!')
    const first = playPerfect(4, 1)
    expect(first.planets[first.index].name).toBe('BTC')
    expect(first.popups.some((p) => p.text === 'ON-RAMPED!')).toBe(true)
    const chain = playPerfect(9, 2)
    expect(chain.planets[chain.index].name).toBe('ETH')
    expect(chain.popups.some((p) => p.text === 'SWISH!')).toBe(true)
  })

  it('restarts instantly and keeps the best', () => {
    const s = playPerfect(11, 2)
    const best = s.best
    step(s, 1 / 120, { start: false, launch: false, restart: true }, VIEW)
    expect(s.phase).toBe('orbit')
    expect(s.score).toBe(0)
    expect(s.hops).toBe(0)
    expect(s.combo).toBe(1)
    expect(s.best).toBe(best)
    expect(s.planets[0].name).toBe('FIAT')
    expect(snapshot(s).planet).toBe('FIAT')
  })

  it('names the route the post asked for', () => {
    const s = createState(1)
    expect(s.planets.slice(0, 6).map((p) => p.name)).toEqual(['FIAT', 'BTC', 'ETH', 'SOL', 'USDC', 'MOON'])
    expect(CONFIG.perfectAlign).toBeGreaterThan(0.9)
  })
})
