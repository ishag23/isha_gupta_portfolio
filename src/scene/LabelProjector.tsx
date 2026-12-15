import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { WORLDS } from '../data/worlds'
import { labelEls, worldRoots } from './shared'

const v = new THREE.Vector3()

/** Projects each world's anchor to screen space and moves its DOM label there. */
export function LabelProjector() {
  const size = useThree((s) => s.size)
  useFrame(({ camera }) => {
    for (const w of WORLDS) {
      const root = worldRoots.get(w.id)
      const el = labelEls.get(w.id)
      if (!root || !el) continue
      root.getWorldPosition(v)
      v.y -= w.radius * 1.55
      v.project(camera)
      const behind = v.z > 1
      const x = (v.x * 0.5 + 0.5) * size.width
      const y = (-v.y * 0.5 + 0.5) * size.height
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`
      el.style.visibility = behind ? 'hidden' : 'visible'
    }
  })
  return null
}
