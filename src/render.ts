import { TAU, rgba } from './math'
import type { Planet, State } from './types'

interface Star {
  x: number
  y: number
  r: number
  phase: number
  speed: number
  parallax: number
  color: string
  flare: boolean
}

export class Starfield {
  private stars: Star[] = []
  private w = 0
  private h = 0

  resize(w: number, h: number): void {
    if (Math.abs(w - this.w) < 40 && Math.abs(h - this.h) < 40 && this.stars.length) return
    this.w = w
    this.h = h
    const colors = ['#FFFFFF', '#E9D5FF', '#C4B5FD', '#F5D0FE', '#FDE68A']
    const layers = [
      { n: 90, parallax: 0.12, r: 0.7, flare: false },
      { n: 48, parallax: 0.28, r: 1.15, flare: false },
      { n: 22, parallax: 0.48, r: 1.7, flare: true },
    ]
    const next: Star[] = []
    let seed = 1337
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return (seed & 2147483647) / 2147483647
    }
    for (const layer of layers) {
      for (let i = 0; i < layer.n; i++) {
        next.push({
          x: rand() * w,
          y: rand() * h,
          r: layer.r * (0.55 + rand() * 0.8),
          phase: rand() * TAU,
          speed: 0.6 + rand() * 1.8,
          parallax: layer.parallax,
          color: colors[Math.floor(rand() * colors.length)],
          flare: layer.flare && rand() > 0.72,
        })
      }
    }
    this.stars = next
  }

  draw(ctx: CanvasRenderingContext2D, camX: number, camY: number, time: number, w: number, h: number): void {
    this.resize(w, h)
    for (const star of this.stars) {
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * star.speed + star.phase))
      let x = (star.x - camX * star.parallax) % w
      let y = (star.y - camY * star.parallax) % h
      if (x < 0) x += w
      if (y < 0) y += h
      ctx.globalAlpha = tw
      ctx.fillStyle = star.color
      ctx.beginPath()
      ctx.arc(x, y, star.r, 0, TAU)
      ctx.fill()
      if (star.flare) {
        ctx.globalAlpha = tw * 0.45
        ctx.strokeStyle = star.color
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(x - star.r * 3.2, y)
        ctx.lineTo(x + star.r * 3.2, y)
        ctx.moveTo(x, y - star.r * 3.2)
        ctx.lineTo(x, y + star.r * 3.2)
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
  }
}

function inView(s: State, x: number, y: number, margin: number, w: number, h: number): boolean {
  const dx = Math.abs((x - s.camX) * s.zoom)
  const dy = Math.abs((y - s.camY) * s.zoom)
  return dx < w / 2 + margin && dy < h / 2 + margin
}

function drawNebula(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, rgba(color, alpha))
  g.addColorStop(0.45, rgba(color, alpha * 0.35))
  g.addColorStop(1, rgba(color, 0))
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
}

function drawBands(ctx: CanvasRenderingContext2D, planet: Planet, time: number): void {
  const { x, y, radius: r, palette, spin, spinDir } = planet
  const bands = 5
  for (let i = 0; i < bands; i++) {
    const y0 = y - r + ((i + 0.35) * 2 * r) / bands
    const color = palette[Math.min(palette.length - 1, 2 + (i % 2))]
    const accent = i === 2 ? palette[3] : color
    ctx.beginPath()
    const amp = r * (0.045 + (i % 3) * 0.012)
    for (let px = -r - 4; px <= r + 4; px += 8) {
      const u = px / r
      const wave =
        Math.sin(u * 2.4 + time * spin * spinDir + i * 1.3) * amp +
        Math.sin(u * 1.1 - time * spin * 0.65 * spinDir + i) * amp * 0.55
      const py = y0 + wave
      if (px === -r - 4) ctx.moveTo(x + px, py)
      else ctx.lineTo(x + px, py)
    }
    ctx.strokeStyle = rgba(accent, i === 2 ? 0.72 : 0.4)
    ctx.lineWidth = r * (i === 2 ? 0.2 : 0.14)
    ctx.stroke()
  }
}

