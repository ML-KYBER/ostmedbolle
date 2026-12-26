import { clamp } from '../../../assets/js/core/numbers.js';
import { easeOut } from '../../../assets/js/core/easing.js';
import { CITY } from './sun.js';
import { VALUES_PER_EDGE } from './shade-edges.js';
import { createMask, createProgram } from './shade-gl.js';
import { TILE_EXTENT, TILES_ACROSS, createTileStore, shadowReaches } from './shade-tiles.js';
import { reducedMotion } from '../core/helpers.js';

const RADIANS = Math.PI / 180;
const METRES_PER_TILE = (40075017 * Math.cos(CITY.lat * RADIANS)) / TILES_ACROSS;
const HEIGHT_UNITS = 10;
const TALLEST = 60;
const FARTHEST = 1100;
const LOWEST_SUN = 2.5;
const SHARPEST = 2;
const GROWING = 450;

export const SHADE_ZOOM = { none: 13.2, full: 13.7 };

const CURTAIN = `
layout(location = 0) in vec3 start;
layout(location = 1) in vec3 end;
uniform mat4 matrix;
uniform vec2 shadow;
void main() {
  vec2 line = end.xy - start.xy;
  vec3 overlap = vec3(line / max(length(line), 0.01), 0.0);
  vec3 corner = (gl_VertexID & 1) == 0 ? start - overlap : end + overlap;
  gl_Position = matrix * vec4(corner.xy + shadow * corner.z * float(gl_VertexID >> 1), 0.0, 1.0);
}`;
const SHADED = `
out vec4 shade;
void main() { shade = vec4(1.0); }`;
const SCREEN = `
out vec2 position;
void main() {
  position = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0;
  gl_Position = vec4(position * 2.0 - 1.0, 0.0, 1.0);
}`;
const TONES = `
in vec2 position;
uniform sampler2D mask;
uniform vec4 shade;
uniform vec4 light;
uniform float dusk;
out vec4 color;
void main() {
  vec4 tone = mix(light, shade, max(texture(mask, position).r, dusk));
  color = vec4(tone.rgb, 1.0) * tone.a;
}`;

const mix = (from, to, share) => from.map((value, i) => value + (to[i] - value) * share);

const NOON = { shade: [0.16, 0.2, 0.42, 0.42], light: [1, 0.86, 0.5, 0.05] };
const EVENING = { shade: [0.2, 0.17, 0.42, 0.47], light: [1, 0.62, 0.22, 0.22] };

const tonesAt = altitude => {
  const warmth = clamp((16 - altitude) / 13);
  const glow = clamp((9 - altitude) / 7);
  return {
    shade: mix(NOON.shade, EVENING.shade, warmth),
    light: mix(NOON.light, EVENING.light, glow),
    dusk: clamp((2.2 - altitude) / 2.4),
  };
};

const viewFrom = matrix => ({
  west: ((-matrix[15] - matrix[12]) / matrix[0]) * TILES_ACROSS,
  east: ((matrix[15] - matrix[12]) / matrix[0]) * TILES_ACROSS,
  north: ((matrix[15] - matrix[13]) / matrix[5]) * TILES_ACROSS,
  south: ((-matrix[15] - matrix[13]) / matrix[5]) * TILES_ACROSS,
});

const tileMatrix = (matrix, { column, row }) => {
  const scale = 1 / (TILES_ACROSS * TILE_EXTENT);
  const x = column / TILES_ACROSS;
  const y = row / TILES_ACROSS;
  const result = new Float32Array(16);
  for (let i = 0; i < 4; i++) {
    result[i] = matrix[i] * scale;
    result[4 + i] = matrix[4 + i] * scale;
    result[8 + i] = matrix[8 + i];
    result[12 + i] = matrix[i] * x + matrix[4 + i] * y + matrix[12 + i];
  }
  return result;
};

