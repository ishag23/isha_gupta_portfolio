import { NOISE_GLSL } from './noise'

// ---------------------------------------------------------------------------
// Satellite imagery tile: a procedural agricultural landscape (field parcels,
// hedgerows, a river, a town and forest) rendered as one of three products.
// ---------------------------------------------------------------------------

export const imageryVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const imageryFragment = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uAppear;   // 0..1 scan-in
uniform float uHover;    // 0..1
uniform float uDim;      // 0..1, when another artifact is presented
uniform int uMode;       // 0 ndvi, 1 truecolor, 2 change
uniform vec3 uAccent;
varying vec2 vUv;
${NOISE_GLSL}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

// (F1, F2 - F1, cell id hash)
vec3 voronoi(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float f1 = 8.0, f2 = 8.0;
  vec2 id = vec2(0.0);
  for (int y = -1; y <= 1; y++)
  for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 o = 0.15 + 0.7 * hash22(i + g);
    vec2 r = g + o - f;
    float d = max(abs(r.x), abs(r.y) * 1.25);   // boxy parcels
    if (d < f1) { f2 = f1; f1 = d; id = i + g; } else if (d < f2) { f2 = d; }
  }
  return vec3(f1, f2 - f1, hash12(id + uSeed));
}

vec3 ndviRamp(float v) {
  vec3 a = vec3(0.55, 0.10, 0.07);
  vec3 b = vec3(0.93, 0.80, 0.28);
  vec3 c = vec3(0.10, 0.62, 0.22);
  vec3 d = vec3(0.02, 0.32, 0.12);
  if (v < 0.35) return mix(a, b, v / 0.35);
  if (v < 0.7) return mix(b, c, (v - 0.35) / 0.35);
  return mix(c, d, (v - 0.7) / 0.3);
}

struct Land {
  float water;
  float urban;
  float forest;
  float hedge;
  float field;    // field id hash
  float tex;      // within-field texture
};

Land landAt(vec2 q, float growUrban) {
  Land L;
  vec2 p = q * 2.0 + uSeed;
  float t = fbm3(vec3(p * 1.4, uSeed));
  float rv = abs(q.y - 0.58 - 0.16 * sin(q.x * 5.0 + uSeed) - 0.05 * snoise(vec3(q * 5.0, uSeed)));
  L.water = 1.0 - smoothstep(0.012, 0.02, rv);
  float town = snoise(vec3(q * 2.0 + 3.1, uSeed + 4.0)) + growUrban;
  L.urban = smoothstep(0.42, 0.5, town) * (1.0 - L.water);
  L.forest = smoothstep(0.18, 0.24, t) * (1.0 - L.urban) * (1.0 - L.water);
  vec2 fp = mat2(0.96, -0.28, 0.28, 0.96) * (q * vec2(7.0, 9.0));
  vec3 v = voronoi(fp);
  L.hedge = 1.0 - smoothstep(0.02, 0.05, v.y);
  L.field = v.z;
  L.tex = snoise(vec3(q * 60.0, v.z * 10.0)) * 0.5 + 0.5;
  return L;
}

vec3 trueColour(Land L, vec2 q) {
  vec3 crops[4];
  crops[0] = vec3(0.30, 0.42, 0.16);
  crops[1] = vec3(0.55, 0.50, 0.28);
  crops[2] = vec3(0.20, 0.34, 0.12);
  crops[3] = vec3(0.46, 0.36, 0.22);
  int k = int(floor(L.field * 4.0));
  vec3 crop = k == 0 ? crops[0] : k == 1 ? crops[1] : k == 2 ? crops[2] : crops[3];
  // Rows / tramlines
  crop *= 0.88 + 0.12 * L.tex;
  vec3 col = crop;
  col = mix(col, vec3(0.16, 0.2, 0.12), L.hedge * 0.8);
  col = mix(col, vec3(0.06, 0.16, 0.07) * (0.8 + 0.4 * L.tex), L.forest);
  float blocks = step(0.5, hash12(floor(q * 90.0)));
  col = mix(col, mix(vec3(0.48, 0.47, 0.46), vec3(0.66, 0.58, 0.52), blocks), L.urban);
  col = mix(col, vec3(0.04, 0.11, 0.17), L.water);
  return col;
}

vec3 ndviColour(Land L) {
  // Each parcel follows its own growth curve through the season.
  float season = 0.5 + 0.5 * sin(uTime * 0.45 + L.field * 6.2831);
  float v = mix(0.25, 0.85, season) + (L.tex - 0.5) * 0.12;
  v = mix(v, 0.88 + (L.tex - 0.5) * 0.08, L.forest);
  v = mix(v, 0.08, L.urban);
  v = mix(v, 0.45, L.hedge * 0.5);
  vec3 col = ndviRamp(clamp(v, 0.0, 1.0));
  col = mix(col, vec3(0.03, 0.05, 0.16), L.water);
  return col;
}

