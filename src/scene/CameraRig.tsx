import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import gsap from 'gsap'
import { WORLD_BY_ID, type World } from '../data/worlds'
import { store, useStore } from '../state/store'
import { damp, dragState, sceneClock } from './shared'

interface Shot {
  pos: THREE.Vector3
  target: THREE.Vector3
  fov: number
}

const UP = new THREE.Vector3(0, 1, 0)

/** Wide establishing shot shown before the visitor starts exploring. */
function introShot(aspect: number): Shot {
  if (aspect < 0.8) {
    // Tall screens: system in the upper half, headline below.
    return { pos: new THREE.Vector3(-2, 1.5, 30), target: new THREE.Vector3(0, -5.5, 0), fov: 40 }
  }
  // Wide screens: system composed to the right of the headline.
  const shift = Math.min(6.5, 2.5 + aspect * 2.4)
  return { pos: new THREE.Vector3(-3 - shift, 5.5, 24.5), target: new THREE.Vector3(-shift, 0.3, 0), fov: 38 }
}

/** The whole system, framed so every world is in view. */
function overviewShot(aspect: number): Shot {
  const halfWidth = 6.6
  const fov = aspect < 0.8 ? 52 : 44
  const tanH = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect
  const d = THREE.MathUtils.clamp(halfWidth / tanH, 14.5, 31)
  return { pos: new THREE.Vector3(0, 1.4, d), target: new THREE.Vector3(0, 0.6, -0.8), fov }
}

/**
 * Scene-specific framing for a world. The camera sits mostly in front of the
 * planet, pushed slightly outward from the core so the lit hemisphere and the
 * core both read. On wide screens the planet is composed left of centre to
 * leave room for the project panel; on tall screens it sits in the upper half.
 */
export function worldShot(w: World, aspect: number): Shot {
  const P = new THREE.Vector3(...w.position)
  const outward = P.clone().normalize()
  // Lean toward the core so the camera sees the lit hemisphere.
  const viewDir = new THREE.Vector3(0, 0.25, 1).addScaledVector(outward, -0.45).normalize()
  const narrow = aspect < 0.8
  // Pulled back enough to leave room for the project objects in orbit.
  const distFactor = w.variant === 'earth' ? 6.3 : 7.0
  const dist = w.radius * distFactor * (narrow ? 1.75 : 1)
  const pos = P.clone().addScaledVector(viewDir, dist)
  const forward = P.clone().sub(pos).normalize()
  const right = new THREE.Vector3().crossVectors(forward, UP).normalize()
  const up = new THREE.Vector3().crossVectors(right, forward).normalize()
  const target = P.clone()
  if (narrow) target.addScaledVector(up, -w.radius * 1.55)
  else target.addScaledVector(right, w.radius * Math.min(1.25, 0.55 + aspect * 0.35))
  return { pos, target, fov: 36 }
}

