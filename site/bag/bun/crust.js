import * as THREE from '../../assets/three/three.module.min.js';
import { clamp } from '../../assets/js/core/numbers.js';
import {
  BUTTER_COLOUR,
  CREAM_COLOUR,
  MELTED_COLOUR,
  crumbColour,
  mixRgb,
  shade,
  skinColour,
} from './colours.js';
import { colour } from '../stage/toon-kit.js';

const PARS = `
uniform vec3 uCrust, uFoot, uCap, uFlourColour, uSlashColour, uSpeckColour, uShine;
uniform vec3 uCrumb, uHole, uToastColour, uToastDark, uButterColour, uMeltColour;
uniform float uFootEdge, uCapEdge, uFlour, uSlash, uSpeck, uGloss, uToast, uButter, uMelt, uTopButter, uTopMelt;
vec3 bunColour() {
  if (vMark.w < 0.5) {
    vec3 d = normalize(vMark.xyz);
    float turn = atan(d.z, d.x);
    vec3 c = uCrust;
    c = mix(uFoot, c, edge(uFootEdge + 0.05 * sin(turn * 3.0 + 1.0) + 0.03 * sin(turn * 7.0), d.y));
    c = mix(c, uCap, edge(uCapEdge + 0.07 * sin(turn * 4.0 + 2.0) + 0.04 * sin(turn * 9.0), d.y));
    c = mix(c, uSpeckColour, uSpeck * dots(d.xz / (1.25 + d.y), 8.0, 0.13, 0.7));
    float n = noise(d * 5.5) * 0.6 + noise(d * 13.0) * 0.4;
    c = mix(c, uFlourColour, step(0.01, uFlour) * edge(1.04 - uFlour * 0.62, n + d.y * 0.3));
    float along = -d.x * 0.42 + d.z * 0.91;
    float across = d.x * 0.91 + d.z * 0.42 - 0.1 * sin(along * 3.0);
    float lens = abs(across) - 0.1 * (1.0 - along * along * 2.4);
    c = mix(c, uSlashColour, uSlash * (1.0 - edge(0.0, lens)) * step(0.3, d.y));
    c = mix(c, uButterColour, uTopButter * edge(0.86 + 0.03 * sin(turn * 5.0), d.y));
    c = mix(c, uMeltColour, uTopMelt * edge(0.62 + 0.09 * sin(turn * 5.0) + 0.05 * sin(turn * 11.0), d.y));
    vec3 halfway = normalize(directionalLights[0].direction + vec3(0.0, 0.0, 1.0));
    c = mix(c, uShine, uGloss * edge(0.972, dot(normalize(vNormal), halfway)));
    return c;
  }
  vec2 p = vMark.xz;
  float reach = length(p), turn = atan(p.y, p.x);
  vec3 c = mix(uCrumb, uHole, dots(p, 6.5, 0.17, 0.6));
  float scorch = reach + 0.03 * noise(vec3(p * 5.0, 1.0));
  vec3 toast = mix(uToastColour, uToastDark, edge(0.84, scorch));
  toast = mix(toast, uToastDark, dots(p + 0.4, 6.5, 0.17, 0.6));
  c = mix(c, toast, uToast);
  float pool = 0.8 + 0.05 * sin(turn * 4.0 + 0.5) + 0.03 * sin(turn * 9.0);
  float streak = edge(0.36, noise(vec3(p.x * 2.2 + p.y * 8.0, p.y * 2.0 - p.x * 0.6, 3.0)));
  c = mix(c, uButterColour, uButter * (1.0 - edge(pool, reach)) * streak);
  c = mix(c, uMeltColour, uMelt * (1.0 - edge(0.92 + 0.03 * sin(turn * 6.0), reach)));
  c = mix(c, uShine, uMelt * dots(p + 0.27, 3.2, 0.1, 0.55));
  return mix(c, uCrust, edge(0.955, reach));
}`;
const BODY = 'diffuseColor.rgb = bunColour();';

const FLOUR = { hvede: 0.3, fuldkorn: 0.2, surdej: 0.62, brioche: 0 };
const BAKED_FLOUR = { hvede: 0.12, fuldkorn: 0, surdej: 0.56, brioche: 0 };
const SPECK = { hvede: 0, fuldkorn: 1, surdej: 0, brioche: 0 };
const GLOSS = { hvede: 0.35, fuldkorn: 0, surdej: 0, brioche: 1 };

