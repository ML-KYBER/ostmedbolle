import { CHEESES } from '../bake/options.js';
import { gap } from './board-ray.js';
import { MM, ROW, TRAVEL, X0 } from './ost-layout.js';
import { watchPointer } from './pointer-input.js';

const CUT_FROM = 0.16;
const CUT_DONE = 0.88;
const TOOL_HIT = 40;
const TAP_PX = 12;
const TAP_MS = 500;
const SWIPE_PX = 10;
const ROW_HIT_Y = 56;

export const watchOst = env => {
  const { ctx, space, ray, carrier, row, slicer, pulse, st } = env;
  const { handleScreen, perX, perZ, setMm, focusTo, layoutRow, take } = env;
  const { showPulse, cutOff, springBack, enterChoose } = env;
  return watchPointer(space.root, {
    down: event => {
      if (st.busy) return false;
      const point = { x: event.clientX, y: event.clientY };
      pulse.hide();
      ctx.people?.baker('idle');
      if (st.phase === 'choose') {
        st.stopFocus?.();
        st.mode = 'row';
        return true;
      }
      const handle = handleScreen();
      const bandY = ray.project(carrier, 0, 0, 1.56).y;
      if (gap(point, handle) <= TOOL_HIT || Math.abs(point.y - bandY) < 30) {
        st.mode = 'tool';
        st.stopPull?.();
        st.cut = false;
        const world = ray.onPlane(carrier, 0.1, point.x, point.y);
        if (world) setMm(Math.round((world.x - X0) / MM));
        return true;
      }
      st.mode = 'slab';
      return true;
    },
    move: (event, start) => {
      const dx = event.clientX - start.x,
        dy = event.clientY - start.y;
      if (st.mode === 'row') {
        if (!start.swiping && Math.abs(dx) > SWIPE_PX) {
          start.swiping = true;
          start.focus = st.focus;
        }
        if (start.swiping) {
          st.focus = Math.min(
            CHEESES.length - 1,
            Math.max(0, start.focus - (dx - Math.sign(dx) * SWIPE_PX) / (ROW.step * perX())),
          );
          layoutRow();
        }
      } else if (st.mode === 'tool') {
        const world = ray.onPlane(carrier, 0.1, event.clientX, event.clientY);
        if (!st.cut && world) setMm(Math.round((world.x - X0) / MM));
        const rise = (start.y - event.clientY) / (TRAVEL * perZ());
        const next = Math.min(1, Math.max(0, rise));
        if (next > CUT_FROM) st.cut = true;
        if (st.cut) {
          st.pull = next;
          slicer.place(st.mm, st.pull);
          ctx.cue?.('slicer-pull', st.pull);
        }
      }
    },
    up: (event, start) => {
      const tapped =
        gap(start, { x: event.clientX, y: event.clientY }) < TAP_PX &&
        event.timeStamp - start.time < TAP_MS;
      if (st.mode === 'row') {
        if (start.swiping) {
          const dx = event.clientX - start.x;
          let index = Math.round(st.focus);
          if (index === Math.round(start.focus) && Math.abs(dx) > 24) index -= Math.sign(dx);
          focusTo(Math.min(CHEESES.length - 1, Math.max(0, index)));
          ctx.cue?.('cheese-swipe', 0.5);
        } else if (tapped) {
          const hit = row.blocks.findIndex((_, i) => {
            const at = ray.project(carrier, row.spot(i).x, 0.1, ROW.z);
            return (
              Math.abs(at.x - event.clientX) < (ROW.step * perX()) / 2 &&
              Math.abs(at.y - event.clientY) < ROW_HIT_Y
            );
          });
          if (hit >= 0) take(hit);
          else showPulse();
        }
      } else if (st.mode === 'tool') {
        if (st.cut && st.pull >= CUT_DONE) cutOff();
        else springBack();
      } else if (st.mode === 'slab' && tapped) enterChoose();
      st.mode = null;
    },
    cancel: () => {
      if (st.mode === 'row') focusTo(Math.round(st.focus));
      if (st.mode === 'tool') springBack();
      st.mode = null;
    },
  });
};
