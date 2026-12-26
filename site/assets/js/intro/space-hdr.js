import { reducedMotion } from '../front/config.js';
import { query } from '../front/dom.js';
import { state } from '../front/state.js';

const HDR_WGSL = `struct U { c: vec2f, res: vec2f, t: f32, a: f32, b: f32, d: f32 };
@group(0) @binding(0) var<uniform> u: U;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  var p = array(vec2f(-1, -3), vec2f(-1, 1), vec2f(3, 1));
  return vec4f(p[i], 0, 1);
}
@fragment fn fs(@builtin(position) q: vec4f) -> @location(0) vec4f {
  let c = u.c;
  let s = u.res;
  let far = max(max(length(c), length(c - vec2f(s.x, 0))), max(length(c - vec2f(0, s.y)), length(c - s)));
  let r = length(q.xy - c) / far;
  var col = mix(vec3f(1.0, 0.953, 0.769), vec3f(1.0, 0.706, 0.247), clamp(r / 0.09, 0.0, 1.0));
  col = mix(col, vec3f(1.0, 0.388, 0.173), clamp((r - 0.09) / 0.23, 0.0, 1.0));
  col = mix(col, vec3f(0.878, 0.314, 0.114), clamp((r - 0.32) / 0.43, 0.0, 1.0));
  col = mix(col, vec3f(0.784, 0.275, 0.102), clamp((r - 0.75) / 0.25, 0.0, 1.0));
  let t = max(u.t, 0.0);
  let k = select(0.0, 1.0, u.t >= 0.0);
  let w = 0.05 + 0.22 * (1.0 - exp(-t * 2.2));
  let heat = k * 0.4 * exp(-t * 1.3);
  let core = k * 1.6 * exp(-t * 1.5) * exp(-(r * r) / (w * w));
  return vec4f(col * (1.0 + heat) + vec3f(1.0, 0.95, 0.82) * core, 1.0);
}`;

let hdrRenderer = null;

export const initHdr = () => {
  if (
    hdrRenderer ||
    reducedMotion ||
    !navigator.gpu ||
    !matchMedia('(dynamic-range: high)').matches
  )
    return;
  hdrRenderer = (async () => {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return null;
    const device = await adapter.requestDevice();
    const canvas = document.createElement('canvas');
    canvas.className = 'space-hdr';
    canvas.hidden = true;
    query('.space-fire').append(canvas);
    const context = canvas.getContext('webgpu');
    context.configure({
      device,
      format: 'rgba16float',
      alphaMode: 'opaque',
      toneMapping: { mode: 'extended' },
    });
    const shader = device.createShaderModule({ code: HDR_WGSL });
    const pipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: shader, entryPoint: 'vs' },
      fragment: { module: shader, entryPoint: 'fs', targets: [{ format: 'rgba16float' }] },
    });
    const buffer = device.createBuffer({
      size: 32,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const bindGroup = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer } }],
    });
    const renderer = { device, canvas, context, pipeline, buffer, bindGroup, raf: 0 };
    device.lost.then(() => {
      canvas.remove();
      hdrRenderer = null;
    });
    return renderer;
  })().catch(() => null);
};

export const hideHdr = () => {
  if (hdrRenderer)
    hdrRenderer.then(renderer => {
      if (renderer) {
        cancelAnimationFrame(renderer.raf);
        renderer.raf = 0;
        renderer.canvas.hidden = true;
      }
    });
};

export const playHdrBoom = (x, y) => {
  if (hdrRenderer)
    hdrRenderer.then(renderer => {
      if (!renderer || !state.introPlaying) return;
      const scale = Math.min(devicePixelRatio || 1, 2) * 0.5;
      const w = Math.max(1, Math.round(innerWidth * scale));
      const height = Math.max(1, Math.round(innerHeight * scale));
      if (renderer.canvas.width !== w || renderer.canvas.height !== height) {
        renderer.canvas.width = w;
        renderer.canvas.height = height;
      }
      const startTime = performance.now();
      const draw = time => {
        const t = (time - startTime) / 1000;
        const end = t >= 3;
        renderer.device.queue.writeBuffer(
          renderer.buffer,
          0,
          new Float32Array([x * scale, y * scale, w, height, end ? -1 : t, 0, 0, 0]),
        );
        const encoder = renderer.device.createCommandEncoder();
        const pass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: renderer.context.getCurrentTexture().createView(),
              loadOp: 'clear',
              storeOp: 'store',
              clearValue: [0, 0, 0, 1],
            },
          ],
        });
        pass.setPipeline(renderer.pipeline);
        pass.setBindGroup(0, renderer.bindGroup);
        pass.draw(3);
        pass.end();
        renderer.device.queue.submit([encoder.finish()]);
        renderer.canvas.hidden = false;
        renderer.raf = end ? 0 : requestAnimationFrame(draw);
      };
      renderer.raf = requestAnimationFrame(draw);
    });
};
