import { WORLDS } from '../data/worlds'
import { store, type AppState } from '../state/store'

// ---------------------------------------------------------------------------
// Sound, synthesised in the browser with the Web Audio API (no audio files).
//
//  - a low ambient bed that breathes slowly and opens up a little inside a world
//  - the Lights: a click, a rising chime, and soft star twinkles while they're on
//  - a whoosh when the camera travels, with a note for each world
//
// Browsers only let audio start after a click, tap or key press, so the audio
// context is created on the first of those.
// ---------------------------------------------------------------------------

// Each world has a note (A minor pentatonic); the lit sky twinkles in A major.
const WORLD_NOTES = [440, 523.25, 587.33, 659.25, 783.99]
const STAR_NOTES = [880, 987.77, 1108.73, 1318.51, 1479.98]
const LEVEL = 0.55

let ctx: AudioContext | null = null
let master: GainNode
let bedFilter: BiquadFilterNode
let shimmer: GainNode
let noise: AudioBuffer
let twinkle: ReturnType<typeof setTimeout> | undefined

function build() {
  const c = new AudioContext()
  ctx = c
  master = c.createGain()
  master.gain.value = 0
  const limiter = c.createDynamicsCompressor()
  master.connect(limiter).connect(c.destination)

  // Brown noise, looped for the air and reused for whooshes and clicks
  noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate)
  const d = noise.getChannelData(0)
  let last = 0
  for (let i = 0; i < d.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
    d[i] = last * 3.5
  }

  // Ambient bed: a stack of low notes (A, E, A, E) through a filter that breathes
  bedFilter = c.createBiquadFilter()
  bedFilter.type = 'lowpass'
  bedFilter.frequency.value = 420
  bedFilter.Q.value = 0.7
  const bed = c.createGain()
  bed.gain.value = 0.5
  bedFilter.connect(bed).connect(master)
  const voices: [number, OscillatorType, number, number][] = [
    [55, 'sine', 0.55, 0],
    [82.41, 'sine', 0.36, 4],
    [110, 'triangle', 0.16, -5],
    [164.81, 'sine', 0.1, 7],
  ]
  for (const [freq, type, level, detune] of voices) {
    const o = c.createOscillator()
    o.type = type
    o.frequency.value = freq
    o.detune.value = detune
    const g = c.createGain()
    g.gain.value = level
    o.connect(g).connect(bedFilter)
    o.start()
  }
  const lfo = c.createOscillator()
  lfo.frequency.value = 0.045
  const depth = c.createGain()
  depth.gain.value = 110
  lfo.connect(depth).connect(bedFilter.frequency)
  lfo.start()

  // A little air under it
  const air = c.createBufferSource()
  air.buffer = noise
  air.loop = true
  const airBand = c.createBiquadFilter()
  airBand.type = 'bandpass'
  airBand.frequency.value = 520
  airBand.Q.value = 0.4
  const airGain = c.createGain()
  airGain.gain.value = 0.05
  air.connect(airBand).connect(airGain).connect(master)
  air.start()

  // Shimmer: high A-major partials that only fade in when the lights are on
  shimmer = c.createGain()
  shimmer.gain.value = 0
  shimmer.connect(master)
  for (const [i, freq] of [880, 1108.73, 1318.51, 1760].entries()) {
    const o = c.createOscillator()
    o.frequency.value = freq
    o.detune.value = i * 3
    const trem = c.createGain()
    trem.gain.value = 0.25
    const t = c.createOscillator()
    t.frequency.value = 0.12 + i * 0.05
    const tDepth = c.createGain()
    tDepth.gain.value = 0.2
    t.connect(tDepth).connect(trem.gain)
    o.connect(trem).connect(shimmer)
    o.start()
    t.start()
  }
}

// ---- building blocks -------------------------------------------------------

