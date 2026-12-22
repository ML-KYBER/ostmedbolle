export const WAVES = 4;
export const RINGS = 6;
export const TRAIL = 18;
export const PATCHES = 6;

const SHARED = `
#define WAVES ${WAVES}
uniform vec4 uWave[WAVES];
uniform vec2 uSwing[WAVES];
uniform float uTime;
uniform sampler2D uShore;
uniform vec4 uShoreBox;
uniform vec4 uSea;
uniform vec2 uShelter;
uniform float uFlat;
uniform vec4 uRoll;
uniform vec3 uRollSize;
varying vec2 vPlace;
varying float vAway;
varying float vStrength;

float shoreAt(vec2 p) {
  return texture2D(uShore, (p - uShoreBox.xy) / uShoreBox.zw).r;
}
float edgeOf(vec2 p) {
  return max(max(uSea.x - p.x, p.x - uSea.y), max(uSea.z - p.y, p.y - uSea.w));
}
vec2 rollAt(vec2 p) {
  vec2 off = p - uRoll.xy;
  float along = dot(off, uRoll.zw), across = dot(off, vec2(uRoll.w, -uRoll.z)) / uRollSize.z;
  return vec2(along, exp(-across * across));
}
`;

export const WATER_VERTEX = `
${SHARED}
uniform vec2 uCentre;
void main() {
  vec2 p = position.xz + uCentre;
  vAway = length(position.xz);
  vPlace = p;
  vStrength = mix(uShelter.x, 1.0, smoothstep(0.0, uShelter.y, shoreAt(p))) * (1.0 - smoothstep(-uFlat, 0.0, edgeOf(p)));
  vec3 moved = vec3(p.x, 0.0, p.y);
  for (int i = 0; i < WAVES; i++) {
    float span = 6.2831853 / uWave[i].z;
    float calm = (1.0 - smoothstep(span * 5.0, span * 16.0, vAway)) * vStrength;
    float phase = uWave[i].z * dot(uWave[i].xy, p) - uSwing[i].x * uTime;
    moved.xz += uWave[i].xy * uSwing[i].y * uWave[i].w * cos(phase) * calm;
    moved.y += uWave[i].w * sin(phase) * calm;
  }
  if (uRollSize.x > 0.01) {
    vec2 roll = rollAt(p);
    moved.y += uRollSize.x * exp(-roll.x * roll.x / (uRollSize.y * uRollSize.y)) * roll.y * vStrength;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(moved, 1.0);
}`;

