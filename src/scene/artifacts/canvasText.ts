import * as THREE from 'three'
import type { CardArtifact, CodeArtifact } from '../../data/worlds'

const MONO = '"JetBrains Mono", ui-monospace, monospace'
const SANS = 'Inter, system-ui, sans-serif'
const SERIF = '"Instrument Serif", Georgia, serif'

let fontsReady: Promise<unknown> | null = null
function whenFontsReady() {
  if (!fontsReady) {
    fontsReady =
      typeof document !== 'undefined' && document.fonts
        ? Promise.all([
            document.fonts.load(`500 32px ${SANS}`),
            document.fonts.load(`400 24px ${MONO}`),
            document.fonts.load(`500 24px ${MONO}`),
            document.fonts.load(`400 64px ${SERIF}`),
            document.fonts.load(`italic 400 64px ${SERIF}`),
          ]).catch(() => undefined)
        : Promise.resolve()
  }
  return fontsReady
}

/** Canvas-backed texture, redrawn once web fonts are available. */
function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  draw(ctx)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  whenFontsReady().then(() => {
    ctx.clearRect(0, 0, w, h)
    draw(ctx)
    tex.needsUpdate = true
  })
  return tex
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function rgba(hex: string, a: number) {
  const c = new THREE.Color(hex)
  return `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, ${a})`
}

// ---------------------------------------------------------------------------
// Caption strip under an imagery tile
// ---------------------------------------------------------------------------
export function captionTexture(left: string, right: string, accent: string) {
  const W = 1024
  const H = 84
  return {
    aspect: W / H,
    texture: canvasTexture(W, H, (ctx) => {
      ctx.font = `500 38px ${MONO}`
      ctx.textBaseline = 'middle'
      ctx.fillStyle = accent
      ctx.fillText(left, 4, H / 2)
      ctx.font = `400 30px ${MONO}`
      ctx.fillStyle = 'rgba(232, 235, 250, 0.6)'
      ctx.textAlign = 'right'
      ctx.fillText(right, W - 4, H / 2)
    }),
  }
}

// ---------------------------------------------------------------------------
// Diagram node card
// ---------------------------------------------------------------------------
export function nodeTexture(label: string, sub: string | undefined, accent: string) {
  const W = 420
  const H = 168
  return {
    aspect: W / H,
    texture: canvasTexture(W, H, (ctx) => {
      roundRect(ctx, 3, 3, W - 6, H - 6, 26)
      ctx.fillStyle = 'rgba(8, 11, 26, 0.86)'
      ctx.fill()
      ctx.lineWidth = 3
      ctx.strokeStyle = rgba(accent, 0.4)
      ctx.stroke()
      // accent pip
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.arc(34, 52, 7, 0, Math.PI * 2)
      ctx.fill()
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#eef0fb'
      ctx.font = `500 38px ${SANS}`
      ctx.fillText(label, 56, 54)
      if (sub) {
        ctx.font = `400 24px ${MONO}`
        ctx.fillStyle = 'rgba(232, 235, 250, 0.55)'
        ctx.fillText(sub, 28, 114)
      }
    }),
  }
}

/** Frosted backplate for a presented diagram. */
export function glassTexture(accent: string) {
  const W = 512
  const H = 300
  return canvasTexture(W, H, (ctx) => {
    roundRect(ctx, 2, 2, W - 4, H - 4, 22)
    ctx.fillStyle = 'rgba(6, 8, 20, 0.82)'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = rgba(accent, 0.3)
    ctx.stroke()
  })
}

export function diagramCaptionTexture(text: string, _accent?: string) {
  const W = 1024
  const H = 64
  return {
    aspect: W / H,
    texture: canvasTexture(W, H, (ctx) => {
      ctx.font = `500 30px ${MONO}`
      ctx.textBaseline = 'middle'
      ctx.fillStyle = 'rgba(232, 235, 250, 0.62)'
      ctx.fillText(text, 4, H / 2)
    }),
  }
}