function drawPlanet(ctx: CanvasRenderingContext2D, planet: Planet, time: number): void {
  const { x, y, radius: r } = planet
  const bloom = ctx.createRadialGradient(x, y, r * 0.7, x, y, r * 2.75)
  bloom.addColorStop(0, rgba(planet.glow, 0.55))
  bloom.addColorStop(0.4, rgba(planet.glow, 0.16))
  bloom.addColorStop(1, rgba(planet.glow, 0))
  ctx.fillStyle = bloom
  ctx.beginPath()
  ctx.arc(x, y, r * 2.75, 0, TAU)
  ctx.fill()

  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.clip()

  const body = ctx.createRadialGradient(x - r * 0.32, y - r * 0.38, r * 0.08, x, y, r * 1.05)
  body.addColorStop(0, '#F3E8FF')
  body.addColorStop(0.18, planet.palette[4])
  body.addColorStop(0.48, planet.palette[2])
  body.addColorStop(0.78, planet.palette[1])
  body.addColorStop(1, planet.palette[0])
  ctx.fillStyle = body
  ctx.fillRect(x - r, y - r, r * 2, r * 2)

  drawBands(ctx, planet, time)

  if (planet.moon) {
    ctx.fillStyle = 'rgba(30, 16, 48, 0.28)'
    const craters: [number, number, number][] = [
      [-0.22, -0.08, 0.18],
      [0.28, 0.16, 0.12],
      [0.05, 0.32, 0.09],
      [-0.3, 0.22, 0.07],
    ]
    for (const [cx, cy, cr] of craters) {
      ctx.beginPath()
      ctx.ellipse(x + cx * r, y + cy * r, cr * r, cr * r * 0.82, 0.4, 0, TAU)
      ctx.fill()
    }
  }

  const shade = ctx.createRadialGradient(x - r * 0.15, y - r * 0.2, r * 0.2, x + r * 0.1, y + r * 0.15, r * 1.05)
  shade.addColorStop(0, 'rgba(0,0,0,0)')
  shade.addColorStop(0.62, 'rgba(0,0,0,0.04)')
  shade.addColorStop(1, 'rgba(8, 2, 18, 0.55)')
  ctx.fillStyle = shade
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
  ctx.restore()

  ctx.beginPath()
  ctx.arc(x, y, r + 1, 0, TAU)
  ctx.strokeStyle = rgba(planet.palette[4], 0.85)
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(x, y, r + 7, 0, TAU)
  ctx.strokeStyle = rgba(planet.glow, 0.28)
  ctx.lineWidth = 8
  ctx.stroke()

  if (planet.moon) drawCrescentHighlight(ctx, x, y, r, 0.5)

  const spec = ctx.createRadialGradient(x - r * 0.36, y - r * 0.42, 0, x - r * 0.28, y - r * 0.34, r * 0.62)
  spec.addColorStop(0, 'rgba(255,255,255,0.9)')
  spec.addColorStop(0.22, 'rgba(255,255,255,0.28)')
  spec.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = spec
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
}

function drawOrbitRing(ctx: CanvasRenderingContext2D, planet: Planet, s: State, isNext: boolean): void {
  const pulse = 0.22 + 0.12 * Math.sin(s.time * 2.2 + planet.index)
  let alpha = isNext ? pulse + 0.12 : 0.16
  if (isNext && (s.phase === 'orbit' || s.phase === 'title')) {
    alpha = 0.22 + Math.max(0, s.alignment) * 0.7
  } else if (isNext && s.phase === 'flight') {
    alpha = 0.5 + 0.18 * Math.sin(s.time * 5)
  }
  ctx.beginPath()
  ctx.arc(planet.x, planet.y, planet.orbitR, 0, TAU)
  ctx.setLineDash([2, 9])
  ctx.lineWidth = isNext ? 2 : 1.25
  ctx.strokeStyle = rgba(isNext ? '#F5D0FE' : planet.glow, alpha)
  ctx.stroke()
  ctx.setLineDash([])
}

function drawShard(ctx: CanvasRenderingContext2D, x: number, y: number, phase: number, time: number): void {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, 22)
  glow.addColorStop(0, 'rgba(245, 208, 254, 0.9)')
  glow.addColorStop(1, 'rgba(168, 85, 247, 0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(x, y, 22, 0, TAU)
  ctx.fill()
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(time * 1.6 + phase)
  ctx.beginPath()
  ctx.moveTo(0, -11)
  ctx.lineTo(6, 0)
  ctx.lineTo(0, 11)
  ctx.lineTo(-6, 0)
  ctx.closePath()
  const g = ctx.createLinearGradient(0, -11, 0, 11)
  g.addColorStop(0, '#FFFFFF')
  g.addColorStop(0.5, '#E879F9')
  g.addColorStop(1, '#7D00FF')
  ctx.fillStyle = g
  ctx.fill()
  ctx.restore()
}

