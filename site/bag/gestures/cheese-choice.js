import { clamp } from '../../assets/js/core/numbers.js';
import { easeOut } from '../../assets/js/core/easing.js';
import { CHEESES } from '../bake/options.js';
import { ROW } from './cheese-layout.js';
import { createRow } from './cheese-row.js';
import { isTap, pointOf } from './pointer-input.js';
import { createReadout } from './readout.js';

const SLIDE_SECONDS = 0.16;
const SWIPE_FROM = 10;
const NEXT_FROM = 24;
const HIT_HEIGHT = 56;
const LAST = CHEESES.length - 1;

export const createChoice = ({ ctx, stage, space, ray, motion }) => {
  const { carrier } = stage;
  const row = createRow(stage, carrier);
  const tag = createReadout(space, 'navn');
  let focus = ctx.bake.cheese;
  let isOpen = false;
  let stopSlide = null;

  const stepInPixels = () => {
    const from = ray.project(carrier, 0, 0, 0).x;
    return ROW.step * (Math.abs(ray.project(carrier, 1, 0, 0).x - from) || 100);
  };

  const layout = () => {
    row.layout(focus);
    if (!isOpen) return;
    const spot = ray.spotOf(carrier, row.spot(focus).x, 0, ROW.z + 0.34);
    tag.show(CHEESES[Math.round(focus)].label, spot.x, spot.y);
  };

  const slideTo = target => {
    stopSlide?.();
    const from = focus;
    stopSlide = motion.tween(
      SLIDE_SECONDS,
      part => {
        focus = from + (target - from) * part;
        layout();
      },
      { ease: easeOut },
    );
  };

  const cheeseAt = point =>
    CHEESES.findIndex((_, i) => {
      const at = ray.project(carrier, row.spot(i).x, 0.1, ROW.z);
      return Math.abs(at.x - point.x) < stepInPixels() / 2 && Math.abs(at.y - point.y) < HIT_HEIGHT;
    });

  return {
    xOf: index => row.spot(index).x,
    spot: () => ray.spotOf(carrier, row.spot(Math.round(focus)).x, 0.15, ROW.z),
    focusOn: index => {
      focus = index;
    },
    open: index => {
      isOpen = true;
      focus = index;
      row.hide(-1);
      row.shrink(1);
      row.show(true);
      layout();
    },
    close: () => {
      isOpen = false;
      tag.hide();
    },
    lift: index => {
      row.show(true);
      row.hide(index);
    },
    shrink: amount => {
      row.shrink(amount);
      row.layout(focus);
    },
    remove: () => {
      row.shrink(0);
      row.show(false);
    },
    hold: ({ onTake, onMiss }) => {
      let isSwiping = false;
      let from = focus;
      stopSlide?.();
      return {
        move: (event, start) => {
          const dx = event.clientX - start.x;
          if (!isSwiping && Math.abs(dx) > SWIPE_FROM) {
            isSwiping = true;
            from = focus;
          }
          if (!isSwiping) return;
          const swiped = dx - Math.sign(dx) * SWIPE_FROM;
          focus = clamp(from - swiped / stepInPixels(), 0, LAST);
          layout();
        },
        up: (event, start) => {
          if (isSwiping) {
            const dx = event.clientX - start.x;
            const nearest = Math.round(focus);
            const isSame = nearest === Math.round(from) && Math.abs(dx) > NEXT_FROM;
            slideTo(clamp(isSame ? nearest - Math.sign(dx) : nearest, 0, LAST));
            ctx.cue('cheese-swipe', 0.5);
          } else if (isTap(event, start)) {
            const index = cheeseAt(pointOf(event));
            if (index >= 0) onTake(index);
            else onMiss();
          }
        },
        cancel: () => slideTo(Math.round(focus)),
      };
    },
    dispose: () => {
      tag.dispose();
      row.dispose();
    },
  };
};
