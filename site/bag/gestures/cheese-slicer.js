import { clamp } from '../../assets/js/core/numbers.js';
import { RANGES, thicknessText } from '../bake/options.js';
import { MM, TRAVEL, X0, slicerX } from './cheese-layout.js';
import { gap } from './pointer-input.js';
import { createSlicer } from './prop-slicer.js';
import { createReadout } from './readout.js';

const { min, max } = RANGES.thickness;
const CUT_FROM = 0.16;
const CUT_DONE = 0.88;
const HANDLE_REACH = 40;
const RULER_REACH = 30;
const BACK_SECONDS = 0.18;

export const createSlicerHand = ({ ctx, stage, space, ray, motion }) => {
  const { carrier } = stage;
  const slicer = createSlicer(stage);
  const tag = createReadout(space, 'mm');
  let mm = ctx.bake.thickness;
  let pull = 0;
  let hasCut = false;
  let stopReturn = null;
  carrier.add(slicer.group);

  const place = () => slicer.place(mm, pull);

  const label = () => {
    const spot = ray.spotOf(carrier, 0.4, 0.05, 1.7);
    tag.show(thicknessText(mm), spot.x, spot.y);
  };

  const share = () => (mm - min) / (max - min);

  const handleOnScreen = () => {
    const at = slicer.handleAt(pull);
    return ray.project(carrier, slicerX(mm), at.y, at.z);
  };

  const travelInPixels = () => {
    const from = ray.project(carrier, 0, 0, 0).y;
    return TRAVEL * (Math.abs(ray.project(carrier, 0, 0, 1).y - from) || 90);
  };

  const setMm = value => {
    const next = clamp(value, min, max);
    if (next === mm) return;
    mm = next;
    place();
    label();
    ctx.cue('slicer-tick', share());
    if (ctx.picked.has('cheese')) ctx.set({ thickness: mm });
  };

  const alignTo = (x, y) => {
    const at = ray.onPlane(carrier, 0.1, x, y);
    if (at) setMm(Math.round((at.x - X0) / MM));
  };

  const springBack = () => {
    stopReturn?.();
    const from = pull;
    stopReturn = motion.tween(BACK_SECONDS, part => {
      pull = from * (1 - part);
      place();
    });
    hasCut = false;
  };

  return {
    get mm() {
      return mm;
    },
    share,
    show: on => (slicer.group.visible = on),
    setTo: thickness => {
      mm = thickness;
    },
    ready: () => {
      pull = 0;
      place();
      label();
    },
    refresh: () => {
      place();
      label();
    },
    hideLabel: tag.hide,
    springBack,
    spot: () => {
      const at = handleOnScreen();
      return space.toSet(at.x, at.y);
    },
    isAt: point => {
      const handle = handleOnScreen();
      const ruler = ray.project(carrier, 0, 0, 1.56);
      return gap(point, handle) <= HANDLE_REACH || Math.abs(point.y - ruler.y) < RULER_REACH;
    },
    hold: (point, onCut) => {
      stopReturn?.();
      hasCut = false;
      alignTo(point.x, point.y);
      return {
        move: (event, start) => {
          if (!hasCut) alignTo(event.clientX, event.clientY);
          const pulled = clamp((start.y - event.clientY) / travelInPixels(), 0, 1);
          if (pulled > CUT_FROM) hasCut = true;
          if (!hasCut) return;
          pull = pulled;
          place();
          ctx.cue('slicer-pull', pull);
        },
        up: () => {
          if (hasCut && pull >= CUT_DONE) onCut();
          else springBack();
        },
        cancel: springBack,
      };
    },
    dispose: () => {
      tag.dispose();
      slicer.dispose();
    },
  };
};
