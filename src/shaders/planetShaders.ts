import { NOISE_GLSL } from './noise'
import type { WorldVariant } from '../data/worlds'

// ---------------------------------------------------------------------------
// One vertex + fragment program per world variant. They share a displacement
// framework (normals recomputed by finite differences on the sphere) and a
// lighting model lit from the central core at uLightPos.
// ---------------------------------------------------------------------------

const VARIANT_DEFINE: Record<WorldVariant, string> = {
  circuit: 'V_CIRCUIT',
  neural: 'V_NEURAL',
  earth: 'V_EARTH',
  bands: 'V_BANDS',
  crystal: 'V_CRYSTAL',
}

const COMMON = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uHover;
uniform float uFocus;
uniform vec3 uColor;
uniform vec3 uAccent;
uniform vec3 uLightPos;
${NOISE_GLSL}

float continents(vec3 d) {
  return fbm(d * 1.35 + uSeed) + 0.04 * snoise(d * 9.0 + uSeed);
}

float heightAt(vec3 d) {
#if defined(V_EARTH)
  float c = continents(d);
  float land = smoothstep(0.04, 0.32, c);
  float mountains = ridged(d * 3.2 + uSeed * 1.7);
  return land * 0.012 + land * land * mountains * 0.026;
#elif defined(V_CIRCUIT)
  float base = fbm3(d * 1.8 + uSeed) * 5.0;
  float terr = floor(base) + smoothstep(0.82, 1.0, fract(base));
  return terr * 0.013;
#elif defined(V_NEURAL)
  return fbm3(d * 2.4 + vec3(0.0, uTime * 0.03, 0.0) + uSeed) * 0.045 + sin(uTime * 0.7) * 0.006;
#elif defined(V_BANDS)
  return snoise(d * 3.0 + uSeed) * 0.006;
#elif defined(V_CRYSTAL)
  vec2 c = cellular(d * 3.2 + uSeed);
  return (c.y - c.x) * 0.07;
#else
  return 0.0;
#endif
}
`

const VERTEX = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vPosW;
varying vec3 vDir;
varying float vHeight;

vec3 displaced(vec3 d) { return d * (1.0 + heightAt(d)); }

void main() {
  vec3 d = normalize(position);
  vec3 t = normalize(cross(d, abs(d.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 b = normalize(cross(d, t));
  float e = 0.0035;
  float h = heightAt(d);
  vec3 p0 = d * (1.0 + h);
  vec3 p1 = displaced(normalize(d + t * e));
  vec3 p2 = displaced(normalize(d + b * e));
  vec3 n = normalize(cross(p1 - p0, p2 - p0));
  if (dot(n, d) < 0.0) n = -n;

  vHeight = h;
  vDir = d;
  vec4 world = modelMatrix * vec4(p0, 1.0);
  vPosW = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

const FRAGMENT = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vPosW;
varying vec3 vDir;
varying float vHeight;

#if defined(V_EARTH)
uniform vec3 uSatN[2];
uniform vec3 uSatU[2];
uniform vec3 uSatV[2];
uniform float uSatA[2];
uniform vec3 uAoi[4];
#endif

const float PI = 3.14159265;
const float TAU = 6.28318530;


void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vPosW);
  vec3 L = normalize(uLightPos - vPosW);
  float ndl = dot(N, L);
  float diff = max(ndl, 0.0);
  float wrap = max((ndl + 0.35) / 1.35, 0.0);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 lightCol = vec3(1.0, 0.92, 0.82);

  vec3 col = vec3(0.0);
  vec3 emit = vec3(0.0);
  vec3 d = vDir;

#if defined(V_EARTH)
  // ---------------- Geo Lab: a living Earth ----------------
  float c = continents(d);
  float land = smoothstep(0.035, 0.05, c);
  float elev = clamp(vHeight / 0.036, 0.0, 1.0);
  float lat = abs(d.y);

  vec3 deep = vec3(0.005, 0.04, 0.10);
  vec3 mid = vec3(0.01, 0.13, 0.24);
  vec3 shallow = vec3(0.04, 0.42, 0.46);
  vec3 ocean = mix(mid, deep, smoothstep(-0.05, -0.35, c));
  ocean = mix(shallow, ocean, smoothstep(0.0, 0.07, 0.045 - c));

  float moist = fbm3(d * 3.1 + 11.0) + (0.35 - lat) * 0.6;
  vec3 desert = vec3(0.60, 0.48, 0.30);
  vec3 grass = vec3(0.16, 0.34, 0.12);
  vec3 forest = vec3(0.04, 0.20, 0.07);
  vec3 rock = vec3(0.32, 0.27, 0.24);
  vec3 snow = vec3(0.90, 0.94, 1.0);
  vec3 landCol = mix(desert, grass, smoothstep(-0.15, 0.15, moist));
  landCol = mix(landCol, forest, smoothstep(0.15, 0.45, moist));
  landCol = mix(landCol, rock, smoothstep(0.35, 0.75, elev));
  float snowAmt = smoothstep(0.78, 0.86, lat + elev * 0.22 + fbm3(d * 9.0) * 0.06);
  landCol = mix(landCol, snow, snowAmt);
  float ice = smoothstep(0.9, 0.95, lat + snoise(d * 7.0) * 0.03);
  vec3 albedo = mix(ocean, landCol, land);
  albedo = mix(albedo, snow, ice);

  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 140.0) * (1.0 - land) * (1.0 - ice) * step(0.0, ndl);
  col = albedo * (diff * 1.25 * lightCol + 0.03) + spec * vec3(1.0, 0.85, 0.6) * 0.4;

  // City lights on the night side
  float night = smoothstep(0.08, -0.2, ndl);
  if (night > 0.01 && land > 0.5) {
    float clusters = smoothstep(0.15, 0.45, fbm3(d * 4.0 + 3.0));
    float lights = pow(max(snoise(d * 70.0 + uSeed) - 0.2, 0.0), 2.0) * clusters * (1.0 - snowAmt);
    emit += vec3(1.0, 0.62, 0.28) * lights * night * 2.2;
  }

  // Graticule (lat / long grid), stronger when focused
  float latA = asin(clamp(d.y, -1.0, 1.0)) / PI * 12.0;
  float lonA = atan(d.z, d.x) / PI * 12.0;
  float g1 = 1.0 - smoothstep(0.0, fwidth(latA) * 1.5, min(fract(latA), 1.0 - fract(latA)));
  float g2 = 1.0 - smoothstep(0.0, fwidth(lonA) * 1.5, min(fract(lonA), 1.0 - fract(lonA)));
  float grid = max(g1, g2);
  emit += uAccent * grid * (0.015 + 0.03 * uFocus);

  // Satellite swaths: each pass reveals a pixelated NDVI raster that decays behind it
  for (int i = 0; i < 2; i++) {
    float across = abs(dot(d, uSatN[i]));
    float a = atan(dot(d, uSatV[i]), dot(d, uSatU[i]));
    float behind = mod(uSatA[i] - a, TAU);
    float inSwath = 1.0 - smoothstep(0.11, 0.14, across);
    float trail = exp(-behind * 0.55) * inSwath;
    float head = exp(-behind * 30.0) * inSwath;
    if (trail > 0.004) {
      vec3 q = floor(d * 90.0) / 90.0;
      float ndvi = clamp(0.5 + fbm3(q * 3.1 + 11.0) * 1.3 + (0.35 - abs(q.y)) * 0.5 - elev * 0.6, 0.0, 1.0);
      vec3 nd = ndvi < 0.5 ? mix(vec3(0.75, 0.12, 0.08), vec3(0.98, 0.84, 0.25), ndvi * 2.0)
                            : mix(vec3(0.98, 0.84, 0.25), vec3(0.08, 0.82, 0.32), ndvi * 2.0 - 1.0);
      float pixelEdge = step(0.88, max(fract(d.x * 90.0), max(fract(d.y * 90.0), fract(d.z * 90.0))));
      float landData = land * (1.0 - snowAmt);
      col = mix(col, nd * (0.35 + 0.65 * wrap), trail * 0.9 * landData);
      emit += nd * trail * landData * 0.6 * (1.0 - pixelEdge * 0.5);
      emit += uAccent * trail * (1.0 - land) * 0.08;
      float scan = smoothstep(0.7, 1.0, fract(a * 40.0)) * trail;
      emit += uAccent * scan * 0.25;
      float edge = smoothstep(0.1, 0.135, across) * inSwath;
      emit += uAccent * edge * trail * 0.9;
    }
    emit += uAccent * head * 2.5;
  }

  // Monitored areas of interest: pulsing rings
  for (int k = 0; k < 4; k++) {
    float dist = acos(clamp(dot(d, uAoi[k]), -1.0, 1.0));
    float ph = fract(uTime * 0.35 + float(k) * 0.27);
    float r = ph * 0.22;
    float ring = (1.0 - smoothstep(0.0, 0.008, abs(dist - r))) * (1.0 - ph);
    float dot0 = 1.0 - smoothstep(0.008, 0.016, dist);
    emit += uAccent * (ring * 1.6 + dot0 * 2.0);
  }

  // Atmospheric rim scattering
  col += mix(vec3(0.25, 0.55, 1.0), uAccent, 0.3) * fres * (0.25 + diff * 0.9);

#elif defined(V_CIRCUIT)
  // ---------------- Engineering: terraced plates + live circuitry ----------------
  vec2 cell = cellular(d * 4.0 + uSeed);
  float seam = 1.0 - smoothstep(0.0, 0.05, cell.y - cell.x);
  float lonA = atan(d.z, d.x) / PI * 28.0;
  float latA = d.y * 18.0;
  vec2 g = vec2(lonA, latA);
  vec2 gi = floor(g);
  vec3 rnd = hash33(vec3(gi, uSeed));
  vec2 gf = fract(g);
  float traceH = (1.0 - smoothstep(0.0, 0.07, abs(gf.y - 0.5))) * step(0.55, rnd.x);
  float traceV = (1.0 - smoothstep(0.0, 0.07, abs(gf.x - 0.5))) * step(0.7, rnd.y);
  float trace = max(traceH, traceV) * step(0.35, snoise(d * 2.5 + uSeed) * 0.5 + 0.5);
  float flow = pow(fract(lonA * 0.08 + latA * 0.05 - uTime * 0.35 + rnd.z), 10.0);
  float node = (1.0 - smoothstep(0.08, 0.16, length(gf - 0.5))) * step(0.86, rnd.z);

  float plateTone = hash33(floor(d * 4.0 + uSeed) + cell.x).x;
  vec3 base = mix(vec3(0.02, 0.05, 0.12), uColor * 0.35, 0.35 + 0.4 * plateTone);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 48.0) * step(0.0, ndl);
  col = base * (diff * 1.2 + 0.05) + spec * vec3(0.7, 0.85, 1.0) * 0.7;
  emit += uAccent * seam * (0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 1.5 + cell.x * 12.0)));
  emit += uAccent * trace * (0.18 + flow * 2.2);
  emit += uAccent * node * (1.2 + sin(uTime * 3.0 + rnd.x * 30.0));
  col += uColor * fres * (0.5 + diff);

#elif defined(V_NEURAL)
  // ---------------- AI Frontier: bioluminescent neural tissue ----------------
  vec3 p = d * 2.2 + uSeed;
  vec3 w = vec3(fbm3(p), fbm3(p + 5.2), fbm3(p + 9.1));
  float n1 = 1.0 - abs(snoise(p * 1.5 + w * 1.3));
  float n2 = 1.0 - abs(snoise(p * 4.2 + w * 2.0 + 3.0));
  float veins = pow(n1, 16.0) + pow(n2, 24.0) * 0.6;
  float fire = smoothstep(0.45, 0.95, snoise(p * 1.1 + w + vec3(0.0, uTime * 0.4, uTime * 0.15)) * 0.5 + 0.5);
  vec2 cl = cellular(p * 3.0 + w);
  float nodes = (1.0 - smoothstep(0.05, 0.14, cl.x)) * fire;
  vec3 base = mix(vec3(0.005, 0.03, 0.025), uColor * 0.3, fbm3(p * 3.0 + w) * 0.5 + 0.5);
  col = base * (wrap * 0.9 + 0.05);
  emit += uAccent * veins * (0.25 + 1.8 * fire);
  emit += mix(uAccent, vec3(1.0), 0.4) * nodes * 1.6;
  col += uColor * fres * (0.6 + 0.6 * diff);

#elif defined(V_BANDS)
  // ---------------- Human Side: warm banded atmosphere ----------------
  float lat = d.y;
  float r = sqrt(max(1.0 - lat * lat, 0.0));
  float lon = atan(d.z, d.x) + uTime * 0.06 * sin(lat * 7.0) + uSeed;
  vec3 q = vec3(cos(lon) * r, lat, sin(lon) * r);
  float warp = fbm(q * 2.2 + vec3(uTime * 0.015, 0.0, 0.0));
  float bands = sin(lat * 13.0 + warp * 2.8);
  float fine = fbm3(q * vec3(3.0, 18.0, 3.0) + warp);
  vec3 deepRose = vec3(0.38, 0.08, 0.14);
  vec3 cream = vec3(1.0, 0.9, 0.78);
  vec3 c1 = mix(deepRose, uColor, smoothstep(-1.0, 0.2, bands));
  c1 = mix(c1, uAccent, smoothstep(0.35, 1.0, bands + fine * 0.4));
  c1 = mix(c1, cream, smoothstep(0.55, 0.9, fine) * 0.35);
  // Storm
  vec3 sc = normalize(vec3(0.6, -0.28, 0.75));
  float sd = distance(q, sc);
  float storm = 1.0 - smoothstep(0.08, 0.22, sd + snoise(q * 12.0 + uTime * 0.1) * 0.03);
  c1 = mix(c1, mix(cream, uColor, 0.4), storm * 0.7);
  col = c1 * (wrap * 1.05 + 0.04);
  // warm subsurface glow along the terminator
  float term = exp(-pow(ndl * 4.0, 2.0));
  emit += uColor * term * 0.25;
  emit += uAccent * fres * 0.6;

#elif defined(V_CRYSTAL)
  // ---------------- Next Frontier: iridescent crystal ----------------
  vec2 cl = cellular(d * 3.2 + uSeed);
  float edges = 1.0 - smoothstep(0.0, 0.045, cl.y - cl.x);
  float facing = max(dot(N, V), 0.0);
  float hue = facing * 1.6 + cl.x * 0.8 + uTime * 0.03;
  vec3 irid = 0.5 + 0.5 * cos(TAU * (hue + vec3(0.0, 0.33, 0.67)));
  vec3 base = mix(uColor * 0.35, irid * uColor * 1.4, 0.45);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 120.0) * step(0.0, ndl);
  col = base * (diff * 1.1 + 0.08) + spec * vec3(1.0) * 1.4;
  float nebula = pow(fbm(d * 2.0 + vec3(0.0, uTime * 0.04, 0.0)) * 0.5 + 0.5, 3.0);
  emit += mix(uColor, uAccent, nebula) * nebula * 1.2 * (1.0 - facing * 0.5);
  emit += uAccent * edges * (0.4 + 0.4 * sin(uTime * 1.2 + cl.x * 20.0));
  col += irid * fres * 0.8;
#endif

  emit *= 1.0 + uHover * 0.7;
  col += uAccent * fres * uHover * 0.6;
  gl_FragColor = vec4(col + emit, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

export function planetProgram(variant: WorldVariant) {
  const define = `#define ${VARIANT_DEFINE[variant]}\n`
  return {
    vertexShader: define + COMMON + VERTEX,
    fragmentShader: define + COMMON + FRAGMENT,
  }
}