function drawGas(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, time: number, seed: number): void {
  const glow = ctx.createRadialGradient(x, y, radius * 0.2, x, y, radius * 2.3)
  glow.addColorStop(0, 'rgba(251, 146, 60, 0.45)')
  glow.addColorStop(1, 'rgba(239, 68, 68, 0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(x, y, radius * 2.3, 0, TAU)
  ctx.fill()

  ctx.beginPath()
  const steps = 11
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * TAU
    const wob = 1 + 0.16 * Math.sin(a * 3 + time * 2.2 + seed)
    const px = x + Math.cos(a) * radius * wob
    const py = y + Math.sin(a) * radius * wob * (0.86 + 0.08 * Math.sin(seed))
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  const g = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, 2, x, y, radius)
  g.addColorStop(0, '#FDE68A')
  g.addColorStop(0.45, '#F97316')
  g.addColorStop(1, '#9A3412')
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = 'rgba(254, 243, 199, 0.8)'
  ctx.lineWidth = 1.25
  ctx.stroke()
}

function drawRug(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, time: number): void {
  const pulse = 0.82 + 0.18 * Math.sin(time * 4.2)
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 3.4 * pulse)
  glow.addColorStop(0, 'rgba(127, 29, 29, 0.15)')
  glow.addColorStop(0.5, 'rgba(244, 63, 94, 0.22)')
  glow.addColorStop(1, 'rgba(244, 63, 94, 0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(x, y, radius * 3.4 * pulse, 0, TAU)
  ctx.fill()

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(time * 1.4)
  ctx.strokeStyle = 'rgba(251, 113, 133, 0.85)'
  ctx.lineWidth = 1.6
  for (let arm = 0; arm < 3; arm++) {
    ctx.beginPath()
    for (let k = 0; k < 18; k++) {
      const a = arm * (TAU / 3) + k * 0.28
      const rad = 4 + k * 1.7 * pulse
      const px = Math.cos(a) * rad
      const py = Math.sin(a) * rad
      if (k === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.stroke()
  }
  ctx.restore()

  ctx.beginPath()
  ctx.arc(x, y, radius * pulse, 0, TAU)
  ctx.strokeStyle = `rgba(254, 202, 202, ${0.45 + 0.35 * pulse})`
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x, y, radius * 0.42, 0, TAU)
  ctx.fillStyle = 'rgba(6, 4, 15, 0.92)'
  ctx.fill()
}

function drawTrail(ctx: CanvasRenderingContext2D, s: State): void {
  const pts = s.trail
  if (pts.length < 2) return
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < pts.length; i++) {
      const t = i / (pts.length - 1)
      ctx.beginPath()
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y)
      ctx.lineTo(pts[i].x, pts[i].y)
      if (pass === 0) {
        ctx.strokeStyle = `rgba(125, 0, 255, ${t * t * 0.35})`
        ctx.lineWidth = 11 * t
      } else {
        ctx.strokeStyle = `rgba(250, 232, 255, ${t * t * 0.9})`
        ctx.lineWidth = Math.max(0.6, 2.4 * t)
      }
      ctx.stroke()
    }
  }
  ctx.restore()
}

function drawAim(ctx: CanvasRenderingContext2D, s: State): void {
  if (s.phase !== 'orbit' && s.phase !== 'title') return
  const hot = Math.max(0, s.alignment)
  const count = 8
  for (let i = 1; i <= count; i++) {
    const d = 14 + i * 15
    const x = s.x + s.aimX * d
    const y = s.y + s.aimY * d
    const fade = 1 - i / (count + 1.2)
    const a = fade * (0.22 + hot * 0.78)
    const rad = (hot > 0.92 ? 3.3 : 2.15) * (0.45 + fade * 0.7)
    ctx.beginPath()
    ctx.arc(x, y, rad, 0, TAU)
    ctx.fillStyle = hot > 0.92 ? `rgba(255,255,255,${a})` : `rgba(232, 121, 249, ${a})`
    ctx.fill()
  }
}

