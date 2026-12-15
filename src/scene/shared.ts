import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Scene time, advanced once per frame (slowed under reduced motion). */
export const sceneClock = { t: 0 }

const sphereCache = new Map<number, THREE.BufferGeometry>()

/** Indexed unit icosphere: shaders displace along the vertex direction. */
export function icosphere(detail: number) {
  let g = sphereCache.get(detail)
  if (!g) {
    const raw = new THREE.IcosahedronGeometry(1, detail)
    raw.deleteAttribute('normal')
    raw.deleteAttribute('uv')
    g = mergeVertices(raw)
    g.computeBoundingSphere()
    // Displacement pushes vertices out by up to ~10%.
    g.boundingSphere!.radius = 1.15
    raw.dispose()
    sphereCache.set(detail, g)
  }
  return g
}

export const LIGHT_POS = new THREE.Vector3(0, 0, 0)

export function setCursor(pointer: boolean) {
  document.body.style.cursor = pointer ? 'pointer' : ''
}

/** Frame-rate independent exponential smoothing factor. */
export const damp = (lambda: number, dt: number) => 1 - Math.exp(-lambda * dt)

/** Pixels the pointer travelled during the current/last press, to tell drags from clicks. */
export const dragState = { distance: 0 }

/** World root objects (registered by <World>) and their DOM labels, for screen-space label projection. */
export const worldRoots = new Map<string, THREE.Object3D>()
export const labelEls = new Map<string, HTMLElement>()
