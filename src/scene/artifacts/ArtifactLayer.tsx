import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import gsap from 'gsap'
import type { Artifact, World } from '../../data/worlds'
import { linkFragment, linkVertex } from '../../shaders/fxShaders'
import { actions, store, useStore } from '../../state/store'
import { worldShot } from '../CameraRig'
import { damp, sceneClock, setCursor } from '../shared'
import { ARTIFACT_SIZE, Card, CodePanel, Diagram, ImageryTile, cardSize, codeHeight, type ArtifactFx } from './ArtifactObjects'

interface Item {
  art: Artifact
  project: number
  key: string
  w: number
  h: number
  /** Idle scale, in multiples of the world's radius. */
  base: number
}

const UP = new THREE.Vector3(0, 1, 0)

function sizeOf(art: Artifact) {
  if (art.kind === 'imagery') return ARTIFACT_SIZE.imagery
  if (art.kind === 'diagram') return ARTIFACT_SIZE.diagram
  if (art.kind === 'card') return cardSize(art)
  return { w: ARTIFACT_SIZE.code.w, h: codeHeight(art) }
}

/** The free screen area (fractions of the viewport) not covered by the panel or nav. */
function freeArea(width: number, height: number, narrow: boolean) {
  if (narrow) {
    const top = 70 / height
    const bottom = 0.44
    return { x0: 0.04, x1: 0.96, y0: top, y1: bottom }
  }
  const panel = Math.min(440, width * 0.4) + THREE.MathUtils.clamp(width * 0.024, 16, 32)
  return { x0: 0.03, x1: (width - panel - 28) / width, y0: 84 / height, y1: 1 - 48 / height }
}

/**
 * Floating project objects for one world: satellite tiles, architecture
 * diagrams and code panels. They launch from the planet once the camera has
 * arrived, drift on an arc beside it, and a selected project's objects fly
 * forward to be presented in the free area next to the panel.
 */
