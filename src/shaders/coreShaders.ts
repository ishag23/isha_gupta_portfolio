import { NOISE_GLSL } from './noise'

// The central organic planet: a breathing, domain-warped body threaded with
// bioluminescent veins. It is self-luminous and is the light source of the
// universe.

const CORE_COMMON = /* glsl */ `
uniform float uTime;
uniform float uPulse;   // 0..1, spikes when a world is selected
uniform float uHover;
${NOISE_GLSL}

float coreHeight(vec3 d) {
  float slow = uTime * 0.05;
  float h = fbm3(d * 1.3 + vec3(slow, -slow * 0.6, slow * 0.4)) * 0.09;
  h += ridged(d * 2.4 + vec3(0.0, slow, 0.0)) * 0.035;
  h += sin(uTime * 0.6 + d.y * 3.0) * 0.008;
  return h * (1.0 + uPulse * 0.6);
}
`

export const coreVertex = /* glsl */ `
${CORE_COMMON}
varying vec3 vNormalW;
varying vec3 vPosW;
varying vec3 vDir;
varying float vHeight;

vec3 displaced(vec3 d) { return d * (1.0 + coreHeight(d)); }

void main() {
  vec3 d = normalize(position);
  vec3 t = normalize(cross(d, abs(d.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 b = normalize(cross(d, t));
  float e = 0.004;
  float h = coreHeight(d);
  vec3 p0 = d * (1.0 + h);
  vec3 n = normalize(cross(displaced(normalize(d + t * e)) - p0, displaced(normalize(d + b * e)) - p0));
  if (dot(n, d) < 0.0) n = -n;
  vHeight = h;
  vDir = d;
  vec4 world = modelMatrix * vec4(p0, 1.0);
  vPosW = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

export const coreFragment = /* glsl */ `
${CORE_COMMON}
varying vec3 vNormalW;
varying vec3 vPosW;
varying vec3 vDir;
varying float vHeight;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vPosW);
  float facing = max(dot(N, V), 0.0);
  float fres = pow(1.0 - facing, 2.5);

  vec3 p = vDir * 1.6;
  float t = uTime * 0.04;
  vec3 q = vec3(fbm3(p + vec3(t, 0.0, 0.0)), fbm3(p + vec3(5.2, 1.3, t)), fbm3(p + vec3(1.7, t, 9.2)));
  vec3 r = vec3(fbm3(p + 3.0 * q + vec3(1.7, 9.2, 0.0) + t),
                fbm3(p + 3.0 * q + vec3(8.3, 2.8, 0.0) - t), 0.0);
  float f = fbm(p + 3.0 * r.xyx);

  // Body: a banked ember, dark crust over warm folds
  vec3 deep = vec3(0.04, 0.015, 0.01);
  vec3 flesh = vec3(0.34, 0.1, 0.05);
  vec3 ember = vec3(0.95, 0.38, 0.12);
  vec3 body = mix(deep, flesh, smoothstep(-0.4, 0.5, f));
  body = mix(body, ember, smoothstep(0.35, 0.8, f + length(q) * 0.3) * 0.55);

  // Fine hot seams, two scales, with slow pulses travelling along them
  float v1 = pow(1.0 - abs(snoise(p * 1.8 + q * 2.4)), 22.0);
  float v2 = pow(1.0 - abs(snoise(p * 4.5 + r.xyx * 2.0 + 7.0)), 30.0);
  float travel = 0.5 + 0.5 * sin(uTime * 1.6 - length(q) * 14.0 + f * 9.0);
  float pulse = 0.35 + 0.65 * travel;
  vec3 veinA = vec3(1.0, 0.78, 0.5);
  vec3 veinB = vec3(1.0, 0.5, 0.2);
  vec3 veinCol = mix(veinA, veinB, smoothstep(-0.25, 0.25, q.x - q.z));
  vec3 veins = veinCol * (v1 * 1.0 + v2 * 0.45) * pulse;

  // Glowing pores
  vec2 cl = cellular(p * 3.5 + q * 1.5);
  float pores = (1.0 - smoothstep(0.04, 0.13, cl.x)) * smoothstep(0.1, 0.6, f + 0.3);
  vec3 poreCol = vec3(1.0, 0.75, 0.45) * pores * (0.6 + 0.4 * sin(uTime * 2.0 + cl.y * 20.0));

  // Subsurface: brighter where we look straight in
  vec3 inner = mix(vec3(0.5, 0.16, 0.08), vec3(1.0, 0.58, 0.3), f * 0.5 + 0.5) * pow(facing, 3.0) * 0.35;

  vec3 rim = vec3(1.0, 0.62, 0.38) * fres * 0.6;

  vec3 col = body * 0.75 + inner * 0.8 + veins + poreCol * 0.45 + rim;
  col *= 1.0 + uPulse * 0.6 + uHover * 0.25;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

// Soft additive halo drawn on a camera-facing plane.
export const haloVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const haloFragment = /* glsl */ `
uniform float uTime;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uIntensity;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float a = atan(p.y, p.x);
  float rays = 0.5 + 0.5 * snoise(vec3(cos(a) * 2.0, sin(a) * 2.0, uTime * 0.08));
  // A tight, quiet corona: light falling off the star, not a nebula
  float glow = exp(-r * 5.5) * 0.9 + exp(-r * 12.0) * 0.4;
  glow += rays * exp(-r * 7.0) * 0.12;
  glow *= smoothstep(1.0, 0.6, r);
  vec3 col = mix(uColorA, uColorB, smoothstep(0.1, 0.8, r));
  gl_FragColor = vec4(col * glow * uIntensity, 1.0);
}
`