function drawOrb(ctx: CanvasRenderingContext2D, s: State): void {
  if (s.phase === 'dead' && s.deathAge > 0.05) return
  const hot = s.phase === 'orbit' || s.phase === 'title' ? Math.max(0, s.alignment) : 0
  const pulse = hot > 0.88 ? 1 + Math.sin(s.time * 14) * 0.07 * Math.min(1, (hot - 0.88) / 0.1) : 1
  const r = 10 * pulse
  const glowR = hot > 0.9 ? 36 : 26
  const glow = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, glowR)
  glow.addColorStop(0, 'rgba(255,255,255,0.95)')
  glow.addColorStop(0.25, 'rgba(232, 121, 249, 0.85)')
  glow.addColorStop(1, 'rgba(125, 0, 255, 0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(s.x, s.y, glowR, 0, TAU)
  ctx.fill()

  const body = ctx.createRadialGradient(s.x - r * 0.35, s.y - r * 0.4, r * 0.1, s.x, s.y, r)
  body.addColorStop(0, '#FFFFFF')
  body.addColorStop(0.35, '#E879F9')
  body.addColorStop(0.72, '#A855F7')
  body.addColorStop(1, '#5B21B6')
  ctx.fillStyle = body
  ctx.beginPath()
  ctx.arc(s.x, s.y, r, 0, TAU)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineWidth = 1.25
  ctx.stroke()
  drawCrescentHighlight(ctx, s.x, s.y, r, 0.92)
}

function drawCrescentHighlight(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number): void {
  ctx.save()
  ctx.translate(x - r * 0.02, y - r * 0.06)
  ctx.rotate(-0.72)
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.62, -2.4, -0.2)
  ctx.strokeStyle = `rgba(255, 250, 255, ${alpha})`
  ctx.lineWidth = Math.max(1.15, r * 0.045)
  ctx.lineCap = 'round'
  ctx.shadowColor = '#7D00FF'
  ctx.shadowBlur = Math.max(5, r * 0.28)
  ctx.stroke()
  ctx.restore()
}

function drawParticles(ctx: CanvasRenderingContext2D, s: State): void {
  for (const p of s.particles) {
    const t = p.life / p.max
    const alpha = 1 - t
    if (p.kind === 'ring') {
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size + t * 70, 0, TAU)
      ctx.strokeStyle = `rgba(245, 208, 254, ${alpha * 0.8})`
      ctx.lineWidth = 2.5 * (1 - t)
      ctx.stroke()
      continue
    }
    ctx.globalAlpha = alpha
    ctx.fillStyle = p.color
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.size * (1 - t * 0.4), 0, TAU)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

