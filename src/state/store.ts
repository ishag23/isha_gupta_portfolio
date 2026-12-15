import { useSyncExternalStore } from 'react'
import { WORLDS, type WorldId } from '../data/worlds'

export type Quality = 'high' | 'low'
export type Sheet = null | 'resume' | 'contact'

export interface AppState {
  selected: WorldId | null
  hovered: WorldId | null
  started: boolean
  sheet: Sheet
  quality: Quality
  reducedMotion: boolean
  /** The light switch: a brighter galaxy with many more stars. */
  lights: boolean
  /** Sound on (it still waits for the first click or key press to start). */
  sound: boolean
  /** True while the camera is flying between positions. */
  transitioning: boolean
  /** Project (index within the selected world) whose artifact is presented up close. */
  activeProject: number | null
  /** Project hovered in the panel or in the scene. */
  hoveredProject: number | null
}

const mq = (q: string) => typeof window !== 'undefined' && window.matchMedia(q).matches

function readSound(): boolean {
  try {
    return window.localStorage.getItem('ce-sound') !== 'off'
  } catch {
    return true
  }
}

function detectQuality(): Quality {
  if (typeof window === 'undefined') return 'high'
  const params = new URLSearchParams(window.location.search)
  const forced = params.get('quality')
  if (forced === 'low' || forced === 'high') return forced
  const coarse = mq('(pointer: coarse)')
  const small = window.innerWidth < 820
  const weakCpu = (navigator.hardwareConcurrency ?? 8) <= 4
  return (coarse && small) || weakCpu ? 'low' : 'high'
}

let state: AppState = {
  selected: null,
  hovered: null,
  started: false,
  sheet: null,
  quality: detectQuality(),
  reducedMotion: mq('(prefers-reduced-motion: reduce)'),
  lights: false,
  sound: readSound(),
  transitioning: false,
  activeProject: null,
  hoveredProject: null,
}

const listeners = new Set<() => void>()

export const store = {
  get: () => state,
  set(patch: Partial<AppState>) {
    state = { ...state, ...patch }
    listeners.forEach((l) => l())
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
}

export function useStore<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(store.subscribe, () => selector(state), () => selector(state))
}

// ---- actions ---------------------------------------------------------------

export const actions = {
  start: () => store.set({ started: true }),
  /** Back to the landing (name screen) from the overview. */
  unstart: () => store.set({ started: false, selected: null, activeProject: null, hoveredProject: null, sheet: null }),
  select: (id: WorldId | null) =>
    store.set({ selected: id, sheet: null, started: true, activeProject: null, hoveredProject: null }),
  /** Present a project's artifact up close; calling again with the same index releases it. */
  focusProject: (i: number | null) =>
    store.set({ activeProject: i !== null && state.activeProject === i ? null : i }),
  hoverProject: (i: number | null) => {
    if (state.hoveredProject !== i) store.set({ hoveredProject: i })
  },
  hover: (id: WorldId | null) => {
    if (state.hovered !== id) store.set({ hovered: id })
  },
  step(dir: 1 | -1) {
    const i = state.selected ? WORLDS.findIndex((w) => w.id === state.selected) : dir === 1 ? -1 : 0
    const next = (i + dir + WORLDS.length) % WORLDS.length
    actions.select(WORLDS[next].id)
  },
  openSheet: (sheet: Sheet) => store.set({ sheet }),
  setQuality: (quality: Quality) => store.set({ quality }),
  setReducedMotion: (reducedMotion: boolean) => store.set({ reducedMotion }),
  toggleLights: () => store.set({ lights: !state.lights }),
  toggleSound: () => {
    const sound = !state.sound
    try {
      window.localStorage.setItem('ce-sound', sound ? 'on' : 'off')
    } catch {
      /* storage unavailable: the choice just lasts for this visit */
    }
    store.set({ sound })
  },
}

if (typeof window !== 'undefined') {
  window
    .matchMedia('(prefers-reduced-motion: reduce)')
    .addEventListener('change', (e) => actions.setReducedMotion(e.matches))
}
