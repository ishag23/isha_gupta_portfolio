import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { World as WorldData } from '../data/worlds'
import { atmosphereFragment, atmosphereVertex, planetProgram } from '../shaders/planetShaders'
import { ringFragment, ringVertex } from '../shaders/fxShaders'
import { actions, useStore } from '../state/store'
import { icosphere, sceneClock, setCursor, damp, LIGHT_POS, worldRoots } from './shared'
import { EarthExtras, SAT_ORBITS, AOI_DIRS } from './EarthExtras'

export function World({ world }: { world: WorldData }) {
  const quality = useStore((s) => s.quality)
  const selected = useStore((s) => s.selected)
  const hovered = useStore((s) => s.hovered)
  const isSelected = selected === world.id
  const isHovered = hovered === world.id

  const root = useRef<THREE.Group>(null)
  const spin = useRef<THREE.Group>(null)
  const hoverAmt = useRef(0)
  const focusAmt = useRef(0)

  const seed = useMemo(() => world.index * 7.31, [world.index])

  const material = useMemo(() => {
    const uniforms: Record<string, THREE.IUniform> = {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uHover: { value: 0 },
      uFocus: { value: 0 },
      uColor: { value: new THREE.Color(world.color) },
      uAccent: { value: new THREE.Color(world.accent) },
      uLightPos: { value: LIGHT_POS },
    }
    if (world.variant === 'earth') {
      uniforms.uSatN = { value: SAT_ORBITS.map((o) => o.n) }
      uniforms.uSatU = { value: SAT_ORBITS.map((o) => o.u) }
      uniforms.uSatV = { value: SAT_ORBITS.map((o) => o.v) }
      uniforms.uSatA = { value: SAT_ORBITS.map(() => 0) }
      uniforms.uAoi = { value: AOI_DIRS }
    }
    return new THREE.ShaderMaterial({ ...planetProgram(world.variant), uniforms })
  }, [world, seed])

  const atmosphere = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: atmosphereVertex,
        fragmentShader: atmosphereFragment,
        uniforms: {
          uColor: { value: new THREE.Color(world.variant === 'earth' ? '#5ab8ff' : world.color) },
          uLightPos: { value: LIGHT_POS },
          uIntensity: { value: world.variant === 'earth' ? 1.15 : 1.15 },
          uEdge: { value: 0.42 },
        },
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    [world],
  )

  useEffect(() => {
    const g = root.current
    if (!g) return
    worldRoots.set(world.id, g)
    return () => {
      worldRoots.delete(world.id)
    }
  }, [world.id])

  const base = useMemo(() => new THREE.Vector3(...world.position), [world.position])

  useFrame((_, dt) => {
    const t = sceneClock.t
    hoverAmt.current += ((isHovered || isSelected ? 1 : 0) - hoverAmt.current) * damp(5, dt)
    focusAmt.current += ((isSelected ? 1 : 0) - focusAmt.current) * damp(2.5, dt)
    const u = material.uniforms
    u.uTime.value = t
    u.uHover.value = isSelected ? 0.35 : hoverAmt.current
    u.uFocus.value = focusAmt.current
    atmosphere.uniforms.uIntensity.value = 1.15 * (1 + hoverAmt.current * 0.4 - focusAmt.current * 0.35)

    if (root.current) {
      root.current.position.set(base.x, base.y + Math.sin(t * 0.4 + world.index * 1.3) * 0.12, base.z)
      const s = 1 + hoverAmt.current * (isSelected ? 0 : 0.06)
      root.current.scale.setScalar(s)
    }
    if (spin.current) spin.current.rotation.y = t * world.spin + seed
  })

  const detail = world.variant === 'earth' ? (quality === 'high' ? 96 : 44) : quality === 'high' ? 56 : 28
  const r = world.radius

  return (
    <group ref={root} position={world.position}>
      <group rotation={[0, 0, world.tilt]}>
        <group ref={spin} scale={r}>
          <mesh geometry={icosphere(detail)} material={material} />
          {world.variant === 'earth' && <EarthExtras material={material} quality={quality} accent={world.accent} />}
        </group>
        {world.variant === 'crystal' && <Rings world={world} />}
      </group>

      <mesh scale={r * (world.variant === 'earth' ? 1.12 : 1.16)} material={atmosphere} raycast={() => null}>
        <sphereGeometry args={[1, 48, 32]} />
      </mesh>

      {/* Generous invisible hit target, easier on touch screens */}
      <mesh
        scale={r * 1.45}
        onPointerOver={(e) => {
          e.stopPropagation()
          actions.hover(world.id)
          setCursor(true)
        }}
        onPointerOut={() => {
          actions.hover(null)
          setCursor(false)
        }}
        onClick={(e) => {
          if (e.delta > 6) return
          e.stopPropagation()
          actions.select(world.id)
        }}
      >
        <sphereGeometry args={[1, 16, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>

    </group>
  )
}

function Rings({ world }: { world: WorldData }) {
  const inner = 1.45
  const outer = 2.35
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: ringVertex,
        fragmentShader: ringFragment,
        uniforms: {
          uColor: { value: new THREE.Color(world.color) },
          uAccent: { value: new THREE.Color(world.accent) },
          uTime: { value: 0 },
          uInner: { value: inner },
          uOuter: { value: outer },
        },
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    [world],
  )
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    material.uniforms.uTime.value = sceneClock.t
    if (ref.current) ref.current.rotation.z = sceneClock.t * 0.02
  })
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2 + 0.35, 0, 0]} scale={world.radius} material={material} raycast={() => null}>
      <ringGeometry args={[inner, outer, 160, 1]} />
    </mesh>
  )
}
