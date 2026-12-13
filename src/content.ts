import type { DeathCause } from './types'

export interface Rank {
  min: number
  title: string
  line: string
}

export const RANKS: Rank[] = [
  { min: 50000, title: 'MOON WHALE', line: 'Gravity works for you now.' },
  { min: 28000, title: 'LUNAR LEGEND', line: 'The Moon knows your name.' },
  { min: 16000, title: 'SWISH LORD', line: 'Perfect releases only.' },
  { min: 9000, title: 'COMBO COMET', line: 'The chain stayed lit.' },
  { min: 4000, title: 'GAS DODGER', line: "Fees couldn't lock on." },
  { min: 1500, title: 'CHAIN HOPPER', line: 'One orbit, then gone.' },
  { min: 400, title: 'FIAT ESCAPEE', line: 'Off the first rock.' },
  { min: 0, title: 'SPACE DUST', line: 'Tap when it glows.' },
]

export function rankFor(score: number): Rank {
  for (const rank of RANKS) {
    if (score >= rank.min) return rank
  }
  return RANKS[RANKS.length - 1]
}

export function deathCopy(cause: DeathCause | null): { title: string; line: string } {
  if (cause === 'gas') return { title: "GAS FEE'D", line: 'A fee rock found the hull.' }
  if (cause === 'rug') return { title: 'RUGGED', line: 'That well had other plans.' }
  return { title: 'LOST IN THE VOID', line: 'The next planet never caught you.' }
}

export const PLAY_URL = 'https://echo10000.github.io/orbit-hopper/'

export function shareText(score: number, hops: number, combo: number, planet: string): string {
  const hopWord = hops === 1 ? 'hop' : 'hops'
  return `I scored ${score.toLocaleString('en-US')} in Orbit Hopper — ${hops} ${hopWord}, x${combo} combo, last seen at ${planet}. @moonpay ${PLAY_URL}`
}

/** One floating line for a clean capture. Special hops keep a single callout. */
export function captureCallout(from: string, to: string, perfect: boolean): string {
  if (to === 'MOON') return 'TO THE MOON!'
  if (from === 'FIAT' && to === 'BTC') return 'ON-RAMPED!'
  if (perfect) return 'SWISH!'
  return 'INSTANT SWAP!'
}

export function shareUrl(text: string): string {
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}`
}

export function hopPoints(hopIndex: number, combo: number, perfect: boolean): number {
  const base = 120 + hopIndex * 60
  const bonus = perfect ? 200 : 0
  return (base + bonus) * combo
}

export interface BodySpec {
  name: string
  subtitle: string
  radius: number
  palette: string[]
  glow: string
  accent: string
  moon?: boolean
}

const BODY = ['#120418', '#3B0764', '#6D28D9', '#A855F7', '#E879F9']

function world(name: string, subtitle: string, radius: number, filament: string, glow = '#A855F7'): BodySpec {
  return {
    name,
    subtitle,
    radius,
    palette: ['#120418', '#3B0764', '#5B21B6', filament, '#E879F9'],
    glow,
    accent: filament,
  }
}

export const ROUTE = ['FIAT', 'BTC', 'ETH', 'SOL', 'USDC', 'MOON']

const NAMED: BodySpec[] = [
  {
    name: 'FIAT',
    subtitle: 'LAUNCH',
    radius: 118,
    palette: [...BODY],
    glow: '#A855F7',
    accent: '#E879F9',
  },
  world('BTC', 'BITCOIN', 104, '#FBBF24', '#7D00FF'),
  world('ETH', 'ETHER', 98, '#C7D2FE', '#8B5CF6'),
  world('SOL', 'SOLANA', 92, '#5EEAD4', '#A855F7'),
  world('USDC', 'DOLLAR', 96, '#7DD3FC', '#7D00FF'),
  {
    name: 'MOON',
    subtitle: 'ARRIVAL',
    radius: 136,
    palette: ['#1E1033', '#5B2A86', '#C4B5FD', '#F5F3FF', '#E879F9'],
    glow: '#C4B5FD',
    accent: '#F5F3FF',
    moon: true,
  },
]

const DEEP_NAMES = [
  'KEPLER',
  'VEGA',
  'ION',
  'PULSAR',
  'QUASAR',
  'HALO',
  'RIFT',
  'APEX',
  'ZENITH',
  'NOVA',
  'DRIFT',
  'CIPHER',
  'ECLIPSE',
  'ASTRA',
  'PRISM',
  'HELIX',
  'VORTEX',
  'LUMEN',
  'NYX',
  'AURORA',
  'JUNO',
  'VESPER',
  'NIMBUS',
  'CORONA',
]

const FILAMENTS = ['#F0ABFC', '#FBBF24', '#C7D2FE', '#5EEAD4', '#7DD3FC', '#F9A8D4', '#DDD6FE']

export function specFor(index: number): BodySpec {
  if (index < NAMED.length) return NAMED[index]
  const n = index - NAMED.length
  const name = DEEP_NAMES[n % DEEP_NAMES.length]
  const radius = 78 + ((index * 47) % 38)
  const filament = FILAMENTS[index % FILAMENTS.length]
  return world(name, 'DEEP', radius, filament, index % 2 === 0 ? '#7D00FF' : '#A855F7')
}
