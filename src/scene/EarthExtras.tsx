import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { cloudFragment, cloudVertex } from '../shaders/planetShaders'
import type { Quality } from '../state/store'
import { LIGHT_POS, sceneClock } from './shared'

// Satellite orbits around the Geo Lab planet, in the planet's local frame.
// The planet shader uses the same basis to draw each satellite's swath.
function orbit(normal: [number, number, number], speed: number, phase: number, altitude: number) {
  const n = new THREE.Vector3(...normal).normalize()
  const helper = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
  const u = new THREE.Vector3().crossVectors(n, helper).normalize()
  const v = new THREE.Vector3().crossVectors(n, u).normalize()
  return { n, u, v, speed, phase, altitude }
}

export const SAT_ORBITS = [
  orbit([0.95, 0.12, 0.28], 0.42, 0.0, 1.32), // near-polar, sun-synchronous style
  orbit([-0.35, 0.85, 0.4], 0.3, 2.4, 1.48),
]

export const AOI_DIRS = [
  new THREE.Vector3(0.55, 0.35, 0.76).normalize(),
  new THREE.Vector3(-0.7, 0.2, 0.68).normalize(),
  new THREE.Vector3(0.1, -0.45, 0.88).normalize(),
  new THREE.Vector3(0.82, 0.48, -0.3).normalize(),
]

export function EarthExtras({
  material,
  quality,
  accent,
}: {
  material: THREE.ShaderMaterial
  quality: Quality
  accent: string
}) {
  const clouds = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: cloudVertex,
        fragmentShader: cloudFragment,
        uniforms: { uTime: { value: 0 }, uLightPos: { value: LIGHT_POS } },
        transparent: true,
        depthWrite: false,
      }),
    [],
  )
  const cloudRef = useRef<THREE.Mesh>(null)
  const sats = useRef<(THREE.Group | null)[]>([])

  const orbitGeoms = useMemo(
    () =>
      SAT_ORBITS.map((o) => {
        const pts: THREE.Vector3[] = []
        for (let i = 0; i <= 160; i++) {
          const a = (i / 160) * Math.PI * 2
          pts.push(o.u.clone().multiplyScalar(Math.cos(a)).addScaledVector(o.v, Math.sin(a)).multiplyScalar(o.altitude))
        }
        return new THREE.BufferGeometry().setFromPoints(pts)
      }),
    [],
  )

  const beamGeoms = useMemo(
    () => SAT_ORBITS.map(() => new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()])),
    [],
  )

  const accentColor = useMemo(() => new THREE.Color(accent), [accent])

  const beamLines = useMemo(
    () =>
      beamGeoms.map((g) => {
        const line = new THREE.Line(
          g,
          new THREE.LineBasicMaterial({
            color: accentColor,
            transparent: true,
            opacity: 0.55,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        )
        line.raycast = () => {}
        line.frustumCulled = false
        return line
      }),
    [beamGeoms, accentColor],
  )

  useFrame(() => {
    const t = sceneClock.t
    clouds.uniforms.uTime.value = t
    if (cloudRef.current) cloudRef.current.rotation.y = t * 0.012
    const angles = material.uniforms.uSatA.value as number[]
    SAT_ORBITS.forEach((o, i) => {
      const a = o.phase + t * o.speed
      angles[i] = a
      const dir = o.u.clone().multiplyScalar(Math.cos(a)).addScaledVector(o.v, Math.sin(a))
      const g = sats.current[i]
      if (g) {
        g.position.copy(dir).multiplyScalar(o.altitude)
        // Face the planet, panels along the velocity direction.
        const vel = o.v.clone().multiplyScalar(Math.cos(a)).addScaledVector(o.u, -Math.sin(a))
        const m = new THREE.Matrix4().lookAt(g.position, new THREE.Vector3(), vel)
        g.quaternion.setFromRotationMatrix(m)
      }
      const pos = beamGeoms[i].getAttribute('position') as THREE.BufferAttribute
      pos.setXYZ(0, dir.x * o.altitude, dir.y * o.altitude, dir.z * o.altitude)
      pos.setXYZ(1, dir.x * 1.03, dir.y * 1.03, dir.z * 1.03)
      pos.needsUpdate = true
    })
  })

  return (
    <group>
      <mesh ref={cloudRef} scale={1.035} material={clouds} raycast={() => null}>
        <sphereGeometry args={[1, quality === 'high' ? 96 : 48, quality === 'high' ? 64 : 32]} />
      </mesh>

      {SAT_ORBITS.map((_, i) => (
        <group key={i}>
          <lineLoop geometry={orbitGeoms[i]} raycast={() => null}>
            <lineBasicMaterial color={accentColor} transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} />
          </lineLoop>
          <primitive object={beamLines[i]} />
          <group
            ref={(el) => {
              sats.current[i] = el
            }}
            scale={0.045}
          >
            <Satellite accent={accentColor} />
          </group>
        </group>
      ))}
    </group>
  )
}

function Satellite({ accent }: { accent: THREE.Color }) {
  return (
    <group>
      <mesh>
        <boxGeometry args={[0.9, 0.9, 1.4]} />
        <meshStandardMaterial color="#d9d4c8" metalness={0.7} roughness={0.35} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 2.2, 0, 0]}>
          <boxGeometry args={[3, 0.06, 1.1]} />
          <meshStandardMaterial color="#1d3b8f" metalness={0.4} roughness={0.25} emissive="#0d2a7a" emissiveIntensity={0.6} />
        </mesh>
      ))}
      <mesh position={[0, 0, -0.85]}>
        <sphereGeometry args={[0.22, 12, 8]} />
        <meshBasicMaterial color={accent} toneMapped={false} />
      </mesh>
    </group>
  )
}
