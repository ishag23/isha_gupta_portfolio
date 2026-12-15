import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Billboard } from '@react-three/drei'
import * as THREE from 'three'
import gsap from 'gsap'
import { coreFragment, coreVertex, haloFragment, haloVertex } from '../shaders/coreShaders'
import { atmosphereFragment, atmosphereVertex } from '../shaders/planetShaders'
import { actions, useStore } from '../state/store'
import { icosphere, sceneClock, setCursor, damp, LIGHT_POS } from './shared'

const CORE_RADIUS = 1.55

export function Core() {
  const quality = useStore((s) => s.quality)
  const selected = useStore((s) => s.selected)
  const reduced = useStore((s) => s.reducedMotion)
  const mesh = useRef<THREE.Mesh>(null)
  const hover = useRef(0)
  const hovering = useRef(false)

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: coreVertex,
        fragmentShader: coreFragment,
        uniforms: { uTime: { value: 0 }, uPulse: { value: 0 }, uHover: { value: 0 } },
      }),
    [],
  )

  const halo = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: haloVertex,
        fragmentShader: haloFragment,
        uniforms: {
          uTime: { value: 0 },
          uColorA: { value: new THREE.Color('#ffb27a') },
          uColorB: { value: new THREE.Color('#6b2e1c') },
          uIntensity: { value: 0.75 },
        },
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    [],
  )

  const atmosphere = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: atmosphereVertex,
        fragmentShader: atmosphereFragment,
        uniforms: {
          uColor: { value: new THREE.Color('#ffb48a') },
          uLightPos: { value: new THREE.Vector3(0, 0, 50) },
          uIntensity: { value: 0.9 },
          uEdge: { value: 0.55 },
        },
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    [],
  )

  // A heartbeat whenever the selection changes.
  useEffect(() => {
    if (reduced) return
    const u = material.uniforms.uPulse
    gsap.fromTo(u, { value: 0.9 }, { value: 0, duration: 2.2, ease: 'expo.out' })
  }, [selected, reduced, material])

  useFrame((_, dt) => {
    const t = sceneClock.t
    material.uniforms.uTime.value = t
    halo.uniforms.uTime.value = t
    hover.current += ((hovering.current ? 1 : 0) - hover.current) * damp(6, dt)
    material.uniforms.uHover.value = hover.current
    halo.uniforms.uIntensity.value = 0.45 + hover.current * 0.15 + material.uniforms.uPulse.value * 0.3
    if (mesh.current) mesh.current.rotation.y = t * 0.04
  })

  const detail = quality === 'high' ? 72 : 36

  return (
    <group>
      <mesh
        ref={mesh}
        geometry={icosphere(detail)}
        material={material}
        scale={CORE_RADIUS}
        onPointerOver={(e) => {
          e.stopPropagation()
          hovering.current = true
          setCursor(true)
        }}
        onPointerOut={() => {
          hovering.current = false
          setCursor(false)
        }}
        onClick={(e) => {
          if (e.delta > 6) return
          e.stopPropagation()
          actions.select(null)
        }}
      />
      <mesh scale={CORE_RADIUS * 1.28} material={atmosphere} raycast={() => null}>
        <sphereGeometry args={[1, 64, 48]} />
      </mesh>
      <Billboard>
        <mesh material={halo} raycast={() => null} renderOrder={-1}>
          <planeGeometry args={[CORE_RADIUS * 5, CORE_RADIUS * 5]} />
        </mesh>
      </Billboard>
      <pointLight position={LIGHT_POS} intensity={60} distance={0} decay={2} color="#ffd6b0" />
    </group>
  )
}
