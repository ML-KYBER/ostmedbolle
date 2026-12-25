import { wornHat } from '../../assets/js/kiosk/hats.js';
import { CHEESES, RANGES, thicknessText } from '../bake/options.js';
import { createRay } from './board-ray.js';
import { createBlock } from './cheese-look.js';
import { watchControls } from './control-watch.js';
import { createMotion, outCubic, smooth } from './motion.js';
import { ROW, SLAB, slicerX } from './ost-layout.js';
import { createRow } from './ost-row.js';
import { watchOst } from './ost-input.js';
import { flySlice } from './slice-flight.js';
import { onTop } from './prop-parts.js';
import { createSlicer } from './prop-slicer.js';
import { createPulse } from './pulse.js';
import { createReadout } from './readout.js';
import { createSpace } from './space.js';

const TAKE_SECONDS = 0.28;
const BACK_SECONDS = 0.18;
const CHEER_MS = 1200;
const LOW = RANGES.thickness.min;
const HIGH = RANGES.thickness.max;

export const mount = ctx => {
  const { stage, still } = ctx;
  import('./topping.js').catch(() => null);
  const { carrier } = stage,
    space = createSpace(stage),
    motion = createMotion(stage, still),
    pulse = createPulse(stage, space, motion),
    ray = createRay(stage),
    row = createRow(stage, carrier),
    slicer = createSlicer(stage),
    nameTag = createReadout(space, 'navn'),
    mmTag = createReadout(space, 'mm');
  carrier.add(slicer.group);

  const st = {
    phase: ctx.picked.has('cheese') ? 'slice' : 'choose',
    focus: ctx.bake.cheese,
    taken: ctx.bake.cheese,
    mm: ctx.bake.thickness,
    pull: 0,
    mode: null,
    busy: false,
    cut: false,
    stopFocus: null,
    stopPull: null,
  };
  let slab = null,
    cheer = 0;

  const setPoint = (x, y, z) => {
    const at = ray.project(carrier, x, y, z);
    return space.toSet(at.x, at.y);
  };
  const perX = () =>
    Math.abs(ray.project(carrier, 1, 0, 0).x - ray.project(carrier, 0, 0, 0).x) || 100;
  const perZ = () =>
    Math.abs(ray.project(carrier, 0, 0, 1).y - ray.project(carrier, 0, 0, 0).y) || 90;

  const react = pose => {
    ctx.people?.apprentice(wornHat(), pose);
    clearTimeout(cheer);
    if (pose !== 'idle') cheer = setTimeout(() => react('idle'), CHEER_MS);
  };

  const tag = () => {
    const spot = setPoint(row.spot(st.focus).x, 0, ROW.z + 0.34);
    nameTag.show(CHEESES[Math.round(st.focus)].label, spot.x, spot.y);
  };

  const moveTag = () => {
    const spot = setPoint(0.4, 0.05, 1.7);
    mmTag.show(thicknessText(st.mm), spot.x, spot.y);
  };

  const handleScreen = () => {
    const at = slicer.handleAt(st.pull);
    return ray.project(carrier, slicerX(st.mm), at.y, at.z);
  };

  const layoutRow = () => {
    row.layout(st.focus);
    if (st.phase === 'choose') tag();
  };

  const showPulse = () => {
    let spot;
    if (st.phase === 'choose') spot = setPoint(row.spot(Math.round(st.focus)).x, 0.15, ROW.z);
    else {
      const at = handleScreen();
      spot = space.toSet(at.x, at.y);
    }
    pulse.show(spot.x, spot.y, 34);
    ctx.people?.baker('point');
  };

  const hint = () =>
    ctx.hint(
      st.phase === 'choose'
        ? 'Stryg for at bladre. Tryk for at tage osten.'
        : 'Sæt skæreren på linealen. Træk den op gennem osten.',
    );

  const buildSlab = () => {
    slab?.mesh.removeFromParent();
    slab?.dispose();
    slab = createBlock(stage, CHEESES[st.taken].id, SLAB.length, SLAB.height, SLAB.depth);
    slab.mesh.position.set(SLAB.x, 0, SLAB.z);
    onTop(stage, slab.mesh);
    carrier.add(slab.mesh);
  };

  const enterSlice = (animate = true) => {
    st.phase = 'slice';
    nameTag.hide();
    buildSlab();
    slicer.group.visible = !animate || still;
    st.pull = 0;
    slicer.place(st.mm, 0);
    moveTag();
    hint();
    if (animate && !still) {
      row.group.visible = true;
      row.hide(st.taken);
      motion.tween(
        TAKE_SECONDS,
        part => {
          row.shrink(1 - part);
          row.layout(st.focus);
          slab.mesh.scale.set(0.3 + 0.7 * part, 0.6 + 0.4 * part, 0.6 + 0.4 * part);
          slab.mesh.position.x = row.spot(st.taken).x + (SLAB.x - row.spot(st.taken).x) * part;
        },
        {
          ease: outCubic,
          done: () => {
            row.show(false);
            slicer.group.visible = true;
            slab.mesh.scale.set(1, 1, 1);
            showPulse();
          },
        },
      );
    } else {
      row.shrink(0);
      row.show(false);
      showPulse();
    }
  };

  const enterChoose = () => {
    st.phase = 'choose';
    slab?.mesh.removeFromParent();
    slab?.dispose();
    slab = null;
    slicer.group.visible = false;
    mmTag.hide();
    row.hide(-1);
    row.shrink(1);
    row.show(true);
    st.focus = st.taken;
    layoutRow();
    hint();
    showPulse();
  };

  const take = index => {
    pulse.hide();
    st.taken = index;
    st.focus = index;
    st.mm = clampMm(ctx.bake.thickness);
    ctx.cue?.('cheese-take', index / (CHEESES.length - 1));
    enterSlice();
  };

  const clampMm = value => Math.min(HIGH, Math.max(LOW, value));

  const focusTo = (target, seconds = 0.16) => {
    st.stopFocus?.();
    const from = st.focus;
    st.stopFocus = motion.tween(
      still ? 0 : seconds,
      part => {
        st.focus = from + (target - from) * part;
        layoutRow();
      },
      { ease: outCubic },
    );
  };

  const setMm = (value, silent) => {
    const next = clampMm(value);
    if (next === st.mm) return;
    st.mm = next;
    slicer.place(st.mm, st.pull);
    moveTag();
    ctx.cue?.('slicer-tick', (st.mm - LOW) / (HIGH - LOW));
    if (!silent && ctx.picked.has('cheese')) ctx.set({ thickness: st.mm });
  };

  const springBack = () => {
    st.stopPull?.();
    const from = st.pull;
    st.stopPull = motion.tween(
      still ? 0 : BACK_SECONDS,
      part => {
        st.pull = from * (1 - part);
        slicer.place(st.mm, st.pull);
      },
      { ease: smooth },
    );
    st.cut = false;
  };

  const land = () => {
    const had = ctx.picked.has('cheese');
    if (had) stage.show(ctx.bake, 'buttered', { instant: true });
    ctx.set({ cheese: st.taken, thickness: st.mm });
    ctx.done();
    react('cheer');
    ctx.cue?.('slice-land', (st.mm - LOW) / (HIGH - LOW));
    st.busy = false;
  };

  const cutOff = () => {
    st.busy = true;
    st.mode = null;
    pulse.hide();
    ctx.people?.baker('idle');
    ctx.cue?.('slice-cut', (st.mm - LOW) / (HIGH - LOW));
    springBack();
    if (still) return land();
    flySlice({
      stage,
      motion,
      cheese: CHEESES[st.taken].id,
      mm: st.mm,
      lifted: ctx.bake.butter === 2,
      done: land,
    });
  };

  const pointer = watchOst({
    ctx,
    space,
    ray,
    carrier,
    row,
    slicer,
    pulse,
    st,
    handleScreen,
    perX,
    perZ,
    setMm,
    focusTo,
    layoutRow,
    take,
    showPulse,
    cutOff,
    springBack,
    enterChoose,
  });

  const watch = watchControls(ctx, ['cheese', 'thickness'], bake => {
    if (st.busy) return;
    st.mm = clampMm(bake.thickness);
    if (ctx.picked.has('cheese')) {
      const changed = bake.cheese !== st.taken || st.phase === 'choose';
      st.taken = bake.cheese;
      st.focus = st.taken;
      if (changed) {
        if (st.phase === 'choose') enterSlice(false);
        else buildSlab();
      }
    }
    if (st.phase === 'slice') {
      slicer.place(st.mm, st.pull);
      moveTag();
    }
    stage.wake();
  });

  hint();
  slicer.group.visible = false;
  if (st.phase === 'choose') {
    stage.show(ctx.bake, 'buttered', { instant: true });
    row.shrink(1);
    layoutRow();
    showPulse();
  } else {
    buildSlab();
    slicer.group.visible = true;
    slicer.place(st.mm, 0);
    row.shrink(0);
    row.show(false);
    moveTag();
    showPulse();
  }
  stage.wake();

  return () => {
    pointer.off();
    watch.off();
    clearTimeout(cheer);
    ctx.people?.apprentice(wornHat(), 'idle');
    ctx.people?.baker('idle');
    motion.dispose();
    pulse.dispose();
    nameTag.dispose();
    mmTag.dispose();
    row.dispose();
    slicer.dispose();
    slab?.mesh.removeFromParent();
    slab?.dispose();
    stage.wake();
  };
};
