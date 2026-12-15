# Brag plan: Curiosity Engine

## Answers
- **What is it:** Isha Gupta's portfolio, an explorable solar system where each of five worlds holds one area of her work.
- **Who is it for:** people hiring or collaborating on AI and Earth observation work. It shows them what she builds, not a list of titles.
- **What sets it apart:** the work is in orbit. Satellite tiles, architecture diagrams, code and talk cards float around the world they belong to.
- **Strongest claims:** real results from her projects: 3x faster identification of crop trends, 60% faster data-processing turnaround, 40% less manual review time and 20% fewer PR revision cycles.
- **Visual hook:** her name in large serif type over the five worlds, as the site opens.
- **Real UI shown:** the landing, the overview of five worlds, and Geo Lab, Engineering, AI Frontier and Human Side with their objects presented and the project panel open.
- **Tone:** `polished` (serious, warm, long holds, soft dips).
- **Share caption:** see share-copy.txt.

## Identity
- **Fonts:** Instrument Serif for display, Inter for the interface, JetBrains Mono for meta. All are loaded from the project.
- **Colour:** ink neutrals (#03040a page, #eef0f5 text). The worlds carry the colour.
- **Real assets:** 1920×1080 stills captured from the running app. The opening uses the site's own intro framing.

## Music
100 BPM: a beat is 0.6 s (18 frames) and a bar is 2.4 s. Ten bars make 24 s, and every cut falls on a beat.
The chords are Am, F, C and G, ending on Am. The first bar is pad and pluck only, under the name. On the first cut a soft kick, a round bass, quiet off-beat hats and a light rim come in. A low filtered swell rises into each cut. It's all synthesised in numpy (`work/audio/synth.py`) on that one grid.

## Storyboard (landscape 1920×1080, 30 fps, 24 s)
| # | Time | Scene | Text on screen | Motion |
|---|---|---|---|---|
| 1 | 0.0–2.4 | The universe as the site opens | "Full-stack AI engineer", **Isha Gupta**, "Curiosity Engine" | Text rises; slow push-in toward the worlds |
| 2 | 2.4–6.6 | The universe, slightly dimmed | "Curiosity drives me. Engineering is how I turn it into something real." | Two lines rise in turn |
| 3 | 6.6–9.6 | The universe | "Five worlds, one for each area of my work" | Push-in continues |
| 4 | 9.6–12.0 | Geo Lab: NDVI and true-colour tiles presented | "Crop monitoring dashboards" / "3x faster identification of crop trends" | Slow push-in |
| 5 | 12.0–14.4 | Engineering: geospatial data flow diagram | "Geospatial data platform" / "60% faster data-processing turnaround" | Slow push-in |
| 6 | 14.4–16.8 | AI Frontier: review pipeline diagram | "AI code review agent" / "40% less manual review time" | Slow push-in |
| 7 | 16.8–19.2 | Human Side: poetry card | "Poetry and mentoring" / "20% fewer PR revision cycles" | Slow push-in |
| 8 | 19.2–24.0 | The universe, dimmed | **Isha Gupta**, "Curiosity Engine", "Explore the five worlds" button | Rises, holds, fades out |

Cuts between world scenes dip through the page background: the old scene goes out over 0.2 s, then the new one comes in over 0.3 s. The poster (frame 0) is the settled name frame at 1.8 s.

## Privacy
The site shows no personal data beyond her name, which is the point of the video. Contact details are placeholders, and none appear in the video.
