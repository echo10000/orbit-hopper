export class AudioBus {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  muted = false

  constructor(muted = false) {
    this.muted = muted
  }

  unlock(): void {
    try {
      if (!this.ctx) {
        const ctx = new AudioContext()
        const master = ctx.createGain()
        master.gain.value = this.muted ? 0 : 0.32
        master.connect(ctx.destination)
        this.ctx = ctx
        this.master = master
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume()
    } catch {
      /* audio is optional juice */
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    if (this.master) this.master.gain.value = muted ? 0 : 0.32
  }

  private env(duration: number, peak: number, attack = 0.012): { gain: GainNode; t: number } | null {
    if (!this.ctx || !this.master) return null
    const t = this.ctx.currentTime
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), t + attack)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    gain.connect(this.master)
    return { gain, t }
  }

  whoosh(): void {
    this.unlock()
    const ctx = this.ctx
    const shaped = this.env(0.28, 0.22, 0.01)
    if (!ctx || !shaped) return
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(620, shaped.t)
    osc.frequency.exponentialRampToValueAtTime(140, shaped.t + 0.26)
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(400, shaped.t)
    filter.frequency.exponentialRampToValueAtTime(1800, shaped.t + 0.18)
    filter.Q.value = 0.7
    osc.connect(filter)
    filter.connect(shaped.gain)
    osc.start(shaped.t)
    osc.stop(shaped.t + 0.3)
    this.noise(0.18, 0.08, 900)
  }

  chime(combo: number): void {
    this.unlock()
    const ctx = this.ctx
    if (!ctx || !this.master) return
    const base = 523.25 * Math.pow(1.04, Math.min(10, Math.max(0, combo - 1)))
    const ratios = [1, 5 / 4, 3 / 2, 2]
    ratios.forEach((ratio, i) => {
      const osc = ctx.createOscillator()
      osc.type = i === 0 ? 'triangle' : 'sine'
      const t = ctx.currentTime + i * 0.048
      osc.frequency.setValueAtTime(base * ratio, t)
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(i === 0 ? 0.16 : 0.07, t + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48)
      osc.connect(gain)
      gain.connect(this.master!)
      osc.start(t)
      osc.stop(t + 0.5)
    })
  }

  ping(): void {
    this.unlock()
    const ctx = this.ctx
    const shaped = this.env(0.16, 0.14, 0.005)
    if (!ctx || !shaped) return
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(1320, shaped.t)
    osc.frequency.exponentialRampToValueAtTime(1760, shaped.t + 0.08)
    osc.connect(shaped.gain)
    osc.start(shaped.t)
    osc.stop(shaped.t + 0.18)
  }

  tick(): void {
    this.unlock()
    const ctx = this.ctx
    const shaped = this.env(0.06, 0.05, 0.004)
    if (!ctx || !shaped) return
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = 1680
    osc.connect(shaped.gain)
    osc.start(shaped.t)
    osc.stop(shaped.t + 0.07)
  }

  thud(): void {
    this.unlock()
    const ctx = this.ctx
    const shaped = this.env(0.4, 0.28, 0.008)
    if (!ctx || !shaped) return
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(110, shaped.t)
    osc.frequency.exponentialRampToValueAtTime(38, shaped.t + 0.36)
    osc.connect(shaped.gain)
    osc.start(shaped.t)
    osc.stop(shaped.t + 0.42)
    this.noise(0.22, 0.16, 240)
  }

  private noise(duration: number, peak: number, freq: number): void {
    const ctx = this.ctx
    const shaped = this.env(duration, peak, 0.005)
    if (!ctx || !shaped) return
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration))
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = freq
    src.connect(filter)
    filter.connect(shaped.gain)
    src.start(shaped.t)
    src.stop(shaped.t + duration)
  }
}
