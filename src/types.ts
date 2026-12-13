export type Phase = 'title' | 'orbit' | 'flight' | 'hitstop' | 'settle' | 'dead'

export type DeathCause = 'void' | 'gas' | 'rug'

export interface Planet {
  index: number
  name: string
  subtitle: string
  x: number
  y: number
  radius: number
  orbitR: number
  palette: string[]
  glow: string
  accent: string
  moon: boolean
  spin: number
  spinDir: number
}

export interface Shard {
  x: number
  y: number
  taken: boolean
  phase: number
}

export interface Hazard {
  kind: 'gas' | 'rug'
  x: number
  y: number
  planetIndex: number
  angle: number
  orbitR: number
  omega: number
  radius: number
  grazed?: boolean
}

export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  size: number
  color: string
  kind: 'spark' | 'ring'
}

export interface Popup {
  x: number
  y: number
  text: string
  life: number
  max: number
  color: string
  size: number
  slot: number
}

export interface Point {
  x: number
  y: number
}

export interface State {
  phase: Phase
  time: number
  seed: number
  rng: () => number
  planets: Planet[]
  heading: number
  cursorX: number
  cursorY: number
  index: number
  targetIndex: number
  x: number
  y: number
  vx: number
  vy: number
  angle: number
  omega: number
  omegaTarget: number
  dir: 1 | -1
  orbitAccum: number
  sinceCapture: number
  flightTime: number
  prevDist: number
  assist: number
  perfect: boolean
  pendingQuick: boolean
  alignment: number
  aimX: number
  aimY: number
  armed: boolean
  missedWindow: boolean
  combo: number
  score: number
  best: number
  bestAtStart: number
  hops: number
  shards: Shard[]
  hazards: Hazard[]
  particles: Particle[]
  popups: Popup[]
  trail: Point[]
  shake: number
  flash: number
  zoomKick: number
  zoom: number
  zoomV: number
  camX: number
  camY: number
  camVX: number
  camVY: number
  hitstopLeft: number
  settleT: number
  settleFrom: number
  death: DeathCause | null
  deathAge: number
}

export interface Input {
  start: boolean
  launch: boolean
  restart: boolean
}

export interface Viewport {
  w: number
  h: number
}

export type GameEvent =
  | { type: 'launch' }
  | { type: 'capture'; combo: number; perfect: boolean }
  | { type: 'shard'; points: number }
  | { type: 'die'; cause: DeathCause }
  | { type: 'start' }
  | { type: 'arm' }

export interface Snapshot {
  phase: Phase
  alignment: number
  sinceCapture: number
  orbitAccum: number
  timeUntil: number
  flightTime: number
  combo: number
  score: number
  best: number
  hops: number
  planet: string
  next: string
  death: DeathCause | null
  x: number
  y: number
}
