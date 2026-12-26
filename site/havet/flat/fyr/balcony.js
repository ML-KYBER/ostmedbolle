import { clamp } from '../../../assets/js/core/numbers.js';
import { dot, near, paint } from '../draw.js';
import { walkFrame } from '../walker.js';
import { lamp } from './props.js';

const poseOf = (state, walked) => {
  if (state.ending > 0) return 'jubel';
  if (Math.abs(state.v) > 60) return walkFrame(walked);
  return state.time % 3 < 0.13 ? 'blink' : 'staa';
};

export const createBalcony = (stage, state) => {
  const { view, walker } = stage;
  let side = -1;
  let walked = 0;

  const draw = (ctx, { unit, reach, rise }) => {
    const w = view.w / unit;
    const h = view.h / unit;
    ctx.save();
    ctx.scale(unit, unit);
    const rails = new Path2D(`M-10 ${h - 96}H${w + 10}M-10 ${h - 62}H${w + 10}`);
    paint(ctx, rails, null, 9);
    paint(ctx, rails, null, 3.6, '#d14e32');
    for (let x = (w / 2) % 74; x < w; x += 74)
      paint(ctx, new Path2D(`M${x} ${h - 98}V${h - 26}`), null, 5);
    paint(ctx, new Path2D(`M-10 ${h - 30}H${w + 10}V${h + 10}H-10Z`), '#4a3d60', 3.4);
    paint(ctx, new Path2D(`M-10 ${h - 20}H${w + 10}`), null, 4, '#5d5277');
    ctx.translate(w / 2, h - 26);
    const lean = clamp(Math.atan2(reach, rise) * 0.5, -0.5, 0.5);
    paint(ctx, 'M-34 0L-20-34H20L34 0Z', '#97a1b6', 3);
    paint(ctx, 'M8-34H20L34 0H18Z', '#7c86a0', 0);
    ctx.save();
    ctx.translate(0, -78);
    ctx.rotate(lean);
    dot(ctx, 0, 0, 62 + Math.sin(state.time * 8) * 2, 62, 'rgba(255,226,127,.4)');
    lamp(ctx, 0, 4, 1.3);
    paint(ctx, 'M-26 34Q-46 0-26-38M26 34Q46 0 26-38', null, 8);
    paint(ctx, 'M-26 34Q-46 0-26-38M26 34Q46 0 26-38', null, 3.4, '#ffb43f');
    paint(ctx, 'M-30 34H30V44H-30Z', '#ffb43f', 3);
    ctx.restore();
    const hop = state.ending > 0 ? Math.abs(Math.sin(state.time * 5)) * 12 : 0;
    walker.draw(ctx, poseOf(state, walked), side * 74, 4 - hop, { size: 0.72, flip: side > 0 });
    ctx.restore();
  };

  return {
    draw,
    step: dt => {
      const moving = Math.abs(state.v) > 60 && !state.ending;
      const toLeft = moving ? state.v > 0 : side < 0;
      walked += Math.abs(state.v) * dt * 0.16;
      side = near(side, toLeft ? -1 : 1, 7, dt);
    },
  };
};
