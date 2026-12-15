import { useEffect, useMemo } from 'react'
import { Experience } from './scene/Experience'
import { Hud, Landing, LightSwitch, Nav, PlanetLabels, ProjectPanel, Sheet, WorldRail } from './ui/Interface'
import { useStore } from './state/store'
import { initSound } from './audio/sound'

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!c.getContext('webgl2')
  } catch {
    return false
  }
}

export function App() {
  const selected = useStore((s) => s.selected)
  const reduced = useStore((s) => s.reducedMotion)
  const webgl = useMemo(hasWebGL, [])
  useEffect(initSound, [])

  return (
    <div className="app" data-focused={selected ? 'true' : 'false'} data-reduced-motion={reduced ? 'true' : 'false'}>
      {webgl ? (
        <Experience />
      ) : (
        <div className="no-webgl">This experience needs WebGL 2. The project list below still works.</div>
      )}
      {webgl && <PlanetLabels />}
      <Nav />
      <LightSwitch />
      <Landing />
      <WorldRail />
      <ProjectPanel />
      <Sheet />
      <Hud />
    </div>
  )
}