export const WATER_FRAGMENT = `
${SHARED}
#define RINGS ${RINGS}
#define TRAIL ${TRAIL}
#define PATCHES ${PATCHES}
uniform sampler2D uNoise;
uniform vec4 uRing[RINGS];
uniform vec4 uTrail[TRAIL];
uniform vec4 uPatch[PATCHES];
uniform vec3 uTones[4];
uniform vec3 uShallow;
uniform vec3 uFoam;
uniform vec3 uLine;
uniform vec3 uInk;
uniform vec3 uHaze;
uniform vec3 uGlow;
uniform vec3 uPaper;
uniform vec3 uPrint;
uniform vec3 uDeep;
uniform float uSpark;
uniform vec2 uSunSide;
uniform vec2 uFog;
uniform vec4 uLamp;
uniform vec3 uLampTone;
uniform vec4 uBeam;
uniform float uBeamOn;
uniform vec4 uHush;
uniform float uGrey;

float noise(vec2 p) {
  return texture2D(uNoise, p * 0.03125).r;
}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float lineAt(float value, float at, float pixels) {
  return 1.0 - smoothstep(pixels * 0.5, pixels * 0.5 + 1.0, abs(value - at) / max(fwidth(value), 0.00001));
}
float curl(vec2 p, float size, float share, float tick) {
  vec2 g = p / size, cell = floor(g);
  float own = hash(cell) * 9.0, turn = floor(uTime * tick + own);
  vec2 seed = cell + turn * 7.31;
  vec2 o = (vec2(hash(seed), hash(seed + 4.7)) - 0.5) * 0.44;
  vec2 q = (fract(g) - 0.5 - o) * size;
  float reach = size * 0.24;
  float arc = abs(q.y - q.x * q.x * (0.62 / size) * 2.4 + 0.05);
  float life = fract(uTime * tick + own);
  float width = 0.055 * smoothstep(0.0, 0.25, life) * smoothstep(1.0, 0.7, life) * (1.0 - abs(q.x) / reach);
  float on = step(1.0 - share, hash(seed + 1.9)) * step(abs(q.x), reach);
  float soft = max(fwidth(p.x), fwidth(p.y)) * 0.8;
  float seen = 1.0 - smoothstep(0.022, 0.06, soft);
  return on * seen * (1.0 - smoothstep(width, width + soft, arc)) * step(0.004, width);
}
vec3 wakeAt(vec2 p) {
  float best = 1e6, side = 1.0, all = 0.0;
  vec2 mean = vec2(0.0);
  for (int i = 0; i < TRAIL - 1; i++) {
    vec4 a = uTrail[i], b = uTrail[i + 1];
    vec2 d = b.xy - a.xy;
    float len = dot(d, d);
    if (len < 0.0001) continue;
    float t = clamp(dot(p - a.xy, d) / len, 0.0, 1.0);
    vec2 off = p - a.xy - d * t;
    float away = dot(off, off);
    float near = away + 0.02;
    float weight = 1.0 / (near * near * near * near);
    mean += weight * mix(a.zw, b.zw, t);
    all += weight;
    if (away < best) {
      best = away;
      side = d.x * off.y - d.y * off.x < 0.0 ? -1.0 : 1.0;
    }
  }
  return all > 0.0 ? vec3(mean.x / all, sqrt(best) * side, mean.y / all) : vec3(-9.0, 99.0, 0.0);
}

void main() {
  vec3 n = vec3(0.0, 1.0, 0.0);
  float h = 0.0, pinch = 0.0, top = 0.0001;
  for (int i = 0; i < WAVES; i++) {
    float span = 6.2831853 / uWave[i].z;
    float a = uWave[i].w * (1.0 - smoothstep(span * 5.0, span * 16.0, vAway)) * vStrength;
    float phase = uWave[i].z * dot(uWave[i].xy, vPlace) - uSwing[i].x * uTime;
    float s = sin(phase), c = cos(phase);
    h += a * s;
    top += uWave[i].w;
    n.xz -= uWave[i].xy * uWave[i].z * a * c;
    n.y -= uSwing[i].y * uWave[i].z * a * s;
    pinch += uSwing[i].y * uWave[i].z * a * s;
  }
  vec2 roll = vec2(99.0, 0.0);
  if (uRollSize.x > 0.01) {
    roll = rollAt(vPlace);
    float wide = uRollSize.y, rise = uRollSize.x * exp(-roll.x * roll.x / (wide * wide)) * roll.y * vStrength;
    h += rise;
    n.xz += uRoll.zw * rise * 2.0 * roll.x / (wide * wide);
    roll.y *= min(1.0, uRollSize.x * 1.4) * vStrength;
  }
  n = normalize(n);
  float edge = edgeOf(vPlace);
  float close = 1.0 - smoothstep(34.0, 120.0, vAway);
  float light = dot(n, normalize(vec3(uSunSide.x, 1.15, uSunSide.y)));
  float wobble = noise(vPlace * 0.55 + uTime * 0.05) - 0.5;
  float value = 0.42 + 0.44 * h / max(top, 0.3) + 0.95 * (light - 0.755) + wobble * 0.16;
  float ragged = shoreAt(vPlace) + (noise(vPlace * 0.8) - 0.5) * 1.3;

  for (int i = 0; i < PATCHES; i++) {
    if (uPatch[i].w <= 0.0) continue;
    float reach = length(vPlace - uPatch[i].xy) + (noise(vPlace * 0.9 + uTime * 0.3) - 0.5) * 1.4;
    value -= uPatch[i].w * (1.0 - smoothstep(uPatch[i].z * 0.72, uPatch[i].z, reach));
  }

  float lamp = 0.0;
  if (uLamp.w > 0.0) {
    float pool = uLamp.z - length(vPlace - uLamp.xy) + (noise(vPlace * 0.7) - 0.5) * 1.6;
    lamp = uLamp.w * (0.55 * step(0.0, pool) + 0.45 * step(uLamp.z * 0.45, pool));
    value += lamp * 0.2;
  }

  vec3 colour = uTones[0];
  colour = mix(uDeep, colour, step(-0.2, value));
  colour = mix(colour, uTones[1], step(0.3, value));
  colour = mix(colour, uTones[2], step(0.52, value));
  colour = mix(colour, uTones[3], step(0.76, value));
  colour = mix(colour, mix(uTones[2], uShallow, 0.55), step(ragged, 9.5));
  colour = mix(colour, uShallow, step(ragged, 4.6));
  colour = mix(colour, uTones[0], step(ragged, -1.6));

  float rim = max(lineAt(value, 0.3, 1.2), max(lineAt(value, 0.52, 1.2), lineAt(value, 0.76, 1.2)));
  colour = mix(colour, uLine, rim * close * 0.5 * step(9.5, ragged));
  colour = mix(colour, uFoam, max(curl(vPlace, 2.1, 0.46, 0.5), curl(vPlace + 17.7, 3.3, 0.4, 0.42)) * close * 0.95);
  colour = mix(colour, uLine, max(curl(vPlace + 41.3, 2.9, 0.5, 0.38), curl(vPlace + 63.1, 1.7, 0.3, 0.6)) * close * 0.8);

  float wake = -1.0;
  if (distance(vPlace, uTrail[0].xy) < 34.0) {
    vec3 hit = wakeAt(vPlace);
    float along = hit.x, side = hit.y;
    float wash = noise(vec2(along * 1.1 - uTime * 2.6, side * 2.4));
    float arms = abs(abs(side) - 0.5 - max(along + 1.1, 0.0) * 0.27);
    float armWide = (0.09 + max(along, 0.0) * 0.014) * (1.0 - smoothstep(9.0, 26.0, along));
    float froth = noise(vec2(along * 1.9 - uTime * 3.4, side * 3.1)) * 0.6 + noise(vec2(along * 4.3 - uTime * 4.0, side * 5.7)) * 0.4;
    float churn = 0.4 - abs(side) * (1.0 - along * 0.02) + (froth - 0.5) * (0.85 + along * 0.17) - along * 0.05;
    churn = mix(-1.0, churn, step(0.0, along)) - smoothstep(5.0, 15.0, along);
    float bow = (armWide - arms) * 2.2 + (wash - 0.5) * (0.3 + max(along, 0.0) * 0.045);
    wake = max(bow, churn * 1.5) - (1.0 - hit.z) * 1.3;
  }

  float fine = 1.0 - smoothstep(9.0, 30.0, vAway);
  float lace = noise(vPlace * vec2(0.95, 0.75) - uTime * 0.2) * 0.6 + mix(0.5, noise(vPlace.yx * 2.9 + uTime * 0.18), fine) * 0.4;
  float holes = smoothstep(0.42, 0.72, noise(vPlace * 1.9 + uTime * 0.12)) * fine;
  float crest = (pinch - 0.52) * 1.5 + (lace - 0.54) * 1.3 - holes * 0.42;
  crest = max(crest, 0.5 - abs(roll.x - 0.7) * 0.72 + (lace - 0.5) * 1.5 - (1.0 - roll.y) * 2.6);
  float beach = min(0.75 + 0.3 * sin(uTime * 1.2 + noise(vPlace * 0.3) * 7.0) - ragged, ragged + 1.5);
  float roller = 0.16 - abs(ragged - 2.5 - 0.6 * sin(uTime * 0.9)) + (noise(vPlace * 1.1 + 9.0) - 0.62) * 0.7;
  float rings = -1.0;
  for (int i = 0; i < RINGS; i++) {
    float force = abs(uRing[i].w);
    if (force <= 0.0) continue;
    float off = length(vPlace - uRing[i].xy);
    float torn = (noise(vPlace * 2.6 + float(i) * 11.0) - 0.5) * 0.5;
    float thick = min(1.0, 0.5 + uRing[i].z * 0.1);
    float outer = force * 0.32 * thick, inner = max(0.0, uRing[i].w) * 0.2;
    rings = max(rings, outer - abs(off - uRing[i].z + torn * 0.5) - step(outer, 0.075));
    rings = max(rings, inner - abs(off - uRing[i].z * 0.52 + torn) - step(inner, 0.075));
  }
  float field = max(max(mix(-1.0, crest, close), beach), max(max(roller, wake), rings));
  float grain = clamp(fwidth(field), 0.0008, 0.16);
  float foam = smoothstep(0.0, grain, field);
  float ink = smoothstep(-2.6 * grain, -1.5 * grain, field) * (1.0 - foam);
  float plain = 1.0 - smoothstep(60.0, 170.0, vAway);
  float drawn = 1.0 - smoothstep(20.0, 62.0, vAway);
  colour = mix(colour, mix(uLine, uInk, drawn), ink * mix(0.35, 1.0, drawn) * plain * step(-0.4, field));
  vec3 bright = mix(uFoam, uGlow, uSpark * step(max(crest, max(beach, roller)), max(wake, rings)));
  colour = mix(colour, bright, foam * max(plain, 0.55));

  if (uHush.w > 0.0) {
    vec2 off = vPlace - uHush.xy;
    float reach = length(off), turn = atan(off.y, off.x);
    float dash = step(0.36, fract(turn * uHush.z * 0.35 + uTime * 0.25));
    float ring = lineAt(reach, uHush.z, 3.4) * dash;
    colour = mix(colour, uFoam, uHush.w * (ring * 0.95 + 0.13 * step(reach, uHush.z)));
  }

  vec2 look = normalize(vPlace - cameraPosition.xz);
  float path = smoothstep(0.972, 0.998, dot(look, normalize(uSunSide)));
  vec2 lane = vec2(dot(vPlace, vec2(-uSunSide.y, uSunSide.x)), dot(vPlace, uSunSide));
  float spread = 1.0 + vAway * 0.03;
  vec2 g = lane * vec2(0.62, 2.1) / spread + vec2(0.0, uTime * 0.3);
  float glint = noise(vec2(g.x + floor(g.y) * 5.7, floor(g.y) * 3.1 + floor(uTime * 2.4) * 0.37));
  float thin = 0.2 * smoothstep(0.86 - path * 0.36, 1.0 - path * 0.36, glint);
  float bar = 1.0 - smoothstep(thin, thin + max(fwidth(g.y), 0.02), abs(fract(g.y) - 0.5));
  float lanes = step(0.02, thin) * step(0.02, path) * (1.0 - uGrey) * smoothstep(20.0, 36.0, vAway) * (1.0 - smoothstep(170.0, 320.0, vAway));
  colour = mix(colour, uFoam, bar * lanes);

  colour = mix(colour, vec3(dot(colour, vec3(0.3, 0.55, 0.15))) * vec3(0.92, 0.98, 1.06), uGrey * 0.62);

  if (lamp > 0.0) {
    colour = mix(colour, colour * 1.45 + uLampTone * vec3(0.008, 0.016, 0.03), lamp);
    vec2 from = vPlace - uLamp.xy, ray = normalize(uLamp.xy - cameraPosition.xz);
    vec2 q = vec2(dot(from, vec2(-ray.y, ray.x)), dot(from, ray)) * vec2(0.55, 2.6);
    float row = floor(q.y);
    float shine = noise(vec2(q.x * 2.2 + row * 5.7, row * 3.1 + floor(uTime * 3.0) * 0.41));
    float reach = 1.0 - length(from) / uLamp.z;
    float slim = 0.3 * smoothstep(0.7 - reach * 0.32, 0.94 - reach * 0.32, shine) * step(0.0, reach);
    float dash = 1.0 - smoothstep(slim, slim + max(fwidth(q.y), 0.02), abs(fract(q.y) - 0.5));
    colour = mix(colour, uLampTone, dash * step(0.03, slim) * (1.0 - foam) * 0.85);
  }
  if (uBeamOn > 0.0) {
    vec2 off = vPlace - uBeam.xy;
    float along = dot(off, uBeam.zw), side = abs(dot(off, vec2(-uBeam.w, uBeam.z)));
    float lit = step(side, 1.5 + along * 0.075) * step(0.0, along) * (1.0 - smoothstep(60.0, 250.0, along));
    colour = mix(colour, colour * 1.5 + uLampTone * 0.09, lit * uBeamOn);
  }

  float torn = edge + (noise(vPlace * 0.35) - 0.5) * 3.0 + (noise(vPlace * 1.7) - 0.5) * 0.7;
  float sheet = step(0.0, torn);
  float soft = max(fwidth(edge), 0.02);
  float frame = max(1.0 - smoothstep(0.55, 0.55 + soft, abs(edge - 7.0)), 1.0 - smoothstep(0.16, 0.16 + soft, abs(edge - 8.8)));
  vec2 grid = abs(fract(vPlace / 25.0 + 0.5) - 0.5) * 25.0;
  float net = (1.0 - smoothstep(0.07, 0.07 + soft, min(grid.x, grid.y))) * 0.4 * (1.0 - smoothstep(60.0, 200.0, vAway));
  vec3 paper = mix(uPaper, uPrint, max(frame * 0.8, net));
  colour = mix(colour, paper, sheet);
  colour = mix(colour, uInk, (1.0 - smoothstep(0.1, 0.1 + max(fwidth(torn), 0.02), abs(torn))) * drawn);

  colour = mix(colour, uHaze, smoothstep(uFog.x, uFog.y, vAway) * mix(0.93, 1.0, sheet));
  gl_FragColor = vec4(colour, 1.0);
  #include <colorspace_fragment>
}`;
