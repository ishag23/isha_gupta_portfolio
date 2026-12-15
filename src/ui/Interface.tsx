import { useEffect, useRef, useState } from 'react'
import { WORLDS, WORLD_BY_ID, type Artifact } from '../data/worlds'
import { PROFILE } from '../data/profile'
import { actions, store, useStore } from '../state/store'
import { labelEls } from '../scene/shared'
import { Icon } from './Icon'

// ---------------------------------------------------------------------------
// Top navigation
// ---------------------------------------------------------------------------
export function Nav() {
  const started = useStore((s) => s.started)
  const sound = useStore((s) => s.sound)
  return (
    <header className={`nav${started ? ' is-visible' : ''}`}>
      <button className="nav__brand" onClick={() => actions.select(null)} aria-label="Back to the universe overview">
        <span className="pixel nav__mark" aria-hidden />
        <strong className="nav__name">{PROFILE.name}</strong>
        <span className="nav__product">{PROFILE.role}</span>
      </button>
      <nav className="nav__links" aria-label="Primary">
        <button onClick={() => actions.select(null)}>Overview</button>
        <button onClick={() => actions.openSheet('resume')}>Resume</button>
        <button onClick={() => actions.openSheet('contact')}>Contact</button>
      </nav>
      <button
        className="icon-btn nav__sound"
        role="switch"
        aria-checked={sound}
        onClick={actions.toggleSound}
        aria-label="Sound"
        title={sound ? 'Sound on' : 'Sound off'}
      >
        <Icon name={sound ? 'volume-2' : 'volume-x'} />
      </button>
    </header>
  )
}

// ---------------------------------------------------------------------------
// The light switch: a pull cord hanging from the top of the screen. Drag it
// down (or click it, or press L) and the galaxy lights up; it springs back.
// ---------------------------------------------------------------------------
const CORD_MAX = 56 // furthest it can be pulled, px
const CORD_TRIGGER = 28 // pulled this far and released, the lights flip

export function LightSwitch() {
  const lights = useStore((s) => s.lights)
  const [pull, setPull] = useState(0)
  const [grabbed, setGrabbed] = useState(false)
  const drag = useRef<{ y0: number; id: number } | null>(null)
  const skipTug = useRef(false)
  const first = useRef(true)

  // Every flip (cord, keyboard or the L key) gives the cord a short tug
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (skipTug.current) {
      skipTug.current = false
      return
    }
    setPull(CORD_TRIGGER)
    const t = setTimeout(() => setPull(0), 140)
    return () => clearTimeout(t)
  }, [lights])

  const onDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { y0: e.clientY, id: e.pointerId }
    setGrabbed(true)
  }
  // a little resistance the further it goes
  const stretch = (dy: number) => Math.min(CORD_MAX, Math.max(0, dy) * (1 - Math.min(Math.max(0, dy), 120) / 400))
  const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!drag.current) return
    setPull(stretch(e.clientY - drag.current.y0))
  }
  const onUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!drag.current) return
    const dy = e.clientY - drag.current.y0
    drag.current = null
    setGrabbed(false)
    // a click (barely moved) counts as a pull; so does dragging past the trigger distance
    if (Math.abs(dy) < 5 || stretch(dy) >= CORD_TRIGGER) {
      if (Math.abs(dy) >= 5) skipTug.current = true
      actions.toggleLights()
    }
    setPull(0)
  }

  return (
    <button
      className={`pull${lights ? ' is-on' : ''}${grabbed ? ' is-grabbed' : ''}`}
      role="switch"
      aria-checked={lights}
      aria-label="Lights"
      title="Pull for light (L)"
      style={{ ['--pull' as string]: `${pull}px` }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => {
        drag.current = null
        setGrabbed(false)
        setPull(0)
      }}
      onPointerEnter={() => !drag.current && setPull(6)}
      onPointerLeave={() => !drag.current && setPull(0)}
      onClick={(e) => {
        // keyboard activation only; pointer clicks are handled on release
        if (e.detail === 0) actions.toggleLights()
      }}
    >
      <span className="pull__cord" aria-hidden />
      <span className="pull__bead" aria-hidden />
    </button>
  )
}

