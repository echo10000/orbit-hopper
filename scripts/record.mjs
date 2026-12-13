import { chromium } from 'playwright'
import { mkdir, writeFile, stat } from 'node:fs/promises'
import { spawn } from 'node:child_process'

const artifacts = '/opt/cursor/artifacts'
const videoDir = '/tmp/orbit-video'
await mkdir(artifacts, { recursive: true })
await mkdir(videoDir, { recursive: true })

const errors = []
const browser = await chromium.launch()
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 2,
  recordVideo: { dir: videoDir, size: { width: 1280, height: 720 } },
})
const page = await context.newPage()
page.on('pageerror', (err) => errors.push(err.message))
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})

async function shoot(name) {
  const client = await page.context().newCDPSession(page)
  const { data } = await client.send('Page.captureScreenshot', { format: 'png' })
  await client.detach()
  const path = `${artifacts}/${name}.png`
  await writeFile(path, Buffer.from(data, 'base64'))
  const info = await stat(path)
  console.log('shot', path, info.size)
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'inherit' })
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))))
  })
}

const clock = Date.now()
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' })
await page.evaluate(() => document.fonts.ready)
await page.waitForFunction(() => window.__ORBIT__.snapshot().phase === 'title', { timeout: 6000 })
const badge = (await page.locator('.moon-badge').innerText()).replace(/\s+/g, ' ').trim()
const subtitle = (await page.locator('.badge-sub').innerText()).replace(/\s+/g, ' ').trim()
if (!badge.includes('MADE FOR @MOONPAY')) throw new Error(`badge: ${badge}`)
if (subtitle !== 'FIAT → CRYPTO → MOON') throw new Error(`subtitle: ${subtitle}`)
await page.waitForTimeout(250)
await shoot('orbit-hopper-title')
await page.waitForTimeout(1450)
await page.mouse.click(640, 220)

let hudShot = false
let died = null
let reachedMoon = false
const playUntil = clock + 18500

while (Date.now() < playUntil && !died && !reachedMoon) {
  const launched = await page.evaluate(() => new Promise((resolve) => {
    const started = performance.now()
    const tick = () => {
      const s = window.__ORBIT__.snapshot()
      if (s.phase === 'dead') {
        resolve(s)
        return
      }
      if (performance.now() - started > 4500) {
        resolve(s)
        return
      }
      if (s.phase === 'orbit' && s.sinceCapture > 0.3 && s.timeUntil > 0 && s.timeUntil < 0.04) {
        window.__ORBIT__.launch()
        resolve({ ...s, launched: true })
        return
      }
      requestAnimationFrame(tick)
    }
    tick()
  }))
  if (launched.phase === 'dead') {
    died = launched
    break
  }
  console.log('hop', launched.planet, '->', launched.next, 'combo', launched.combo, 'score', launched.score)
  const mid = await page.evaluate(() => new Promise((resolve) => {
    const started = performance.now()
    const tick = () => {
      const s = window.__ORBIT__.snapshot()
      if (s.phase === 'dead' || performance.now() - started > 2500) {
        resolve(s)
        return
      }
      if (s.phase === 'flight' && s.flightTime > 0.42) {
        resolve(s)
        return
      }
      if (s.phase === 'hitstop' || s.phase === 'settle' || (s.phase === 'orbit' && s.sinceCapture > 0.05 && s.sinceCapture < 0.4)) {
        resolve(s)
        return
      }
      requestAnimationFrame(tick)
    }
    tick()
  }))
  if (mid.phase === 'dead') {
    died = mid
    break
  }
  await page.waitForFunction(() => {
    const s = window.__ORBIT__.snapshot()
    return s.phase === 'dead' || s.phase === 'hitstop' || s.phase === 'settle' || (s.phase === 'orbit' && s.sinceCapture > 0.05)
  })
  const landed = await page.evaluate(() => window.__ORBIT__.snapshot())
  if (landed.phase === 'dead') {
    died = landed
    break
  }
  if (landed.planet === 'MOON' && landed.hops >= 5) {
    reachedMoon = true
    await shoot('orbit-hopper-hud')
    hudShot = true
    await page.waitForTimeout(1100)
    break
  }
}

const elapsed = Date.now() - clock
if (elapsed < 15500) await page.waitForTimeout(15500 - elapsed)
const clipSeconds = Math.min(19.6, Math.max(15.2, (Date.now() - clock) / 1000))
console.log('record wall ms', Date.now() - clock, 'hud', hudShot, 'moon', reachedMoon, 'died', died, 'clip', clipSeconds)

const video = page.video()
await context.close()
await browser.close()
if (!video) throw new Error('no video')
const webm = await video.path()
const mp4 = `${artifacts}/orbit-hopper-gameplay.mp4`

await run('ffmpeg', [
  '-y',
  '-i', webm,
  '-an',
  '-t', String(clipSeconds),
  '-vf', 'fps=30,scale=1280:720:flags=lanczos,format=yuv420p',
  '-c:v', 'libx264',
  '-profile:v', 'high',
  '-level:v', '4.0',
  '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart',
  '-crf', '17',
  mp4,
])

await run('ffprobe', [
  '-v', 'error',
  '-show_entries', 'format=duration,size:stream=codec_name,width,height,pix_fmt,avg_frame_rate,nb_frames',
  '-of', 'json',
  mp4,
])

if (errors.length) {
  console.error(errors.join('\n'))
  throw new Error(`console errors: ${errors.length}`)
}
if (died) throw new Error(`run died on ${died.planet} cause ${died.death}`)
if (!hudShot || !reachedMoon) throw new Error(`missing shots hud=${hudShot} moon=${reachedMoon}`)
