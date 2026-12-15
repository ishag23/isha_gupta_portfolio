# Curiosity Engine

An explorable 3D portfolio: a central organic planet and five worlds, all rendered in real time with procedural geometry and custom GLSL.

Built with Vite · React 19 · Three.js · React Three Fiber · GSAP.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
```

Requires Node 20.16 or newer. Vite is pinned to 6 because Vite 8 needs Node 20.19+.

## Editing content

- `src/data/worlds.ts`: world names, positions, colours and **projects** (currently placeholder copy)
- `src/data/profile.ts`: name, intro, resume and contact links (placeholder)

## Structure

| Layer | Files |
| --- | --- |
| Experience (HTML UI) | `src/ui/Interface.tsx`, `src/styles.css` |
| Interaction | `src/scene/CameraRig.tsx` (GSAP shots, Bézier flights, parallax, drag-orbit), `src/state/store.ts` |
| Rendering | `src/scene/*`, `src/shaders/*` |

### Shaders

- `noise.ts`: simplex, fbm, ridged and cellular noise
- `coreShaders.ts`: central star (domain-warped ember body, hot seams, pores, a tight corona)
- `planetShaders.ts`: one program per world via `#define`:
  - **circuit** (Engineering): terraced plates, glowing seams, circuit traces
  - **neural** (AI Frontier): bioluminescent veins and firing synapses
  - **earth** (Geo Lab): terrain displacement, biomes, ocean glint, city lights, satellite swaths revealing an NDVI raster, pulsing areas of interest
  - **bands** (Human Side): banded atmosphere with differential rotation and a storm
  - **crystal** (Next Frontier): iridescent facets, inner nebula, ring system
- `fxShaders.ts`: dust, orbit paths, energy links, rings

## Project objects

When a world is in focus, each project's `artifacts` (in `src/data/worlds.ts`) launch from the planet and float beside it, tethered by a downlink:

- `imagery`: a procedural satellite tile, either `ndvi`, `truecolor` or `change` (before/after with outlined new development)
- `diagram`: an architecture graph of node cards with packets flowing along the connectors (`x` = stage, `y` = lane)
- `code`: a syntax-highlighted panel that types itself in
- `card`: a warm editorial card that sways gently, styled `talk` (16:9 slide), `essay` or `quote`

Hovering an object highlights its project card and the reverse. Clicking an object, or the card's "View …" button, presents that project's objects up close next to the panel, behind a darkening veil. A project with two objects shows them side by side. Esc, or a click on empty space, sends them back into orbit.

Code lives in `src/scene/artifacts/` (layout in `ArtifactLayer.tsx`) and `src/shaders/artifactShaders.ts`.

## Controls

Click a world or use keys `1`–`5`, `←`/`→` to step between worlds, and `Esc` to go back a level. Drag to orbit, on mouse or touch.

## Performance and accessibility

- **Lite render** (automatic on small touch devices, with weak CPUs, or when the frame rate drops, or with `?quality=low`): lower geometry detail, fewer particles, lower DPR, and no post-processing.
- **Reduced motion** follows the OS setting: short direct camera moves, no parallax or drift, and slowed shader time.
- **Lights pull cord** (hangs from the top right; drag it down, click it, or press L): the sky eases from near-black to deep blue, and about 9,000 more stars switch on one after another, most of them in a tilted milky band.
- **Sound** (`src/audio/sound.ts`, mute button in the nav, remembered between visits): all synthesised with the Web Audio API, so there are no audio files. A low ambient bed that opens up inside a world, a whoosh and a note for each world on arrival, a click and chime for the pull cord, and soft star twinkles while the lights are on. It starts on the first click or key press, as browsers require.
- GSAP is stepped from the R3F render loop, so camera flights keep real-time duration on slow devices.

## Landing and launch video

- **Landing** (`Landing` in `src/ui/Interface.tsx`): the page opens on the name and "Curiosity Engine" over the live universe. Scrolling down fades the text and flies the camera out to the five worlds. "Explore the five worlds" or a key from 1 to 5 does the same.
- **Launch video** (`brag-output/`): a 24-second tour made with [/brag](https://github.com/latent-spaces/brag). `brag-plan.md` holds the storyboard, `composition/index.html` holds the edit (the site's own type over captures of the running site), and `share-copy.txt` holds a caption to post with it. The soundtrack is synthesised in `brag-output/work/audio/synth.py`.

- **Project videos** (`brag-output/projects/`): one short video for each AI Frontier and Geo Lab project (17 s; Jarvis is 24 s and uses her demo clip with its sound) (AI code review agent, Jarvis, Crop monitoring dashboards, GIS analysis tools), also made with /brag. Each folder holds `brag.mp4`, its poster and share copy. `composition/index.html?p=review|jarvis|crop|gis` builds each one from the project's data in `src/data/worlds.ts` and the site's own diagram and code visuals. Copies in `public/media/` play inside the project cards, through the optional `video` field on a project.

## Design notes

The interface follows a design pass based on [unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), CC BY 4.0.

- The planets carry the colour. The interface chrome stays on one ink-tinted neutral ramp, with an off-white primary button.
- Each world is marked by a single square "pixel", like one cell of a raster. It's the only colour in the chrome.
- Copy is plain and specific: what each area of work is, without metaphors or hype.
- Type is Inter for the interface, JetBrains Mono for meta, and Instrument Serif only for large headings. Nothing is uppercase or italic.
- Motion uses one easing curve, and entrances are short fades. There are no glows, gradients or looping decoration in the chrome.