function tone(freq: number, delay: number, dur: number, level: number, type: OscillatorType = 'sine') {
  if (!ctx) return
  const t = ctx.currentTime + delay
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.value = freq
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(level, t + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(master)
  o.start(t)
  o.stop(t + dur + 0.05)
}

function whoosh(dur: number, from: number, to: number, level: number) {
  if (!ctx) return
  const t = ctx.currentTime
  const s = ctx.createBufferSource()
  s.buffer = noise
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.Q.value = 1.1
  f.frequency.setValueAtTime(from, t)
  f.frequency.exponentialRampToValueAtTime(to, t + dur * 0.45)
  f.frequency.exponentialRampToValueAtTime(from * 1.3, t + dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(level, t + dur * 0.35)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  s.connect(f).connect(g).connect(master)
  s.start(t, Math.random() * 2)
  s.stop(t + dur + 0.05)
}

function click(level = 0.16) {
  if (!ctx) return
  const t = ctx.currentTime
  const s = ctx.createBufferSource()
  s.buffer = noise
  const hp = ctx.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 1500
  const g = ctx.createGain()
  g.gain.setValueAtTime(level, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035)
  s.connect(hp).connect(g).connect(master)
  s.start(t, Math.random() * 2)
  s.stop(t + 0.06)
  tone(150, 0, 0.09, level * 0.9)
}

// ---- the sounds ------------------------------------------------------------

function lightsOn(on: boolean) {
  click()
  if (on) {
    ;[880, 1108.73, 1318.51, 1760].forEach((f, i) => tone(f, 0.08 + i * 0.09, 1.7, 0.045))
  } else {
    ;[1318.51, 1108.73, 880].forEach((f, i) => tone(f, 0.06 + i * 0.1, 1.3, 0.03))
    tone(110, 0.05, 0.6, 0.07)
  }
  const t = ctx!.currentTime
  shimmer.gain.setTargetAtTime(on ? 0.035 : 0, t, 0.9)
  bedFilter.frequency.setTargetAtTime(on ? 760 : 420, t, 0.9)
  clearTimeout(twinkle)
  if (on) scheduleTwinkle()
}

// While the lights are on, stars twinkle now and then
function scheduleTwinkle() {
  twinkle = setTimeout(() => {
    if (!ctx || !store.get().lights || !store.get().sound) return
    tone(STAR_NOTES[Math.floor(Math.random() * STAR_NOTES.length)], 0, 2.4, 0.016)
    scheduleTwinkle()
  }, 700 + Math.random() * 2200)
}

function travel(world: number | null) {
  whoosh(world === null ? 1.1 : 0.9, 180, 1300, world === null ? 0.1 : 0.13)
  if (world !== null) {
    const f = WORLD_NOTES[world % WORLD_NOTES.length]
    tone(f, 0.25, 2.2, 0.05)
    tone(f * 1.5, 0.3, 2.0, 0.025)
  }
}

function onChange(s: AppState, prev: AppState) {
  if (!ctx || ctx.state === 'closed') return
  if (s.sound !== prev.sound) return
  if (!s.sound) return
  if (s.lights !== prev.lights) lightsOn(s.lights)
  if (s.started && !prev.started) {
    whoosh(1.6, 120, 900, 0.1)
    ;[220, 329.63, 440].forEach((f, i) => tone(f, 0.15 + i * 0.12, 3, 0.04))
  }
  if (s.selected !== prev.selected) {
    travel(s.selected ? WORLDS.findIndex((w) => w.id === s.selected) : null)
    bedFilter.frequency.setTargetAtTime((s.selected ? 620 : 420) + (s.lights ? 340 : 0), ctx.currentTime, 1.2)
  }
  if (s.hovered !== prev.hovered && s.hovered && !s.selected) {
    tone(WORLD_NOTES[WORLDS.findIndex((w) => w.id === s.hovered) % WORLD_NOTES.length] * 2, 0, 0.5, 0.012)
  }
  if (s.activeProject !== prev.activeProject) {
    if (s.activeProject !== null) {
      tone(330, 0, 0.9, 0.04, 'triangle')
      tone(494, 0.07, 0.9, 0.03, 'triangle')
    } else {
      tone(392, 0, 0.7, 0.03, 'triangle')
    }
  }
  if (s.sheet !== prev.sheet && s.sheet) tone(660, 0, 0.35, 0.025)
}

// ---- on / off --------------------------------------------------------------

function enable(on: boolean) {
  if (on) {
    if (!ctx) build()
    void ctx!.resume()
    master.gain.setTargetAtTime(LEVEL, ctx!.currentTime, 0.5)
    shimmer.gain.setTargetAtTime(store.get().lights ? 0.035 : 0, ctx!.currentTime, 0.6)
    if (store.get().lights) {
      clearTimeout(twinkle)
      scheduleTwinkle()
    }
  } else if (ctx) {
    clearTimeout(twinkle)
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.12)
  }
}

let initialised = false

export function initSound() {
  if (initialised) return
  initialised = true
  let prev = store.get()
  store.subscribe(() => {
    const s = store.get()
    if (s.sound !== prev.sound) {
      enable(s.sound)
      if (s.sound) tone(659.25, 0.05, 0.6, 0.04) // a small note to confirm it's on
    }
    onChange(s, prev)
    prev = s
  })

  // First click, tap or key press unlocks audio
  const unlock = () => {
    if (store.get().sound) enable(true)
    if (ctx && ctx.state === 'running') {
      for (const e of events) window.removeEventListener(e, unlock, true)
    }
  }
  const events = ['pointerdown', 'keydown', 'touchend'] as const
  for (const e of events) window.addEventListener(e, unlock, true)

  // Silence while the tab is in the background
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return
    if (document.hidden) void ctx.suspend()
    else if (store.get().sound) void ctx.resume()
  })
}