export const createShadeLayer = onChange => {
  let map;
  let gl;
  let curtains;
  let screen;
  let mask;
  let blank;
  let sun = { altitude: 30, azimuth: 180 };
  let strength = 0;
  let changes = 0;
  let drawn = '';
  let view = null;

  const upload = (tile, edges) => {
    tile.count = edges.length / VALUES_PER_EDGE;
    tile.tallest = 0;
    for (let i = 2; i < edges.length; i += 3) tile.tallest = Math.max(tile.tallest, edges[i]);
    tile.tallest /= HEIGHT_UNITS;
    tile.array = gl.createVertexArray();
    tile.buffer = gl.createBuffer();
    tile.since = performance.now();
    gl.bindVertexArray(tile.array);
    gl.bindBuffer(gl.ARRAY_BUFFER, tile.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, edges, gl.STATIC_DRAW);
    for (const end of [0, 1]) {
      gl.enableVertexAttribArray(end);
      gl.vertexAttribPointer(end, 3, gl.SHORT, false, 12, end * 6);
      gl.vertexAttribDivisor(end, 1);
    }
    gl.bindVertexArray(null);
    changes++;
    map.triggerRepaint();
    onChange();
  };

  const release = tile => {
    gl.deleteVertexArray(tile.array);
    gl.deleteBuffer(tile.buffer);
    changes++;
  };

  const store = createTileStore({ onLoad: upload, onDrop: release, onFail: onChange });

  const isFlat = () => !map.getPitch() && !map.getBearing();

  const visibility = () =>
    isFlat()
      ? strength * clamp((map.getZoom() - SHADE_ZOOM.none) / (SHADE_ZOOM.full - SHADE_ZOOM.none))
      : 0;

  const shadowPerMetre = () => {
    const length = 1 / Math.tan(Math.max(LOWEST_SUN, sun.altitude) * RADIANS) / METRES_PER_TILE;
    return [-Math.sin(sun.azimuth * RADIANS) * length, Math.cos(sun.azimuth * RADIANS) * length];
  };

  const sweepFor = ([east, south], height) => {
    const length = Math.hypot(east, south) * METRES_PER_TILE;
    const reach = Math.min(height, FARTHEST / length);
    return [east * reach, south * reach];
  };

  const drawMask = matrix => {
    const perMetre = shadowPerMetre();
    const now = performance.now();
    view = viewFrom(matrix);
    store.want(view, sweepFor(perMetre, TALLEST));
    const tiles = store
      .ready()
      .filter(tile => tile.count && shadowReaches(tile, view, sweepFor(perMetre, tile.tallest)));
    mask.begin();
    gl.useProgram(curtains.program);
    let isGrowing = false;
    for (const tile of tiles) {
      const age = reducedMotion.matches ? 1 : clamp((now - tile.since) / GROWING);
      const size = easeOut(age) * (TILE_EXTENT / HEIGHT_UNITS);
      isGrowing ||= age < 1;
      gl.uniformMatrix4fv(curtains.uniforms.matrix, false, tileMatrix(matrix, tile));
      gl.uniform2f(curtains.uniforms.shadow, perMetre[0] * size, perMetre[1] * size);
      gl.bindVertexArray(tile.array);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, tile.count);
    }
    mask.finish();
    if (isGrowing) {
      changes++;
      map.triggerRepaint();
    }
  };

  return {
    id: 'skygge',
    type: 'custom',
    renderingMode: '2d',

    onAdd(newMap, context) {
      store.clear();
      map = newMap;
      gl = context;
      curtains = createProgram(gl, CURTAIN, SHADED);
      screen = createProgram(gl, SCREEN, TONES);
      mask = createMask(gl);
      blank = gl.createVertexArray();
      drawn = '';
    },

    onRemove() {
      store.clear();
      mask.dispose();
      gl.deleteProgram(curtains.program);
      gl.deleteProgram(screen.program);
      gl.deleteVertexArray(blank);
    },

    prerender(_, { defaultProjectionData }) {
      if (!visibility()) return;
      const matrix = defaultProjectionData.mainMatrix;
      const detail = Math.min(1, SHARPEST / map.getPixelRatio());
      const width = Math.round(gl.drawingBufferWidth * detail);
      const height = Math.round(gl.drawingBufferHeight * detail);
      const state = [...matrix, sun.altitude, sun.azimuth, width, height, changes].join();
      if (state === drawn) return;
      drawn = state;
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.STENCIL_TEST);
      gl.disable(gl.CULL_FACE);
      gl.colorMask(true, true, true, true);
      mask.resize(width, height);
      drawMask(matrix);
      gl.bindVertexArray(null);
    },

    render() {
      const visible = visibility();
      if (!visible) return;
      const { shade, light, dusk } = tonesAt(sun.altitude);
      gl.useProgram(screen.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, mask.texture);
      gl.uniform1i(screen.uniforms.mask, 0);
      gl.uniform4f(screen.uniforms.shade, ...shade.slice(0, 3), shade[3] * visible);
      gl.uniform4f(screen.uniforms.light, ...light.slice(0, 3), light[3] * visible);
      gl.uniform1f(screen.uniforms.dusk, dusk);
      gl.bindVertexArray(blank);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    },

    setSun(next) {
      sun = next;
      map?.triggerRepaint();
    },

    setStrength(next) {
      strength = next;
      map?.triggerRepaint();
    },

    condition() {
      if (!visibility()) return 'far';
      if (store.hasFailed()) return 'failed';
      const hasHouses = store
        .ready()
        .some(tile => tile.count && view && shadowReaches(tile, view, [0, 0]));
      if (hasHouses) return 'ready';
      return store.isWaiting() || !view ? 'waiting' : 'empty';
    },

    isWaiting: store.isWaiting,
    retry: store.retry,
  };
};