// ---------------------------------------------------------------------------
// Code panel with lightweight syntax highlighting
// ---------------------------------------------------------------------------
const KEYWORDS: Record<CodeArtifact['language'], string[]> = {
  go: ['func', 'return', 'if', 'err', 'nil', 'var', 'for', 'range', 'go', 'defer', 'string', 'error'],
  python: ['def', 'return', 'for', 'in', 'try', 'except', 'continue', 'if', 'else', 'import', 'from', 'float'],
  glsl: ['float', 'vec2', 'vec3', 'vec4', 'uniform', 'varying', 'void', 'return', 'for', 'int'],
  sql: ['SELECT', 'FROM', 'WHERE', 'JOIN', 'GROUP', 'BY', 'ORDER', 'AS', 'ON', 'AND'],
  ts: ['const', 'let', 'function', 'return', 'export', 'import', 'from', 'if', 'else', 'new'],
}

const THEME = {
  text: '#d8dcf0',
  keyword: '#c792ea',
  string: '#c3e88d',
  number: '#f78c6c',
  comment: 'rgba(200, 210, 255, 0.38)',
  call: '#82aaff',
  punct: 'rgba(216, 220, 240, 0.6)',
}

function tokenize(line: string, lang: CodeArtifact['language']) {
  const out: { text: string; color: string }[] = []
  const commentStart = lang === 'python' ? line.indexOf('#') : line.indexOf('//')
  const code = commentStart >= 0 ? line.slice(0, commentStart) : line
  const comment = commentStart >= 0 ? line.slice(commentStart) : ''
  const re = /("[^"]*"|'[^']*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|\s+|.)/g
  const kws = new Set(KEYWORDS[lang])
  let m: RegExpExecArray | null
  while ((m = re.exec(code))) {
    const t = m[0]
    let color = THEME.text
    if (/^["']/.test(t)) color = THEME.string
    else if (/^\d/.test(t)) color = THEME.number
    else if (kws.has(t)) color = THEME.keyword
    else if (/^[A-Za-z_]/.test(t) && code[m.index + t.length] === '(') color = THEME.call
    else if (/^[^\sA-Za-z0-9_]/.test(t)) color = THEME.punct
    out.push({ text: t, color })
  }
  if (comment) out.push({ text: comment, color: THEME.comment })
  return out
}

export function codeTexture(art: CodeArtifact, accent: string) {
  const W = 1400
  const header = 76
  const padTop = 28
  const rowH = 44
  const padBottom = 30
  const H = header + padTop + art.lines.length * rowH + padBottom
  const gutter = 92
  const texture = canvasTexture(W, H, (ctx) => {
    roundRect(ctx, 3, 3, W - 6, H - 6, 28)
    ctx.fillStyle = 'rgba(7, 9, 22, 0.9)'
    ctx.fill()
    ctx.lineWidth = 3
    ctx.strokeStyle = rgba(accent, 0.45)
    ctx.stroke()
    // header
    ctx.save()
    roundRect(ctx, 3, 3, W - 6, header, 28)
    ctx.clip()
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)'
    ctx.fillRect(0, 0, W, header)
    ctx.restore()
    ctx.textBaseline = 'middle'
    ctx.font = `500 24px ${MONO}`
    ctx.fillStyle = 'rgba(232, 235, 250, 0.7)'
    ctx.fillText(art.filename, 40, header / 2 + 2)
    ctx.textAlign = 'right'
    ctx.fillStyle = 'rgba(232, 235, 250, 0.4)'
    ctx.fillText(art.language, W - 40, header / 2 + 2)
    ctx.textAlign = 'left'

    ctx.font = `400 24px ${MONO}`
    art.lines.forEach((line, i) => {
      const y = header + padTop + i * rowH + rowH / 2
      ctx.fillStyle = 'rgba(200, 210, 255, 0.25)'
      ctx.textAlign = 'right'
      ctx.fillText(String(i + 1), gutter - 24, y)
      ctx.textAlign = 'left'
      let x = gutter
      for (const tok of tokenize(line, art.language)) {
        ctx.fillStyle = tok.color
        ctx.fillText(tok.text, x, y)
        x += ctx.measureText(tok.text).width
      }
    })
  })
  return {
    texture,
    aspect: W / H,
    rows: art.lines.length,
    rowTop: (header + padTop) / H,
    rowH: rowH / H,
    caretX: gutter / W,
  }
}

// ---------------------------------------------------------------------------
// Human cards: talk slide, essay and quote
// ---------------------------------------------------------------------------
export const CARD_PIXELS: Record<CardArtifact['style'], { w: number; h: number }> = {
  talk: { w: 1600, h: 900 },
  essay: { w: 1040, h: 1300 },
  quote: { w: 1040, h: 1300 },
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line)
      line = word
    } else line = test
  }
  if (line) lines.push(line)
  return lines
}

