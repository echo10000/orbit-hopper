import { specFor } from './content'
import type { Planet } from './types'

export interface ChainCursor {
  planets: Planet[]
  heading: number
  x: number
  y: number
}

function makePlanet(index: number, x: number, y: number): Planet {
  const spec = specFor(index)
  return {
    index,
    name: spec.name,
    subtitle: spec.subtitle,
    x,
    y,
    radius: spec.radius,
    orbitR: spec.radius + 58,
    palette: spec.palette,
    glow: spec.glow,
    accent: spec.accent,
    moon: Boolean(spec.moon),
    spin: 0.42 + (index % 4) * 0.11,
    spinDir: index % 2 === 0 ? 1 : -1,
  }
}

/** Fixed constellation. The first six worlds are the named route; the rest escalate. */
export function growChain(cursor: ChainCursor, count: number): void {
  for (let n = 0; n < count; n++) {
    const i = cursor.planets.length
    cursor.planets.push(makePlanet(i, cursor.x, cursor.y))
    const dist = 528 + (i % 3) * 36
    cursor.heading += i % 2 === 0 ? 0.4 : -0.3
    cursor.x += Math.cos(cursor.heading) * dist
    cursor.y += Math.sin(cursor.heading) * dist
  }
}

export function createChain(): ChainCursor {
  const cursor: ChainCursor = { planets: [], heading: -0.18, x: 0, y: 0 }
  growChain(cursor, 8)
  return cursor
}