// ---------------------------------------------------------------------------
// Atmosphere shell: back-faces of a slightly larger sphere, additive.
// ---------------------------------------------------------------------------
export const atmosphereVertex = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vPosW = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const atmosphereFragment = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uLightPos;
uniform float uIntensity;
uniform float uEdge;
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vPosW);
  vec3 L = normalize(uLightPos - vPosW);
  float c = clamp(-dot(N, V) / uEdge, 0.0, 1.0);
  float glow = pow(c, 2.6);
  float lit = 0.35 + 0.65 * smoothstep(-0.5, 0.6, dot(N, L));
  gl_FragColor = vec4(uColor * glow * lit * uIntensity, 1.0);
}
`

// ---------------------------------------------------------------------------
// Earth cloud layer.
// ---------------------------------------------------------------------------
export const cloudVertex = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vPosW;
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vPosW = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const cloudFragment = /* glsl */ `
uniform float uTime;
uniform vec3 uLightPos;
${NOISE_GLSL}
varying vec3 vNormalW;
varying vec3 vPosW;
varying vec3 vDir;
void main() {
  vec3 d = vDir;
  vec3 w = vec3(fbm3(d * 2.0 + uTime * 0.01), fbm3(d * 2.0 + 7.0), 0.0);
  float n = fbm(d * 3.2 + w * 0.9 + vec3(uTime * 0.012, 0.0, 0.0));
  float bandMask = 0.75 + 0.25 * cos(d.y * 9.0);
  float a = smoothstep(0.08, 0.5, n * bandMask);
  vec3 N = normalize(vNormalW);
  vec3 L = normalize(uLightPos - vPosW);
  float diff = max(dot(N, L), 0.0);
  vec3 col = vec3(1.0) * (diff * 1.1 + 0.03);
  gl_FragColor = vec4(col, a * 0.75);
  #include <colorspace_fragment>
}
`
