// Particles, orbit lines, energy links and rings.

export const dustVertex = /* glsl */ `
uniform float uTime;
uniform float uPixelRatio;
uniform float uSize;
uniform float uGain; // overall brightness of the layer
uniform float uOn;   // 0..1: how far the light switch has turned this layer on
attribute float aScale;
attribute float aPhase;
attribute vec3 aColor;
varying vec3 vColor;
varying float vTwinkle;
void main() {
  vec3 p = position;
  // slow differential swirl around the core (inner particles move faster)
  float r = length(p.xz);
  float ang = uTime * 0.025 * (2.5 / (r + 1.5));
  float s = sin(ang), c = cos(ang);
  p.xz = mat2(c, -s, s, c) * p.xz;
  p.y += sin(uTime * 0.3 + aPhase * 6.28) * 0.08;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float on = smoothstep(aPhase * 0.85, aPhase * 0.85 + 0.15, uOn);
  vTwinkle = (0.55 + 0.45 * sin(uTime * (0.8 + aPhase * 2.0) + aPhase * 40.0)) * uGain * on;
  gl_PointSize = uSize * aScale * uPixelRatio * (12.0 / -mv.z) * mix(0.3, 1.0, on);
  vColor = aColor;
}
`

export const dustFragment = /* glsl */ `
varying vec3 vColor;
varying float vTwinkle;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  float a = smoothstep(0.5, 0.0, d);
  a = pow(a, 2.2);
  gl_FragColor = vec4(vColor * a * vTwinkle, 1.0);
}
`

export const orbitVertex = /* glsl */ `
attribute float aT;
varying float vT;
void main() {
  vT = aT;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

// aT runs 0..1 around the orbit; 0 is the planet's position.
export const orbitFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
varying float vT;
void main() {
  float toPlanet = min(vT, 1.0 - vT);
  float fade = mix(0.12, 1.0, exp(-toPlanet * 7.0));
  float dash = 0.6 + 0.4 * step(0.5, fract(vT * 160.0 - uTime * 0.4));
  gl_FragColor = vec4(uColor * fade * dash * uOpacity, 1.0);
}
`

// A stream of light flowing from the core out to a world.
export const linkVertex = /* glsl */ `
attribute float aT;
varying float vT;
void main() {
  vT = aT;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const linkFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
uniform float uStrength;
varying float vT;
void main() {
  float packets = pow(fract(vT * 4.0 - uTime * 0.45), 8.0);
  float ends = smoothstep(0.0, 0.12, vT) * smoothstep(1.0, 0.85, vT);
  float a = (0.08 + packets * 0.9) * ends * uStrength;
  gl_FragColor = vec4(uColor * a, 1.0);
}
`

export const ringVertex = /* glsl */ `
varying vec2 vUv;
varying vec3 vPosW;
varying vec3 vLocal;
void main() {
  vUv = uv;
  vLocal = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vPosW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

export const ringFragment = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uAccent;
uniform float uTime;
uniform float uInner;
uniform float uOuter;
varying vec3 vLocal;
float hash(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  float r = length(vLocal.xy);
  float t = (r - uInner) / (uOuter - uInner);
  float bands = 0.5 + 0.5 * sin(t * 60.0 + sin(t * 13.0) * 2.0);
  float gaps = smoothstep(0.02, 0.06, abs(t - 0.62));
  float edge = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.85, t);
  float ang = atan(vLocal.y, vLocal.x);
  float sparkle = step(0.995, hash(floor(ang * 300.0) + floor(t * 40.0) * 17.0 + floor(uTime * 2.0)));
  vec3 col = mix(uColor, uAccent, bands) * (0.25 + 0.75 * bands);
  float a = edge * gaps * (0.35 + 0.4 * bands);
  gl_FragColor = vec4(col * a + uAccent * sparkle * edge * 1.5, 1.0);
}
`
