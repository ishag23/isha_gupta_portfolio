import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { CardArtifact, CodeArtifact, DiagramArtifact, ImageryArtifact } from '../../data/worlds'
import { imageryFragment, imageryVertex, panelFragment, panelVertex } from '../../shaders/artifactShaders'
import { linkFragment, linkVertex } from '../../shaders/fxShaders'
import { sceneClock } from '../shared'
import { CARD_PIXELS, captionTexture, cardTexture, codeTexture, diagramCaptionTexture, glassTexture, nodeTexture } from './canvasText'

/** Animated state written by the layer each frame and read by the artifact. */
export interface ArtifactFx {
  appear: number
  hover: number
  dim: number
  /** 0..1 while presented up close. */
  present: number
}

/** Local bounding size of each artifact kind, before the layer's scale. */
export const ARTIFACT_SIZE = {
  imagery: { w: 1, h: 1.14 },
  diagram: { w: 1.8, h: 1.05 },
  code: { w: 1.6, h: 1 }, // height replaced by the panel's real aspect
}

const noRaycast = () => null

function panelMaterial(texture: THREE.Texture, accent: string, extra: Record<string, THREE.IUniform> = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: panelVertex,
    fragmentShader: panelFragment,
    uniforms: {
      uMap: { value: texture },
      uAppear: { value: 0 },
      uHover: { value: 0 },
      uDim: { value: 0 },
      uRows: { value: 0 },
      uRowTop: { value: 0 },
      uRowH: { value: 0 },
      uCaretX: { value: 0 },
      uTime: { value: 0 },
      uAccent: { value: new THREE.Color(accent) },
      ...extra,
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
}

function useDispose(...items: { dispose: () => void }[]) {
  useEffect(() => () => items.forEach((i) => i.dispose()), items) // eslint-disable-line react-hooks/exhaustive-deps
}

// ---------------------------------------------------------------------------
// Satellite imagery tile
// ---------------------------------------------------------------------------
const MODE_INDEX = { ndvi: 0, truecolor: 1, change: 2 } as const

export function ImageryTile({ art, accent, seed, fx }: { art: ImageryArtifact; accent: string; seed: number; fx: ArtifactFx }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: imageryVertex,
        fragmentShader: imageryFragment,
        uniforms: {
          uTime: { value: 0 },
          uSeed: { value: seed },
          uAppear: { value: 0 },
          uHover: { value: 0 },
          uDim: { value: 0 },
          uMode: { value: MODE_INDEX[art.mode] },
          uAccent: { value: new THREE.Color(accent) },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [art.mode, accent, seed],
  )
  const caption = useMemo(() => captionTexture(art.caption, art.meta, accent), [art, accent])
  const captionMat = useMemo(() => panelMaterial(caption.texture, accent), [caption, accent])
  useDispose(material, captionMat, caption.texture)

  useFrame(() => {
    const u = material.uniforms
    u.uTime.value = sceneClock.t
    u.uAppear.value = fx.appear
    u.uHover.value = fx.hover
    u.uDim.value = fx.dim
    const c = captionMat.uniforms
    c.uAppear.value = THREE.MathUtils.clamp(fx.appear * 1.4 - 0.4, 0, 1)
    c.uHover.value = fx.hover
    c.uDim.value = fx.dim
  })

  const capW = 1
  const capH = capW / caption.aspect
  return (
    <group position={[0, 0.07, 0]}>
      <mesh material={material}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh material={captionMat} position={[0, -0.5 - capH / 2 - 0.035, 0]} raycast={noRaycast}>
        <planeGeometry args={[capW, capH]} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------------------
// Architecture diagram: node cards joined by flowing connectors
// ---------------------------------------------------------------------------
export function Diagram({ art, accent, fx }: { art: DiagramArtifact; accent: string; fx: ArtifactFx }) {
  const layout = useMemo(() => {
    const maxX = Math.max(...art.nodes.map((n) => n.x))
    const maxY = Math.max(...art.nodes.map((n) => n.y))
    const W = ARTIFACT_SIZE.diagram.w
    const colW = W / (maxX + 1)
    const nodeW = colW * 0.9
    const nodeH = nodeW / 2.5
    const rowH = Math.max(nodeH * 1.5, 0.2)
    const pos = new Map<string, THREE.Vector3>()
    for (const n of art.nodes) {
      pos.set(
        n.id,
        new THREE.Vector3((n.x - maxX / 2) * colW, -(n.y - maxY / 2) * rowH - 0.06, Math.sin(n.x * 1.3) * 0.06),
      )
    }
    return { maxX, nodeW, nodeH, rowH, pos, top: (maxY / 2) * rowH + nodeH / 2 }
  }, [art])

  const nodes = useMemo(
    () =>
      art.nodes.map((n) => {
        const t = nodeTexture(n.label, n.sub, accent)
        return { node: n, texture: t.texture, material: panelMaterial(t.texture, accent) }
      }),
    [art, accent],
  )

  const edges = useMemo(
    () =>
      art.edges.map(([a, b], i) => {
        const pa = layout.pos.get(a)!
        const pb = layout.pos.get(b)!
        const start = pa.clone().add(new THREE.Vector3(layout.nodeW / 2, 0, 0))
        const end = pb.clone().add(new THREE.Vector3(-layout.nodeW / 2, 0, 0))
        const dx = (end.x - start.x) * 0.55
        const curve = new THREE.CubicBezierCurve3(
          start,
          start.clone().add(new THREE.Vector3(dx, 0, 0)),
          end.clone().add(new THREE.Vector3(-dx, 0, 0)),
          end,
        )
        const N = 40
        const pts = curve.getPoints(N)
        const g = new THREE.BufferGeometry().setFromPoints(pts)
        g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(pts.map((_, k) => k / N)), 1))
        const m = new THREE.ShaderMaterial({
          vertexShader: linkVertex,
          fragmentShader: linkFragment,
          uniforms: {
            uColor: { value: new THREE.Color(accent) },
            uTime: { value: 0 },
            uStrength: { value: 0 },
          },
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        })
        const line = new THREE.Line(g, m)
        line.raycast = () => {}
        return { line, m, g, offset: i * 0.21, stage: layout.pos.get(a)!.x }
      }),
    [art, accent, layout],
  )

  const caption = useMemo(() => diagramCaptionTexture(art.caption, accent), [art, accent])
  const captionMat = useMemo(() => panelMaterial(caption.texture, accent), [caption, accent])
  const glass = useMemo(() => {
    const texture = glassTexture(accent)
    return { texture, material: panelMaterial(texture, accent) }
  }, [accent])

  // An invisible backplate gives the whole diagram a single, generous hit area.
  const W = ARTIFACT_SIZE.diagram.w
  const H = ARTIFACT_SIZE.diagram.h

  useEffect(
    () => () => {
      nodes.forEach((n) => {
        n.material.dispose()
        n.texture.dispose()
      })
      edges.forEach((e) => {
        e.m.dispose()
        e.g.dispose()
      })
      captionMat.dispose()
      caption.texture.dispose()
      glass.material.dispose()
      glass.texture.dispose()
    },
    [nodes, edges, caption, captionMat, glass],
  )

  const nodeMeshes = useMemo(() => new Map<string, THREE.Mesh>(), [])

  useFrame(() => {
    const t = sceneClock.t
    const stages = layout.maxX + 1
    for (const n of nodes) {
      // Nodes pop in stage by stage, left to right.
      const local = THREE.MathUtils.clamp(fx.appear * (stages + 1) - n.node.x, 0, 1)
      const e = 1 - Math.pow(1 - local, 3)
      const u = n.material.uniforms
      u.uAppear.value = e
      u.uHover.value = fx.hover
      u.uDim.value = fx.dim
      const mesh = nodeMeshes.get(n.node.id)
      if (mesh) {
        mesh.scale.setScalar(0.6 + 0.4 * e)
        mesh.position.z = layout.pos.get(n.node.id)!.z + Math.sin(t * 0.8 + n.node.x) * 0.015
      }
    }
    for (const e of edges) {
      e.m.uniforms.uTime.value = t * (1 + fx.hover * 0.8) + e.offset
      e.m.uniforms.uStrength.value = THREE.MathUtils.clamp(fx.appear * 1.6 - 0.5, 0, 1) * (1.1 + fx.hover * 0.8) * (1 - fx.dim * 0.6)
    }
    const c = captionMat.uniforms
    c.uAppear.value = fx.appear
    c.uDim.value = fx.dim
    glass.material.uniforms.uAppear.value = Math.max(fx.present, fx.hover * 0.6) * fx.appear
  })

  const capW = 0.9
  const capH = capW / caption.aspect
  return (
    <group>
      {/* Backplate: frosted when presented or hovered, and the hit area for the whole diagram */}
      <mesh material={glass.material} position={[0, 0.02, -0.08]}>
        <planeGeometry args={[W + 0.12, H + 0.1]} />
      </mesh>
      <mesh material={captionMat} position={[-W / 2 + capW / 2, layout.top + 0.02 + capH, 0]} raycast={noRaycast}>
        <planeGeometry args={[capW, capH]} />
      </mesh>
      {edges.map((e, i) => (
        <primitive key={i} object={e.line} />
      ))}
      {nodes.map((n) => (
        <mesh
          key={n.node.id}
          ref={(m) => {
            if (m) nodeMeshes.set(n.node.id, m)
          }}
          material={n.material}
          position={layout.pos.get(n.node.id)!}
          raycast={noRaycast}
        >
          <planeGeometry args={[layout.nodeW, layout.nodeH]} />
        </mesh>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
// Code panel: types itself in line by line
// ---------------------------------------------------------------------------
export function CodePanel({ art, accent, fx }: { art: CodeArtifact; accent: string; fx: ArtifactFx }) {
  const panel = useMemo(() => codeTexture(art, accent), [art, accent])
  const material = useMemo(
    () =>
      panelMaterial(panel.texture, accent, {
        uRows: { value: panel.rows },
        uRowTop: { value: panel.rowTop },
        uRowH: { value: panel.rowH },
        uCaretX: { value: panel.caretX },
      }),
    [panel, accent],
  )
  useDispose(material, panel.texture)

  useFrame(() => {
    const u = material.uniforms
    u.uAppear.value = fx.appear
    u.uHover.value = fx.hover
    u.uDim.value = fx.dim
    u.uTime.value = sceneClock.t
  })

  const w = ARTIFACT_SIZE.code.w
  return (
    <mesh material={material}>
      <planeGeometry args={[w, w / panel.aspect]} />
    </mesh>
  )
}

export function codeHeight(art: CodeArtifact) {
  // Mirrors codeTexture's layout so the layer can size panels before drawing.
  const H = 76 + 28 + art.lines.length * 44 + 30
  return ARTIFACT_SIZE.code.w * (H / 1400)
}

// ---------------------------------------------------------------------------
// Human cards: drift up as they fade in, and sway gently like paper
// ---------------------------------------------------------------------------
export function cardSize(art: CardArtifact) {
  const px = CARD_PIXELS[art.style]
  const w = art.style === 'talk' ? 1.5 : 1
  return { w, h: (w * px.h) / px.w }
}

export function Card({ art, accent, color, seed, fx }: { art: CardArtifact; accent: string; color: string; seed: number; fx: ArtifactFx }) {
  const card = useMemo(() => cardTexture(art, accent, color), [art, accent, color])
  const material = useMemo(() => panelMaterial(card.texture, accent), [card, accent])
  useDispose(material, card.texture)
  const { w, h } = cardSize(art)
  const mesh = useMemo(() => ({ current: null as THREE.Mesh | null }), [])

  useFrame(() => {
    const u = material.uniforms
    const e = 1 - Math.pow(1 - fx.appear, 3)
    u.uAppear.value = e
    u.uHover.value = fx.hover
    u.uDim.value = fx.dim
    const m = mesh.current
    if (m) {
      m.position.y = (1 - e) * -0.18
      // Sway settles while the card is presented.
      const sway = (1 - fx.present) * (1 - fx.hover * 0.7)
      m.rotation.z = Math.sin(sceneClock.t * 0.5 + seed) * 0.035 * sway
      m.rotation.y = Math.sin(sceneClock.t * 0.37 + seed * 2.0) * 0.08 * sway
    }
  })

  return (
    <mesh
      ref={(m) => {
        mesh.current = m
      }}
      material={material}
    >
      <planeGeometry args={[w, h]} />
    </mesh>
  )
}
