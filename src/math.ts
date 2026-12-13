export const TAU = Math.PI * 2

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function smoothstep(t: number): number {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}

export function wrap(d: number): number {
  d %= TAU
  if (d < 0) d += TAU
  return d
}

/** Positive angle to travel from `from` toward `to` in the given orbit direction. */
export function forwardDelta(from: number, to: number, dir: 1 | -1): number {
  return wrap((to - from) * dir)
}

export function tangent(angle: number, dir: 1 | -1): { x: number; y: number } {
  if (dir === 1) return { x: -Math.sin(angle), y: Math.cos(angle) }
  return { x: Math.sin(angle), y: -Math.cos(angle) }
}

/**
 * Orbit angle where the tangent from the orb passes through the target.
 * The radius meets that tangent at a right angle, so the center, the orb,
 * and the target form a right triangle.
 */
export function idealAngle(
  originX: number,
  originY: number,
  targetX: number,
  targetY: number,
  dir: 1 | -1,
  orbitR: number,
): number {
  const dx = targetX - originX
  const dy = targetY - originY
  const dist = Math.hypot(dx, dy) || 1
  const beta = Math.atan2(dy, dx)
  const gamma = Math.acos(clamp(orbitR / dist, -1, 1))
  return dir === 1 ? beta - gamma : beta + gamma
}

export function rgba(hex: string, a: number): string {
  const n = Number.parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function spring(
  pos: number,
  vel: number,
  target: number,
  dt: number,
  freq: number,
  zeta: number,
): { pos: number; vel: number } {
  const accel = (target - pos) * freq * freq - vel * (2 * zeta * freq)
  const nextVel = vel + accel * dt
  return { pos: pos + nextVel * dt, vel: nextVel }
}