const EMBER = [255, 138, 61];
const TOASTED = [214, 150, 72];

const share = value => clamp(value, 0, 1);

const createUniforms = () => {
  const value = initial => ({ value: initial });
  const tone = () => value(new THREE.Color());
  return {
    uCrust: tone(),
    uFoot: tone(),
    uCap: tone(),
    uFlourColour: tone(),
    uSlashColour: tone(),
    uSpeckColour: tone(),
    uShine: tone(),
    uCrumb: tone(),
    uHole: tone(),
    uToastColour: tone(),
    uToastDark: tone(),
    uButterColour: tone(),
    uMeltColour: tone(),
    uFootEdge: value(-2),
    uCapEdge: value(2),
    uFlour: value(0),
    uSlash: value(0),
    uSpeck: value(0),
    uGloss: value(0),
    uToast: value(0),
    uButter: value(0),
    uMelt: value(0),
    uTopButter: value(0),
    uTopMelt: value(0),
  };
};

export const createCrust = kit => {
  const uniforms = createUniforms();
  const material = kit.marked(uniforms, PARS, BODY, 'bun-crust');
  const setColour = (name, rgb) => colour(rgb, uniforms[name].value);

  const paintSkin = (doughId, done, baked) => {
    const skin = skinColour(done, doughId);
    setColour('uCrust', skin);
    setColour('uFoot', skinColour(done * 0.5, doughId));
    setColour('uCap', mixRgb(skin, skinColour(done * 1.3 + 0.25, doughId), baked));
    setColour('uFlourColour', mixRgb(CREAM_COLOUR, skin, share(done / 2.6) * 0.8));
    setColour('uSlashColour', mixRgb(shade(skin, 0.86), skinColour(done * 0.35, doughId), baked));
    setColour('uSpeckColour', mixRgb(shade(skin, 0.7), EMBER, share((done - 2.2) / 0.3)));
    setColour('uShine', mixRgb(skin, CREAM_COLOUR, 0.72));
  };

  const paintCrumb = (doughId, done) => {
    const crumb = crumbColour(doughId, false, done);
    const toasted = mixRgb(
      mixRgb(crumbColour(doughId, false, 0), TOASTED, 0.62),
      crumbColour(doughId, true, done),
      share((done - 1.7) / 0.8),
    );
    setColour('uCrumb', crumb);
    setColour('uHole', shade(crumb, 0.84));
    setColour('uToastColour', toasted);
    setColour('uToastDark', shade(toasted, 0.8));
    setColour('uButterColour', BUTTER_COLOUR);
    setColour('uMeltColour', MELTED_COLOUR);
  };

  const markSkin = (doughId, done, baked) => {
    const scorch = share((done - 1.5) / 0.6);
    const golden = share((done - 0.6) / 0.4) * share((2 - done) / 0.4);
    const eggWash = doughId === 'brioche' ? 0.7 * (1 - baked) : 0;
    uniforms.uFootEdge.value = -0.62 + 0.42 * baked;
    uniforms.uCapEdge.value = 1.4 - 0.62 * scorch;
    uniforms.uFlour.value = FLOUR[doughId] + (BAKED_FLOUR[doughId] - FLOUR[doughId]) * baked;
    uniforms.uSlash.value = doughId === 'surdej' ? 1 : 0;
    uniforms.uSpeck.value = Math.max(SPECK[doughId], share((done - 1.7) / 0.4));
    uniforms.uGloss.value = GLOSS[doughId] * Math.max(golden, eggWash);
  };

  const spreadButter = (butterId, whole, buttered) => {
    const thin = butterId === 'tyndt' ? buttered : 0;
    const melted = butterId === 'smeltet' ? buttered : 0;
    uniforms.uButter.value = whole ? 0 : thin;
    uniforms.uMelt.value = whole ? 0 : melted;
    uniforms.uTopButter.value = whole ? thin : 0;
    uniforms.uTopMelt.value = whole ? melted : 0;
  };

  const paint = ({ doughId, amount, baked, toast, butterId, whole, buttered }) => {
    const done = amount * baked;
    paintSkin(doughId, done, baked);
    paintCrumb(doughId, done);
    markSkin(doughId, done, baked);
    uniforms.uToast.value = toast;
    spreadButter(butterId, whole, buttered);
  };

  return { material, paint };
};