/** Shrinks the font until the wrapped text fits in maxLines. */
function fitText(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, start: number, maxWidth: number, maxLines: number) {
  let px = start
  let lines: string[]
  do {
    ctx.font = font(px)
    lines = wrap(ctx, text, maxWidth)
    px -= 4
  } while (lines.length > maxLines && px > 20)
  return { lines, px: px + 4 }
}

export function cardTexture(art: CardArtifact, accent: string, color: string) {
  const { w: W, h: H } = CARD_PIXELS[art.style]
  const pad = art.style === 'talk' ? 96 : 84
  const texture = canvasTexture(W, H, (ctx) => {
    // Warm, dark card: one solid surface and a hairline
    roundRect(ctx, 3, 3, W - 6, H - 6, 36)
    ctx.fillStyle = 'rgba(28, 22, 22, 0.96)'
    ctx.fill()
    roundRect(ctx, 3, 3, W - 6, H - 6, 36)
    ctx.lineWidth = 3
    ctx.strokeStyle = 'rgba(239, 233, 222, 0.12)'
    ctx.stroke()

    const META = 'rgba(239, 233, 222, 0.55)'
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'left'
    const inner = W - pad * 2

    if (art.style === 'talk') {
      ctx.font = `400 30px ${MONO}`
      ctx.fillStyle = META
      ctx.fillText(art.meta, pad, pad + 20)
      const t = fitText(ctx, art.title, (px) => `400 ${px}px ${SERIF}`, 132, inner * 0.9, 2)
      t.lines.forEach((l, i) => {
        ctx.fillStyle = '#fff4ee'
        ctx.fillText(l, pad, pad + 220 + i * t.px * 1.02)
      })
      if (art.body) {
        ctx.font = `400 36px ${SANS}`
        ctx.fillStyle = 'rgba(255, 236, 228, 0.68)'
        wrap(ctx, art.body, inner * 0.8)
          .slice(0, 2)
          .forEach((l, i) => ctx.fillText(l, pad, H - pad - 48 + i * 48))
      }
      return
    }

    if (art.style === 'essay') {
      ctx.font = `400 28px ${MONO}`
      ctx.fillStyle = META
      ctx.fillText(art.meta, pad, pad + 20)
      const t = fitText(ctx, art.title, (px) => `400 ${px}px ${SERIF}`, 112, inner, 5)
      t.lines.forEach((l, i) => {
        ctx.fillStyle = '#fff4ee'
        ctx.fillText(l, pad, pad + 200 + i * t.px * 1.05)
      })
      if (art.body) {
        ctx.font = `400 34px ${SANS}`
        ctx.fillStyle = 'rgba(255, 236, 228, 0.66)'
        const lines = wrap(ctx, art.body, inner).slice(0, 4)
        lines.forEach((l, i) => ctx.fillText(l, pad, H - pad - 110 - (lines.length - 1 - i) * 48))
      }
      ctx.font = `500 32px ${SANS}`
      ctx.fillStyle = accent
      ctx.fillText('Read the essay', pad, H - pad)
      return
    }

    // quote
    ctx.font = `400 220px ${SERIF}`
    ctx.fillStyle = rgba(color, 0.7)
    ctx.fillText('\u201C', pad - 10, pad + 170)
    const q = fitText(ctx, art.title, (px) => `400 ${px}px ${SERIF}`, 88, inner, 7)
    q.lines.forEach((l, i) => {
      ctx.fillStyle = '#fff4ee'
      ctx.fillText(l, pad, pad + 320 + i * q.px * 1.12)
    })
    ctx.font = `400 30px ${MONO}`
    ctx.fillStyle = META
    ctx.fillText(art.meta, pad, H - pad)
  })
  return { texture, aspect: W / H }
}