function drawSaucer(ctx: CanvasRenderingContext2D, time: number): void {
  const x = 250 + Math.sin(time * 0.18) * 36
  const y = -250 + Math.cos(time * 0.12) * 16
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = 'rgba(226, 232, 240, 0.9)'
  ctx.beginPath()
  ctx.ellipse(0, 0, 16, 5, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = 'rgba(196, 181, 253, 0.95)'
  ctx.beginPath()
  ctx.ellipse(0, -3, 7, 5, 0, Math.PI, 0)
  ctx.fill()
  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath()
  ctx.arc(-2, -4, 1.3, 0, TAU)
  ctx.fill()
  ctx.restore()
}

function project(s: State, x: number, y: number, w: number, h: number, shx: number, shy: number): { x: number; y: number } {
  return {
    x: (x - s.camX) * s.zoom + w / 2 + shx,
    y: (y - s.camY) * s.zoom + h / 2 + shy,
  }
}

function drawLabels(ctx: CanvasRenderingContext2D, s: State, w: number, h: number, shx: number, shy: number): void {
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.65)'
  ctx.shadowBlur = 8
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (s.phase !== 'title') for (const planet of s.planets) {
    if (!inView(s, planet.x, planet.y, 80, w, h)) continue
    const p = project(s, planet.x, planet.y + planet.radius + 18, w, h, shx, shy)
    ctx.font = '600 12px Outfit, ui-sans-serif, sans-serif'
    ctx.letterSpacing = '0.16em'
    ctx.fillStyle = 'rgba(255,255,255,0.92)'
    ctx.fillText(planet.name, p.x, p.y)
    ctx.font = '500 10px Outfit, ui-sans-serif, sans-serif'
    ctx.letterSpacing = '0.2em'
    ctx.fillStyle = 'rgba(255,255,255,0.48)'
    ctx.fillText(planet.subtitle, p.x, p.y + 14)
  }
  for (const hazard of s.hazards) {
    if (!inView(s, hazard.x, hazard.y, 40, w, h)) continue
    const p = project(s, hazard.x, hazard.y + hazard.radius + 12, w, h, shx, shy)
    ctx.font = '700 10px Outfit, ui-sans-serif, sans-serif'
    ctx.letterSpacing = '0.14em'
    ctx.fillStyle = hazard.kind === 'gas' ? 'rgba(254, 215, 170, 0.9)' : 'rgba(254, 205, 211, 0.92)'
    ctx.fillText(hazard.kind === 'gas' ? 'GAS' : 'RUG', p.x, p.y)
  }
  for (const popup of s.popups) {
    const t = popup.life / popup.max
    const alpha = t < 0.12 ? t / 0.12 : 1 - (t - 0.12) / 0.88
    const rise = t * 28
    const scale = t < 0.1 ? 0.7 + (t / 0.1) * 0.38 : 1
    const p = project(s, popup.x, popup.y, w, h, shx, shy)
    p.y -= rise + popup.slot * 48
    ctx.save()
    ctx.translate(p.x, p.y)
    ctx.scale(scale, scale)
    ctx.globalAlpha = Math.max(0, alpha)
    ctx.font = `800 ${popup.size}px Syne, Outfit, sans-serif`
    ctx.letterSpacing = '0.06em'
    ctx.lineWidth = 5
    ctx.strokeStyle = 'rgba(6, 4, 15, 0.72)'
    ctx.shadowColor = 'rgba(125, 0, 255, 0.85)'
    ctx.shadowBlur = 16
    ctx.strokeText(popup.text, 0, 0)
    ctx.fillStyle = popup.color
    ctx.fillText(popup.text, 0, 0)
    ctx.restore()
  }
  ctx.restore()
}

export function render(
  ctx: CanvasRenderingContext2D,
  s: State,
  w: number,
  h: number,
  stars: Starfield,
  dpr: number,
  reduced: boolean,
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = '#06040F'
  ctx.fillRect(0, 0, w, h)

  stars.draw(ctx, s.camX, s.camY, s.time, w, h)

  const mag = reduced || s.shake < 0.25 ? 0 : s.shake
  const shx = Math.sin(s.time * 73) * mag
  const shy = Math.cos(s.time * 91) * mag

  ctx.save()
  ctx.translate(w / 2 + shx, h / 2 + shy)
  ctx.scale(s.zoom, s.zoom)
  ctx.translate(-s.camX, -s.camY)

  drawNebula(ctx, 40, -30, 420, '#5B21B6', 0.22)
  drawNebula(ctx, 620, -180, 360, '#7D00FF', 0.16)
  drawNebula(ctx, 180, 280, 300, '#A855F7', 0.1)
  if (s.phase !== 'title') drawSaucer(ctx, s.time)

  for (const planet of s.planets) {
    if (!inView(s, planet.x, planet.y, 220, w, h)) continue
    const isNext = planet.index === s.index + 1 && s.phase !== 'dead'
    drawOrbitRing(ctx, planet, s, isNext)
  }

  for (const shard of s.shards) {
    if (shard.taken) continue
    if (!inView(s, shard.x, shard.y, 30, w, h)) continue
    drawShard(ctx, shard.x, shard.y, shard.phase, s.time)
  }

  for (const hazard of s.hazards) {
    if (!inView(s, hazard.x, hazard.y, 40, w, h)) continue
    if (hazard.kind === 'gas') drawGas(ctx, hazard.x, hazard.y, hazard.radius, s.time, hazard.angle)
    else drawRug(ctx, hazard.x, hazard.y, hazard.radius, s.time)
  }

  for (const planet of s.planets) {
    if (!inView(s, planet.x, planet.y, planet.radius + 40, w, h)) continue
    drawPlanet(ctx, planet, s.time)
  }

  drawTrail(ctx, s)
  drawAim(ctx, s)
  drawOrb(ctx, s)
  drawParticles(ctx, s)
  ctx.restore()

  drawLabels(ctx, s, w, h, shx, shy)

  if (s.flash > 0.02) {
    ctx.fillStyle = `rgba(243, 232, 255, ${s.flash * 0.28})`
    ctx.fillRect(0, 0, w, h)
  }
}
