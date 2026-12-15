import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { WORLDS } from '../data/worlds'
import {
  dustFragment,
  dustVertex,
  linkFragment,
  linkVertex,
  orbitFragment,
  orbitVertex,
} from '../shaders/fxShaders'
import { store, useStore } from '../state/store'
import { damp, sceneClock } from './shared'

const additive = {
  blending: THREE.AdditiveBlending,
  transparent: true,
  depthWrite: false,
} as const

// ---------------------------------------------------------------------------
// Orbital paths: a circle around the core that passes through each world.
// ---------------------------------------------------------------------------
export function Orbits() {
  const selected = useStore((s) => s.selected)
  const hovered = useStore((s) => s.hovered)

  const orbits = useMemo(
    () =>
      WORLDS.map((w) => {
        const p = new THREE.Vector3(...w.position)
        const R = p.length()
        const u = p.clone().normalize()
        const n = new THREE.Vector3().crossVectors(u, new THREE.Vector3(0.15, 1, 0.35).normalize()).normalize()
        const v = new THREE.Vector3().crossVectors(n, u).normalize()
        const N = 256
        const pos = new Float32Array((N + 1) * 3)
        const ts = new Float32Array(N + 1)
        for (let i = 0; i <= N; i++) {
          const a = (i / N) * Math.PI * 2
          const q = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)).multiplyScalar(R)
          pos.set([q.x, q.y, q.z], i * 3)
          ts[i] = i / N
        }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
        g.setAttribute('aT', new THREE.BufferAttribute(ts, 1))
        const m = new THREE.ShaderMaterial({
          vertexShader: orbitVertex,
          fragmentShader: orbitFragment,
          uniforms: {
            uColor: { value: new THREE.Color(w.color) },
            uOpacity: { value: 0.35 },
            uTime: { value: 0 },
          },
          ...additive,
        })
        const line = new THREE.Line(g, m)
        line.raycast = () => {}
        return { id: w.id, line, m }
      }),
    [],
  )

  useFrame((_, dt) => {
    for (const o of orbits) {
      const target = selected ? (selected === o.id ? 0.55 : 0.08) : hovered === o.id ? 0.8 : 0.32
      const u = o.m.uniforms
      u.uOpacity.value += (target - u.uOpacity.value) * damp(4, dt)
      u.uTime.value = sceneClock.t
    }
  })

  return (
    <group>
      {orbits.map((o) => (
        <primitive key={o.id} object={o.line} />
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
// Energy links: packets of light flowing from the core to each world.
// ---------------------------------------------------------------------------
export function Links() {
  const selected = useStore((s) => s.selected)
  const hovered = useStore((s) => s.hovered)

  const links = useMemo(
    () =>
      WORLDS.map((w, i) => {
        const end = new THREE.Vector3(...w.position)
        const dir = end.clone().normalize()
        const start = dir.clone().multiplyScalar(1.7)
        const endIn = end.clone().addScaledVector(dir, -w.radius * 1.2)
        const mid = start.clone().lerp(endIn, 0.5)
        const bend = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 0, 1)).normalize()
        if (bend.lengthSq() < 0.01) bend.set(1, 0, 0)
        mid.addScaledVector(bend, (i % 2 ? 1 : -1) * 0.9).add(new THREE.Vector3(0, 0.4, 0))
        const curve = new THREE.QuadraticBezierCurve3(start, mid, endIn)
        const N = 96
        const pts = curve.getPoints(N)
        const g = new THREE.BufferGeometry().setFromPoints(pts)
        g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(pts.map((_, k) => k / N)), 1))
        const m = new THREE.ShaderMaterial({
          vertexShader: linkVertex,
          fragmentShader: linkFragment,
          uniforms: {
            uColor: { value: new THREE.Color(w.accent) },
            uTime: { value: i * 0.37 },
            uStrength: { value: 0.5 },
          },
          ...additive,
        })
        const line = new THREE.Line(g, m)
        line.raycast = () => {}
        return { id: w.id, line, m, offset: i * 0.37 }
      }),
    [],
  )

  useFrame((_, dt) => {
    for (const l of links) {
      const active = selected === l.id || hovered === l.id
      const target = active ? 1.6 : selected ? 0.12 : 0.55
      const u = l.m.uniforms
      u.uStrength.value += (target - u.uStrength.value) * damp(4, dt)
      u.uTime.value = sceneClock.t * (active ? 1.8 : 1) + l.offset
    }
  })

  return (
    <group>
      {links.map((l) => (
        <primitive key={l.id} object={l.line} />
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
// Particles: a swirling disc of dust around the core plus a distant starfield.
// ---------------------------------------------------------------------------
function gaussian() {
  return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5
}

export function Dust() {
  const quality = useStore((s) => s.quality)
  const dpr = useThree((s) => s.viewport.dpr)
  const count = quality === 'high' ? 5200 : 1600

  const { geometry, material } = useMemo(() => {
    const palette = WORLDS.map((w) => new THREE.Color(w.accent)).concat([
      new THREE.Color('#ffd9b0'),
      new THREE.Color('#ffffff'),
      new THREE.Color('#ff9fd6'),
    ])
    const pos = new Float32Array(count * 3)
    const col = new Float32Array(count * 3)
    const scale = new Float32Array(count)
    const phase = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      // Inner spore cloud hugging the core, then a broad disc.
      const inner = i < count * 0.18
      const r = inner ? 1.9 + Math.random() * 1.6 : 2.6 + Math.pow(Math.random(), 0.7) * 10
      const a = Math.random() * Math.PI * 2
      const y = inner ? gaussian() * 1.3 : gaussian() * (0.5 + r * 0.12)
      pos.set([Math.cos(a) * r, y + 0.4, Math.sin(a) * r - 1], i * 3)
      const c = palette[Math.floor(Math.random() * palette.length)].clone().multiplyScalar(0.5 + Math.random() * 0.5)
      col.set([c.r, c.g, c.b], i * 3)
      scale[i] = inner ? 0.6 + Math.random() * 1.4 : 0.35 + Math.pow(Math.random(), 3) * 2.2
      phase[i] = Math.random()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3))
    g.setAttribute('aScale', new THREE.BufferAttribute(scale, 1))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
    const m = new THREE.ShaderMaterial({
      vertexShader: dustVertex,
      fragmentShader: dustFragment,
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 }, uSize: { value: 2.4 }, uGain: { value: 1 }, uOn: { value: 1 } },
      ...additive,
    })
    return { geometry: g, material: m }
  }, [count])

  useFrame((_, dt) => {
    material.uniforms.uTime.value = sceneClock.t
    material.uniforms.uPixelRatio.value = dpr
    const g = material.uniforms.uGain
    g.value += ((store.get().lights ? 1.5 : 1) - g.value) * damp(2.5, dt)
  })

  return <points geometry={geometry} material={material} raycast={() => null} />
}

export function Starfield() {
  const quality = useStore((s) => s.quality)
  const dpr = useThree((s) => s.viewport.dpr)
  const count = quality === 'high' ? 3500 : 1200

  const { geometry, material } = useMemo(() => {
    const pos = new Float32Array(count * 3)
    const col = new Float32Array(count * 3)
    const scale = new Float32Array(count)
    const phase = new Float32Array(count)
    const tints = ['#ffffff', '#cfe0ff', '#ffe6cc', '#e6d4ff'].map((c) => new THREE.Color(c))
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3(gaussian(), gaussian(), gaussian()).normalize().multiplyScalar(60 + Math.random() * 60)
      pos.set([v.x, v.y, v.z], i * 3)
      const c = tints[i % tints.length].clone().multiplyScalar(0.35 + Math.random() * 0.65)
      col.set([c.r, c.g, c.b], i * 3)
      scale[i] = 0.6 + Math.pow(Math.random(), 4) * 3
      phase[i] = Math.random()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3))
    g.setAttribute('aScale', new THREE.BufferAttribute(scale, 1))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
    const m = new THREE.ShaderMaterial({
      vertexShader: dustVertex,
      fragmentShader: dustFragment,
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 }, uSize: { value: 14 }, uGain: { value: 1 }, uOn: { value: 1 } },
      ...additive,
    })
    return { geometry: g, material: m }
  }, [count])

  useFrame((_, dt) => {
    material.uniforms.uTime.value = sceneClock.t * 0.2
    material.uniforms.uPixelRatio.value = dpr
    const g = material.uniforms.uGain
    g.value += ((store.get().lights ? 1.7 : 1) - g.value) * damp(2.5, dt)
  })

  return <points geometry={geometry} material={material} raycast={() => null} />
}