export function ArtifactLayer({ world }: { world: World }) {
  const items = useMemo<Item[]>(
    () =>
      world.projects.flatMap((p, pi) =>
        (p.artifacts ?? []).map((art, ai) => {
          const { w, h } = sizeOf(art)
          return { art, project: pi, key: `${pi}-${ai}`, w, h, base: art.kind === 'imagery' ? 0.78 : 0.8 }
        }),
      ),
    [world],
  )

  const selected = useStore((s) => s.selected)
  const transitioning = useStore((s) => s.transitioning)
  const reduced = useStore((s) => s.reducedMotion)
  const size = useThree((s) => s.size)
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera

  const shown = selected === world.id && !transitioning
  const [mounted, setMounted] = useState(false)
  const fx = useMemo<ArtifactFx[]>(() => items.map(() => ({ appear: 0, hover: 0, dim: 0, present: 0 })), [items])
  const groups = useRef<(THREE.Group | null)[]>([])
  const veil = useRef<THREE.Mesh>(null)
  const veilMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#02030a', transparent: true, opacity: 0, depthWrite: false }),
    [],
  )
  useEffect(() => () => veilMat.dispose(), [veilMat])
  const pointerOn = useRef<number | null>(null)

  // Project objects behave like interface: they always draw over the 3D scene,
  // so a neighbouring planet or the central star can never cut into them.
  // Among themselves they are still sorted back to front.
  const root = useRef<THREE.Group>(null)
  useEffect(() => {
    if (!mounted) return
    const id = requestAnimationFrame(() => {
      root.current?.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
        if (!m) return
        ;(Array.isArray(m) ? m : [m]).forEach((mat) => {
          mat.depthTest = false
        })
        o.renderOrder = o === veil.current ? 9 : 10
      })
    })
    return () => cancelAnimationFrame(id)
  }, [mounted, items])

  // ---- enter / exit ---------------------------------------------------------
  useEffect(() => {
    if (!items.length) return
    if (shown) {
      setMounted(true)
      gsap.to(fx, {
        appear: 1,
        duration: reduced ? 0.3 : 1.7,
        stagger: reduced ? 0 : 0.3,
        delay: reduced ? 0 : 0.15,
        ease: 'power2.out',
        overwrite: true,
      })
    } else {
      gsap.to(fx, {
        appear: 0,
        duration: 0.35,
        ease: 'power2.in',
        overwrite: true,
        onComplete: () => setMounted(false),
      })
    }
  }, [shown, reduced, fx, items.length])

  const P = useMemo(() => new THREE.Vector3(...world.position), [world.position])

  // Objects launch from the planet's surface.
  useLayoutEffect(() => {
    if (!mounted) return
    groups.current.forEach((g) => {
      if (!g) return
      g.position.copy(P)
      g.scale.setScalar(world.radius * 0.15)
      g.quaternion.copy(camera.quaternion)
    })
  }, [mounted, P, world.radius, camera])

  // ---- tethers: a downlink from the planet to each object -----------------
  const tethers = useMemo(
    () =>
      items.map((_, i) => {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3))
        g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array([0, 1]), 1))
        const m = new THREE.ShaderMaterial({
          vertexShader: linkVertex,
          fragmentShader: linkFragment,
          uniforms: {
            uColor: { value: new THREE.Color(world.accent) },
            uTime: { value: i * 0.3 },
            uStrength: { value: 0 },
          },
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        })
        const line = new THREE.Line(g, m)
        line.frustumCulled = false
        line.raycast = () => {}
        return { line, g, m }
      }),
    [items, world.accent],
  )
  useEffect(
    () => () =>
      tethers.forEach((t) => {
        t.g.dispose()
        t.m.dispose()
      }),
    [tethers],
  )

  // ---- per-frame layout -------------------------------------------------------
  const tmp = useMemo(
    () => ({
      fwd: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      camFwd: new THREE.Vector3(),
      camRight: new THREE.Vector3(),
      camUp: new THREE.Vector3(),
      target: new THREE.Vector3(),
      surf: new THREE.Vector3(),
      end: new THREE.Vector3(),
    }),
    [],
  )

  useFrame((_, dt) => {
    if (!mounted) return
    const s = store.get()
    const t = sceneClock.t
    const r = world.radius
    const aspect = size.width / Math.max(size.height, 1)
    const narrow = aspect < 0.8
    const shot = worldShot(world, aspect)

    // World-fixed basis from the composed shot (idle layout keeps real depth).
    tmp.fwd.subVectors(shot.target, shot.pos).normalize()
    tmp.right.crossVectors(tmp.fwd, UP).normalize()
    tmp.up.crossVectors(tmp.right, tmp.fwd).normalize()
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(shot.fov / 2))
    const free = freeArea(size.width, size.height, narrow)

    // Idle layout lives on a plane in front of the planet, in the shot's frame,
    // so it is fitted to the screen yet keeps real parallax when the camera moves.
    const rel = P.clone().sub(shot.pos)
    const zf = rel.dot(tmp.fwd)
    const kIdle = zf - r * 1.25 // fully in front of the planet's near surface
    const proj = kIdle / zf
    const pX = rel.dot(tmp.right) * proj // planet centre on the item plane
    const pY = rel.dot(tmp.up) * proj
    const pR = r * proj
    const idleH = 2 * tanHalf * kIdle
    const idleW = idleH * aspect

    // Screen-locked basis from the live camera (presentation layout).
    camera.getWorldDirection(tmp.camFwd)
    tmp.camRight.set(1, 0, 0).applyQuaternion(camera.quaternion)
    tmp.camUp.set(0, 1, 0).applyQuaternion(camera.quaternion)
    const k = camera.position.distanceTo(P) * 0.55
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * k
    const visW = visH * aspect

    const presented = s.activeProject !== null ? items.filter((it) => it.project === s.activeProject) : []

    // Veil: darkens the scene between the planet and a presented object.
    const presence = Math.max(0, ...fx.map((f) => f.present))
    if (veil.current) {
      const vk = k * 1.4
      const vh = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * vk * 1.2
      veil.current.position.copy(camera.position).addScaledVector(tmp.camFwd, vk)
      veil.current.quaternion.copy(camera.quaternion)
      veil.current.scale.set(vh * aspect, vh, 1)
      veil.current.visible = presence > 0.01
      veilMat.opacity = presence * 0.55
    }
    const n = items.length

    items.forEach((it, i) => {
      const g = groups.current[i]
      const f = fx[i]
      if (!g) return
      const j = presented.indexOf(it)
      const isPresented = j >= 0

      let scale: number
      if (isPresented) {
        const m = presented.length
        const slotW = (free.x1 - free.x0) / m
        const cx = free.x0 + slotW * (j + 0.5)
        const cy = (free.y0 + free.y1) / 2
        const fh = free.y1 - free.y0
        scale = Math.min((slotW * visW * 0.88) / it.w, (fh * visH * 0.82) / it.h)
        tmp.target
          .copy(camera.position)
          .addScaledVector(tmp.camFwd, k)
          .addScaledVector(tmp.camRight, (cx - 0.5) * visW)
          .addScaledVector(tmp.camUp, (0.5 - cy) * visH)
      } else {
        const fw = free.x1 - free.x0
        const fh = free.y1 - free.y0
        let X: number
        let Y: number
        if (narrow) {
          // A row just above the bottom sheet.
          const slotW = (fw / n) * idleW
          scale = Math.min(it.base * r, (slotW * 0.86) / it.w, (fh * 0.34 * idleH) / it.h)
          X = (free.x0 + fw * ((i + 0.5) / n) - 0.5) * idleW
          Y = (0.5 - free.y1) * idleH + (it.h * scale) / 2 + idleH * 0.02
        } else {
          // A column along the planet's left limb, fitted to the free height.
          const slotH = (fh / n) * idleH
          scale = Math.min(it.base * r, (slotH * 0.8) / it.h, (fw * (it.w > 1.2 ? 0.5 : 0.34) * idleW) / it.w)
          Y = (0.5 - (free.y0 + fh * ((i + 0.5) / n))) * idleH
          const dy = Y - pY
          // Follow the limb, but never drift over the planet's face.
          const limb = Math.min(pX - Math.sqrt(Math.max(0, pR * pR - dy * dy)), pX - pR * 0.72)
          const minX = (free.x0 - 0.5) * idleW + (it.w * scale) / 2
          X = Math.max(minX, limb - it.w * scale * 0.18)
        }
        const bob = Math.sin(t * 0.6 + i * 1.7) * r * 0.04
        tmp.target
          .copy(shot.pos)
          .addScaledVector(tmp.fwd, kIdle)
          .addScaledVector(tmp.right, X)
          .addScaledVector(tmp.up, Y + bob)
      }

      const hoverTarget = pointerOn.current === i || s.hoveredProject === it.project ? 1 : 0
      f.hover += (hoverTarget - f.hover) * damp(8, dt)
      const dimTarget = s.activeProject !== null && !isPresented ? 1 : 0
      f.dim += (dimTarget - f.dim) * damp(5, dt)
      f.present += ((isPresented ? 1 : 0) - f.present) * damp(5, dt)
      if (!isPresented) scale *= 1 + f.hover * 0.06

      const speed = reduced ? 10 : 3.2
      g.position.lerp(tmp.target, damp(speed, dt))
      const sc = THREE.MathUtils.lerp(g.scale.x, scale * (0.25 + 0.75 * Math.min(1, f.appear * 1.5)), damp(speed, dt))
      g.scale.setScalar(sc)
      g.quaternion.slerp(camera.quaternion, damp(5, dt))

      // Tether from the planet surface to the object's nearest edge.
      const tether = tethers[i]
      tmp.surf.subVectors(g.position, P).normalize()
      tmp.end.copy(g.position).addScaledVector(tmp.surf, -Math.min(it.w, it.h) * sc * 0.5)
      tmp.surf.multiplyScalar(r * 1.03).add(P)
      const pos = tether.g.getAttribute('position') as THREE.BufferAttribute
      pos.setXYZ(0, tmp.surf.x, tmp.surf.y, tmp.surf.z)
      pos.setXYZ(1, tmp.end.x, tmp.end.y, tmp.end.z)
      pos.needsUpdate = true
      tether.m.uniforms.uTime.value = t * 0.8 + i * 0.3
      tether.m.uniforms.uStrength.value = f.appear * (1 - f.dim) * (isPresented ? 0 : 0.9 + f.hover)
    })
  })

  if (!items.length || !mounted) return null

  return (
    <group ref={root}>
      <mesh ref={veil} material={veilMat} raycast={() => null} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      {tethers.map((t, i) => (
        <primitive key={`t${i}`} object={t.line} />
      ))}
      {items.map((it, i) => (
        <group
          key={it.key}
          ref={(el) => {
            groups.current[i] = el
          }}
          onPointerOver={(e) => {
            e.stopPropagation()
            pointerOn.current = i
            actions.hoverProject(it.project)
            setCursor(true)
          }}
          onPointerOut={() => {
            if (pointerOn.current === i) pointerOn.current = null
            actions.hoverProject(null)
            setCursor(false)
          }}
          onClick={(e) => {
            if (e.delta > 6) return
            e.stopPropagation()
            actions.focusProject(it.project)
          }}
        >
          {it.art.kind === 'imagery' && (
            <ImageryTile art={it.art} accent={world.accent} seed={world.index * 3.1 + it.project * 1.7} fx={fx[i]} />
          )}
          {it.art.kind === 'diagram' && <Diagram art={it.art} accent={world.accent} fx={fx[i]} />}
          {it.art.kind === 'code' && <CodePanel art={it.art} accent={world.accent} fx={fx[i]} />}
          {it.art.kind === 'card' && (
            <Card art={it.art} accent={world.accent} color={world.color} seed={i * 2.3} fx={fx[i]} />
          )}
        </group>
      ))}
    </group>
  )
}