// ---------------------------------------------------------------------------
// Landing: the name over the live universe. Scrolling flies into the worlds.
// ---------------------------------------------------------------------------
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1)
  return t * t * (3 - 2 * t)
}

export function Landing() {
  const started = useStore((s) => s.started)
  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = scroller.current
    if (!el || started) return
    el.scrollTop = 0
    el.focus({ preventScroll: true })
    const update = () => {
      const max = el.scrollHeight - el.clientHeight
      const p = max > 0 ? el.scrollTop / max : 0
      if (content.current) {
        content.current.style.opacity = String(1 - smooth(0.05, 0.6, p))
        content.current.style.transform = `translateY(${-smooth(0, 0.6, p) * 48}px)`
      }
      // Halfway down, hand over to the camera: it flies out to the five worlds
      if (p > 0.5 && !store.get().started) actions.start()
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    return () => el.removeEventListener('scroll', update)
  }, [started])

  // In the overview, scrolling up returns to the landing
  useEffect(() => {
    if (!started) return
    const back = () => {
      const st = store.get()
      if (st.started && !st.selected && !st.sheet) actions.unstart()
    }
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY < -30) back()
    }
    // Wait a moment so the scroll that entered the worlds doesn't bounce straight back
    const id = window.setTimeout(() => {
      window.addEventListener('wheel', onWheel, { passive: true })
    }, 1200)
    return () => {
      window.clearTimeout(id)
      window.removeEventListener('wheel', onWheel)
    }
  }, [started])

  const tab = started ? -1 : 0
  return (
    <section className={`landing${started ? ' is-hidden' : ''}`} aria-hidden={started}>
      <div ref={scroller} className="landing__scroller" tabIndex={-1}>
        <div className="landing__track">
          <div className="landing__stage">
            <div className="landing__content" ref={content}>
              <p className="landing__role">{PROFILE.role}</p>
              <h1 className="landing__name">{PROFILE.name}</h1>
              <p className="landing__product">
                <span className="pixel" aria-hidden />
                Curiosity Engine
              </p>
              <p className="landing__lede">{PROFILE.headline}</p>
              <div className="landing__actions">
                <button className="btn btn--primary" onClick={actions.start} tabIndex={tab}>
                  Explore the five worlds
                  <Icon name="arrow-right" />
                </button>
                <button className="btn btn--quiet" onClick={() => actions.openSheet('resume')} tabIndex={tab}>
                  Resume
                </button>
              </div>
            </div>
            <div className="landing__cue" aria-hidden>
              Scroll to explore the worlds
              <Icon name="arrow-down" />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------
// World rail: keyboard-accessible list of the five worlds
// ---------------------------------------------------------------------------
export function WorldRail() {
  const started = useStore((s) => s.started)
  const selected = useStore((s) => s.selected)
  const hovered = useStore((s) => s.hovered)
  return (
    <nav className={`rail${started ? ' is-visible' : ''}${selected ? ' is-compact' : ''}`} aria-label="Worlds">
      <ol>
        {WORLDS.map((w) => (
          <li key={w.id}>
            <button
              className={`rail__item${selected === w.id ? ' is-active' : ''}${hovered === w.id ? ' is-hovered' : ''}`}
              style={{ ['--c' as string]: w.color }}
              aria-current={selected === w.id ? 'true' : undefined}
              onClick={() => actions.select(w.id)}
              onMouseEnter={() => actions.hover(w.id)}
              onMouseLeave={() => actions.hover(null)}
              onFocus={() => actions.hover(w.id)}
              onBlur={() => actions.hover(null)}
            >
              <span className="pixel" aria-hidden />
              <span className="rail__name">{w.name}</span>
              <kbd className="keycap">{w.index}</kbd>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
}

/** Plain label for what a project's floating objects are. */
function artifactLabel(arts: Artifact[]) {
  const names = arts.map((a) => {
    if (a.kind === 'imagery') return 'imagery'
    if (a.kind === 'diagram') return 'architecture'
    if (a.kind === 'code') return 'code'
    return a.style
  })
  const unique = [...new Set(names)]
  if (unique.length === 1 && arts.length > 1 && unique[0] === 'imagery') return 'Show imagery'
  return `Show ${unique.join(' and ')}`
}

// ---------------------------------------------------------------------------
// Project panel for the selected world
// ---------------------------------------------------------------------------
export function ProjectPanel() {
  const selected = useStore((s) => s.selected)
  const transitioning = useStore((s) => s.transitioning)
  const activeProject = useStore((s) => s.activeProject)
  const hoveredProject = useStore((s) => s.hoveredProject)
  const world = selected ? WORLD_BY_ID[selected] : null
  const heading = useRef<HTMLHeadingElement>(null)
  const cards = useRef<(HTMLLIElement | null)[]>([])

  // Keep the presented project's card in view.
  useEffect(() => {
    if (activeProject === null) return
    const reduce = store.get().reducedMotion
    cards.current[activeProject]?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
  }, [activeProject])

  useEffect(() => {
    if (world && !transitioning) heading.current?.focus({ preventScroll: true })
  }, [world, transitioning])

  return (
    <aside
      className={`panel${world ? ' is-open' : ''}${world && !transitioning ? ' is-settled' : ''}`}
      aria-hidden={!world}
      style={world ? { ['--c' as string]: world.color } : undefined}
    >
      {world && (
        <div className="panel__inner" key={world.id}>
          <div className="panel__top">
            <span className="meta">
              World {world.index} of {WORLDS.length}
            </span>
            <button className="icon-btn" onClick={() => actions.select(null)} aria-label="Close and return to overview">
              <Icon name="x" />
            </button>
          </div>
          <h2 ref={heading} tabIndex={-1}>
            <span className="pixel" aria-hidden />
            {world.name}
          </h2>
          <p className="panel__tagline">{world.tagline}</p>
          <p className="panel__desc">{world.description}</p>
          <ul className="projects">
            {world.projects.map((p, i) => (
              <li
                key={p.title}
                ref={(el) => {
                  cards.current[i] = el
                }}
                className={`project${activeProject === i ? ' is-active' : ''}${hoveredProject === i ? ' is-hovered' : ''}`}
                style={{ ['--i' as string]: i }}
                onMouseEnter={() => p.artifacts?.length && actions.hoverProject(i)}
                onMouseLeave={() => actions.hoverProject(null)}
              >
                <h3>{p.title}</h3>
                <p>{p.summary}</p>
                {p.impact && <p className="project__impact">{p.impact}</p>}
                {p.video && (
                  <figure className="project__video">
                    <video
                      src={p.video.src}
                      poster={p.video.poster}
                      controls
                      playsInline
                      preload="none"
                      aria-label={p.video.label}
                    />
                    <figcaption className="meta">{p.video.label}</figcaption>
                  </figure>
                )}
                <ul className="tags" aria-label="Stack">
                  {p.stack.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
                <div className="project__actions">
                  {p.artifacts?.length ? (
                    <button
                      className="btn btn--secondary btn--small"
                      aria-pressed={activeProject === i}
                      onClick={() => actions.focusProject(i)}
                      onFocus={() => actions.hoverProject(i)}
                      onBlur={() => actions.hoverProject(null)}
                    >
                      <Icon name={activeProject === i ? 'minimize' : 'maximize'} />
                      {activeProject === i ? 'Hide' : artifactLabel(p.artifacts)}
                    </button>
                  ) : null}
                  {p.link && (
                    <a className="project__link" href={p.link.href} target="_blank" rel="noreferrer">
                      {p.link.label}
                      <Icon name="arrow-up-right" />
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <div className="panel__nav">
            <button onClick={() => actions.step(-1)}>
              <Icon name="arrow-left" />
              Previous
            </button>
            <button onClick={() => actions.step(1)}>
              Next
              <Icon name="arrow-right" />
            </button>
          </div>
        </div>
      )}
    </aside>
  )
}

// ---------------------------------------------------------------------------
// Resume / contact sheet
// ---------------------------------------------------------------------------
export function Sheet() {
  const sheet = useStore((s) => s.sheet)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (sheet) ref.current?.focus()
  }, [sheet])
  return (
    <div className={`sheet${sheet ? ' is-open' : ''}`} aria-hidden={!sheet} onClick={() => actions.openSheet(null)}>
      <div
        className="sheet__card"
        role="dialog"
        aria-modal="true"
        aria-label={sheet === 'resume' ? 'Resume' : 'Contact'}
        tabIndex={-1}
        ref={ref}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="icon-btn sheet__close" onClick={() => actions.openSheet(null)} aria-label="Close">
          <Icon name="x" />
        </button>
        {sheet === 'resume' && (
          <>
            <p className="meta">Resume</p>
            <h2>{PROFILE.name}</h2>
            <p className="panel__desc">{PROFILE.resume.summary}</p>
            <ul className="timeline">
              {PROFILE.resume.experience.map((x, i) => (
                <li key={i}>
                  <span className="timeline__when">{x.when}</span>
                  <strong>{x.what}</strong>
                  <span>{x.note}</span>
                </li>
              ))}
            </ul>
            <a className="btn btn--primary btn--small sheet__action" href={PROFILE.resume.href}>
              <Icon name="download" />
              Download PDF
            </a>
          </>
        )}
        {sheet === 'contact' && (
          <>
            <p className="meta">Contact</p>
            <h2>Get in touch</h2>
            <ul className="contact">
              {PROFILE.contact.map((c) => (
                <li key={c.label}>
                  <span>{c.label}</span>
                  <a href={c.href} target="_blank" rel="noreferrer">
                    {c.value}
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Hints, live region and keyboard shortcuts
// ---------------------------------------------------------------------------
export function Hud() {
  const started = useStore((s) => s.started)
  const selected = useStore((s) => s.selected)
  const hovered = useStore((s) => s.hovered)
  const world = selected ? WORLD_BY_ID[selected] : null
  const hoverWorld = hovered && !selected ? WORLD_BY_ID[hovered] : null

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = store.get()
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'Escape') {
        if (s.sheet) actions.openSheet(null)
        else if (s.activeProject !== null) actions.focusProject(null)
        else if (s.selected) actions.select(null)
        return
      }
      if (s.sheet) return
      if (e.key === 'ArrowRight') actions.step(1)
      else if (e.key === 'ArrowLeft') actions.step(-1)
      else if (/^[1-5]$/.test(e.key)) actions.select(WORLDS[Number(e.key) - 1].id)
      else if (e.key === 'l' || e.key === 'L') actions.toggleLights()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <div className={`hint${started && !selected ? ' is-visible' : ''}`} aria-hidden>
        {hoverWorld ? (
          <span>
            {hoverWorld.name} · {hoverWorld.tagline}
          </span>
        ) : (
          <span>Drag around to look for a world</span>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {world ? `${world.name}. ${world.tagline}` : started ? 'Universe overview' : ''}
      </p>
    </>
  )
}

// ---------------------------------------------------------------------------
// Planet labels: positioned every frame by <LabelProjector> inside the canvas
// ---------------------------------------------------------------------------
export function PlanetLabels() {
  const started = useStore((s) => s.started)
  const selected = useStore((s) => s.selected)
  const hovered = useStore((s) => s.hovered)
  const visible = started && !selected
  return (
    <div className="labels" aria-hidden>
      {WORLDS.map((w) => (
        <div
          key={w.id}
          ref={(el) => {
            if (el) labelEls.set(w.id, el)
            else labelEls.delete(w.id)
          }}
          className={`planet-label${hovered === w.id ? ' is-hovered' : ''}`}
          style={{ opacity: visible ? 1 : 0, ['--c' as string]: w.color }}
        >
          <span className="pixel" aria-hidden />
          <span className="planet-label__name">{w.name}</span>
        </div>
      ))}
    </div>
  )
}
