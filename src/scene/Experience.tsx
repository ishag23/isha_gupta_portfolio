import { Suspense, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing'
import * as THREE from 'three'
import gsap from 'gsap'
import { WORLDS } from '../data/worlds'
import { actions, store, useStore } from '../state/store'
import { CameraRig } from './CameraRig'
import { LabelProjector } from './LabelProjector'
import { ArtifactLayer } from './artifacts/ArtifactLayer'
import { Core } from './Core'
import { World } from './World'
import { Dust, LightsUp, Links, Orbits, Starfield } from './Cosmos'
import { damp, dragState, sceneClock } from './shared'

// GSAP is stepped from the render loop, so camera tweens stay in sync with
// rendered frames and keep real-time duration even on slow devices (GSAP's own
// lag smoothing would otherwise stretch a 2s flight on a 5fps phone).
gsap.ticker.remove(gsap.updateRoot)

function Clock() {
  useFrame((state, dt) => {
    gsap.updateRoot(state.clock.elapsedTime)
    const scale = store.get().reducedMotion ? 0.2 : 1
    sceneClock.t += Math.min(dt, 1 / 20) * scale
  }, -1)
  return null
}

// The light switch eases the whole sky from near-black to a lit, deep blue
const DARK = new THREE.Color('#03040a')
const LIT = new THREE.Color('#121a3a')
function Lighting() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const ambient = useRef<THREE.AmbientLight>(null)
  const k = useRef(0)
  const bg = useRef(new THREE.Color())
  useFrame((_, dt) => {
    k.current += ((store.get().lights ? 1 : 0) - k.current) * damp(2.2, dt)
    const t = k.current
    bg.current.copy(DARK).lerp(LIT, t)
    gl.setClearColor(bg.current)
    if (scene.fog) (scene.fog as THREE.Fog).color.copy(bg.current)
    gl.toneMappingExposure = 1.05 + 0.3 * t
    if (ambient.current) ambient.current.intensity = 0.15 + 0.35 * t
  })
  return <ambientLight ref={ambient} intensity={0.15} />
}

function Effects() {
  return (
    <EffectComposer multisampling={0}>
      {/* Bloom only catches the brightest highlights (city lights, swaths), not every surface */}
      <Bloom mipmapBlur intensity={0.5} luminanceThreshold={0.5} luminanceSmoothing={0.3} radius={0.6} />
      <Vignette eskil={false} offset={0.25} darkness={0.6} />
    </EffectComposer>
  )
}

export function Experience() {
  const quality = useStore((s) => s.quality)
  const high = quality === 'high'

  return (
    <Canvas
      className="scene"
      dpr={high ? [1, 1.75] : [1, 1.25]}
      gl={{ antialias: !high, powerPreference: 'high-performance', alpha: false }}
      camera={{ fov: 50, near: 0.1, far: 400, position: [0, 14, 60] }}
      onCreated={({ gl }) => {
        gl.setClearColor(new THREE.Color('#03040a'))
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.05
      }}
      onPointerMissed={(e) => {
        // A click on empty space (not a drag) steps back: presented project → world → overview.
        if (e.type !== 'click' || dragState.distance >= 6) return
        const s = store.get()
        if (s.activeProject !== null) actions.focusProject(null)
        else if (s.selected) actions.select(null)
      }}
      aria-label="Interactive 3D universe. Use the world list to navigate with a keyboard."
    >
      <PerformanceMonitor onDecline={() => actions.setQuality('low')} flipflops={2} />
      <Clock />
      <fog attach="fog" args={['#03040a', 30, 140]} />
      <Lighting />
      <Suspense fallback={null}>
        <Starfield />
        <LightsUp />
        <Dust />
        <Orbits />
        <Links />
        <Core />
        {WORLDS.map((w) => (
          <World key={w.id} world={w} />
        ))}
        {WORLDS.map((w) => (
          <ArtifactLayer key={`a-${w.id}`} world={w} />
        ))}
      </Suspense>
      <CameraRig />
      <LabelProjector />
      {high && <Effects />}
    </Canvas>
  )
}