// ---------------------------------------------------------------------------
// The light switch: thousands more stars, most of them in a tilted milky band,
// each one turning on at its own moment so the sky fills in like lights coming on.
// ---------------------------------------------------------------------------
export function LightsUp() {
  const quality = useStore((s) => s.quality)
  const dpr = useThree((s) => s.viewport.dpr)
  const count = quality === 'high' ? 9000 : 3000

  const { geometry, material } = useMemo(() => {
    const pos = new Float32Array(count * 3)
    const col = new Float32Array(count * 3)
    const scale = new Float32Array(count)
    const phase = new Float32Array(count)
    const tints = ['#ffffff', '#fff3dc', '#dbe7ff', '#ffe0f0', '#e2fff6'].map((c) => new THREE.Color(c))
    // the band's plane, tilted across the sky
    const n = new THREE.Vector3(0.35, 1, -0.25).normalize()
    const u = new THREE.Vector3(1, 0, 0).cross(n).normalize()
    const v = new THREE.Vector3().crossVectors(n, u)
    for (let i = 0; i < count; i++) {
      const band = i < count * 0.6
      const r = 45 + Math.random() * 70
      let p: THREE.Vector3
      if (band) {
        const a = Math.random() * Math.PI * 2
        p = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)).addScaledVector(n, gaussian() * 0.16).normalize().multiplyScalar(r)
      } else {
        p = new THREE.Vector3(gaussian(), gaussian(), gaussian()).normalize().multiplyScalar(r)
      }
      pos.set([p.x, p.y, p.z], i * 3)
      const c = tints[i % tints.length].clone().multiplyScalar(0.45 + Math.random() * 0.55)
      col.set([c.r, c.g, c.b], i * 3)
      scale[i] = (band ? 0.5 : 0.7) + Math.pow(Math.random(), 5) * 3.2
      phase[i] = Math.random()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3))
    g.setAttribute('aScale', new THREE.BufferAttribute(scale, 1))
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1))
    const m = new THREE.ShaderMaterial({
      vertexShader: dustVertex,
      fragmentShader: dustFragment,
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 }, uSize: { value: 12 }, uGain: { value: 1.1 }, uOn: { value: 0 } },
      ...additive,
    })
    return { geometry: g, material: m }
  }, [count])

  useFrame((_, dt) => {
    const u = material.uniforms
    u.uTime.value = sceneClock.t * 0.2
    u.uPixelRatio.value = dpr
    // a steady sweep, about 1.2 s on and a little quicker off
    const on = store.get().lights
    u.uOn.value = Math.min(1, Math.max(0, u.uOn.value + (on ? dt / 1.2 : -dt / 0.8)))
  })

  return <points geometry={geometry} material={material} raycast={() => null} frustumCulled={false} />
}