void main() {
  vec2 uv = vUv;
  // Raster pixels
  vec2 q = (floor(uv * 128.0) + 0.5) / 128.0;

  vec3 col;
  if (uMode == 0) {
    col = ndviColour(landAt(q, 0.0));
  } else if (uMode == 1) {
    col = trueColour(landAt(q, 0.0), q);
    // Thin cloud
    float cl = smoothstep(0.25, 0.7, fbm3(vec3(q * 3.0 + vec2(uTime * 0.01, 0.0), 9.0)));
    col = mix(col, vec3(0.9), cl * 0.55);
  } else {
    Land before = landAt(q, 0.0);
    Land after = landAt(q, 0.22);
    float changed = clamp(after.urban - before.urban, 0.0, 1.0);
    float split = 0.5 + 0.36 * sin(uTime * 0.4);
    bool right = uv.x > split;
    col = right ? trueColour(after, q) : trueColour(before, q);
    if (right) {
      float blink = 0.6 + 0.4 * sin(uTime * 3.0);
      // Outline changed areas: edge of the mask, sampled at neighbours
      float e = 1.0 / 128.0;
      float n = clamp(landAt(q + vec2(e, 0.0), 0.22).urban - landAt(q + vec2(e, 0.0), 0.0).urban, 0.0, 1.0);
      float s = clamp(landAt(q + vec2(0.0, e), 0.22).urban - landAt(q + vec2(0.0, e), 0.0).urban, 0.0, 1.0);
      float edge = step(0.5, abs(changed - n) + abs(changed - s));
      col = mix(col, vec3(1.0, 0.18, 0.12), changed * 0.45 * blink);
      col = mix(col, vec3(1.0, 0.3, 0.2), edge * 0.9);
    }
    float line = 1.0 - smoothstep(0.0, 0.004, abs(uv.x - split));
    col += uAccent * line * 1.5;
  }

  // Sensor look: slight vignette and moving scanline
  col *= 0.9 + 0.1 * smoothstep(0.75, 0.3, length(uv - 0.5));
  col += uAccent * 0.05 * smoothstep(0.004, 0.0, abs(fract(uv.y - uTime * 0.05) - 0.5));

  // HUD frame: thin border plus corner brackets
  vec2 b = min(uv, 1.0 - uv);
  float border = 1.0 - smoothstep(0.0, 0.006, min(b.x, b.y));
  float bracket = (1.0 - smoothstep(0.012, 0.02, min(b.x, b.y))) * step(min(b.x, b.y), 0.02)
                * step(max(b.x, b.y), 0.12);
  col = mix(col, uAccent, border * (0.35 + 0.65 * uHover));
  col += uAccent * bracket * (1.2 + uHover);

  // Scan-in reveal from the top, with a bright leading edge
  float edgeY = 1.0 - uAppear * 1.08;
  float shown = smoothstep(edgeY - 0.002, edgeY + 0.002, uv.y);
  float lead = exp(-abs(uv.y - edgeY) * 90.0) * step(uAppear, 0.999);
  col = col * shown + uAccent * lead * 2.0;

  col *= (0.82 + 0.25 * uHover) * (1.0 - uDim * 0.55);
  float alpha = max(shown, lead) * smoothstep(0.0, 0.08, uAppear) * (1.0 - uDim * 0.45);
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`

// ---------------------------------------------------------------------------
// Canvas-texture panels (code, diagram nodes, captions) with reveal + hover.
// ---------------------------------------------------------------------------
export const panelVertex = imageryVertex

export const panelFragment = /* glsl */ `
uniform sampler2D uMap;
uniform float uAppear;   // 0..1
uniform float uHover;
uniform float uDim;
uniform float uRows;     // >0: reveal row-by-row (typing), rows of text in the texture
uniform float uRowTop;   // uv.y (from top) where row 0 starts
uniform float uRowH;     // row height in uv
uniform float uTime;
uniform float uCaretX;   // uv.x where code lines start
uniform vec3 uAccent;
varying vec2 vUv;
void main() {
  vec4 tex = texture2D(uMap, vUv);
  float a = tex.a;
  vec3 col = tex.rgb;
  if (uRows > 0.0) {
    float yTop = 1.0 - vUv.y;
    float row = (yTop - uRowTop) / uRowH;
    float visibleRows = uAppear * (uRows + 1.0);
    float rowMask = row < 0.0 ? 1.0 : step(row, visibleRows - 1.0);
    // Text rows fade in; the panel chrome is always drawn
    float isText = step(0.0, row);
    a *= mix(1.0, rowMask, isText);
    // caret
    float caretRow = floor(visibleRows);
    float caret = step(abs(row - caretRow - 0.5), 0.42) * step(vUv.x, uCaretX + 0.012) * step(uCaretX, vUv.x)
                * step(0.5, fract(uTime * 1.6)) * step(uAppear, 0.999) * isText;
    col = mix(col, uAccent, caret);
    a = max(a, caret);
    a *= smoothstep(0.0, 0.1, uAppear);
  } else {
    a *= uAppear;
  }
  col *= (0.9 + 0.3 * uHover) * (1.0 - uDim * 0.55);
  a *= 1.0 - uDim * 0.45;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}
`