export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const selected = useStore((s) => s.selected)
  const started = useStore((s) => s.started)
  const reduced = useStore((s) => s.reducedMotion)
  const aspect = size.width / Math.max(size.height, 1)
  const narrow = aspect < 0.8

  // The "base" shot is what GSAP animates; parallax and drag-orbit are layered on top each frame.
  const base = useRef<Shot>({
    pos: new THREE.Vector3(0, 14, 60),
    target: new THREE.Vector3(0, 0, 0),
    fov: 50,
  })
  const pointer = useRef(new THREE.Vector2())
  const orbit = useRef({ az: 0, el: 0, azT: 0, elT: 0 })
  const first = useRef(true)

  // ---- Transitions -------------------------------------------------------
  useEffect(() => {
    const dest = selected ? worldShot(WORLD_BY_ID[selected], aspect) : started ? overviewShot(aspect) : introShot(aspect)
    const b = base.current
    const fromPos = b.pos.clone()
    const fromTarget = b.target.clone()
    const fromFov = b.fov

    // Bezier arc: the camera pulls back and rises mid-flight, then sweeps in.
    const travel = fromPos.distanceTo(dest.pos)
    const control = fromPos.clone().lerp(dest.pos, 0.5)
    const away = control.clone().normalize()
    control.addScaledVector(away, travel * 0.28).addScaledVector(UP, travel * 0.12)

    const isOpening = first.current
    first.current = false
    const duration = reduced ? 0.7 : isOpening ? 4.2 : Math.min(2.8, 1.6 + travel * 0.06)

    orbit.current.azT = 0
    orbit.current.elT = 0

    const p = { t: 0 }
    const tmpA = new THREE.Vector3()
    const tmpB = new THREE.Vector3()
    store.set({ transitioning: true })
    const tween = gsap.to(p, {
      t: 1,
      duration,
      ease: reduced ? 'power2.out' : isOpening ? 'power2.inOut' : 'power3.inOut',
      onUpdate: () => {
        const t = p.t
        if (reduced) {
          b.pos.lerpVectors(fromPos, dest.pos, t)
        } else {
          // Quadratic Bézier: (1-t)²A + 2(1-t)tC + t²B
          tmpA.lerpVectors(fromPos, control, t)
          tmpB.lerpVectors(control, dest.pos, t)
          b.pos.lerpVectors(tmpA, tmpB, t)
        }
        // Target leads the position slightly so the camera "looks into" the move.
        const tt = reduced ? t : Math.min(1, t * 1.15)
        b.target.lerpVectors(fromTarget, dest.target, tt)
        // A gentle dolly-zoom: FOV breathes wider mid-flight.
        b.fov = THREE.MathUtils.lerp(fromFov, dest.fov, t) + (reduced ? 0 : Math.sin(t * Math.PI) * 6)
      },
      onComplete: () => store.set({ transitioning: false }),
    })
    return () => {
      tween.kill()
    }
    // Re-frame when the viewport crosses the narrow/wide threshold or resizes.
  }, [selected, started, reduced, narrow, Math.round(aspect * 10)])

  // ---- Drag to orbit (mouse and touch) ------------------------------------
  useEffect(() => {
    const el = gl.domElement
    let down = false
    let lastX = 0
    let lastY = 0
    const onDown = (e: PointerEvent) => {
      down = true
      dragState.distance = 0
      lastX = e.clientX
      lastY = e.clientY
    }
    const onMove = (e: PointerEvent) => {
      const w = el.clientWidth || 1
      const h = el.clientHeight || 1
      pointer.current.set((e.clientX / w) * 2 - 1, -(e.clientY / h) * 2 + 1)
      if (!down) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      dragState.distance += Math.abs(dx) + Math.abs(dy)
      const o = orbit.current
      const focused = !!store.get().selected
      const k = (focused ? 4.5 : 2.2) / w
      o.azT -= dx * k
      o.elT += dy * k
      const azLimit = focused ? Math.PI * 0.9 : 0.75
      o.azT = THREE.MathUtils.clamp(o.azT, -azLimit, azLimit)
      o.elT = THREE.MathUtils.clamp(o.elT, -0.55, 0.65)
    }
    const onUp = () => {
      down = false
    }
    el.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [gl])

  // ---- Per-frame composition ----------------------------------------------
  const smoothPointer = useRef(new THREE.Vector2())
  const offset = new THREE.Vector3()
  const right = new THREE.Vector3()
  const camUp = new THREE.Vector3()
  const spherical = new THREE.Spherical()
  const lookAt = new THREE.Vector3()

  useFrame((_, dt) => {
    const s = store.get()
    const b = base.current
    const o = orbit.current

    o.az += (o.azT - o.az) * damp(4, dt)
    o.el += (o.elT - o.el) * damp(4, dt)

    const motion = s.reducedMotion ? 0 : 1
    smoothPointer.current.lerp(pointer.current, damp(2.2, dt) * motion)

    // Slow idle drift while nothing is selected.
    const idle = s.selected ? 0 : Math.sin(sceneClock.t * 0.07) * 0.12 * motion

    offset.copy(b.pos).sub(b.target)
    spherical.setFromVector3(offset)
    spherical.theta += o.az + idle
    spherical.phi = THREE.MathUtils.clamp(spherical.phi - o.el, 0.25, Math.PI - 0.25)
    offset.setFromSpherical(spherical)

    camera.position.copy(b.target).add(offset)

    // Mouse parallax: shift the camera on its own plane, stronger in overview.
    const strength = (s.selected ? 0.22 : 0.9) * motion
    right.crossVectors(offset, UP).normalize().negate()
    camUp.crossVectors(right, offset).normalize().negate()
    camera.position.addScaledVector(right, smoothPointer.current.x * strength)
    camera.position.addScaledVector(camUp, smoothPointer.current.y * strength * 0.6)

    lookAt.copy(b.target)
    lookAt.addScaledVector(right, smoothPointer.current.x * strength * 0.15)
    camera.lookAt(lookAt)

    if (Math.abs(camera.fov - b.fov) > 0.01) {
      camera.fov = b.fov
      camera.updateProjectionMatrix()
    }
  })

  return null
}
