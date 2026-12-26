import { createClimb } from './climb.js';
import { createLight } from './light.js';

export const play = (stage, end) => {
  const { dom, lines, particles, camera, view } = stage;
  let part = null;
  let phase = 'climb';
  let veil = 0;
  let clock = 0;

  const finish = seconds =>
    end({ done: true, ms: Math.round(clock * 1000), perfect: seconds < 28, cheese: 0 });

  const lightUp = () => {
    particles.clear();
    phase = 'light';
    veil = 1;
    part = createLight(stage, finish);
    part.resize();
    dom.status(lines.melding.lys);
    dom.hint('drej', lines.greb);
  };

  part = createClimb(stage, lightUp);
  dom.label(lines.op);
  stage.start({
    step: dt => {
      clock += dt;
      part.step(dt);
      veil = Math.max(0, veil - dt * 1.3);
      stage.probe({ phase, t: clock, ...part.state, along: part.along });
    },
    draw: ctx => {
      part.draw(ctx);
      if (!veil) return;
      camera.screen(ctx, view);
      ctx.fillStyle = `rgba(255,240,190,${veil})`;
      ctx.fillRect(0, 0, view.w, view.h);
    },
    resize: () => part.resize(),
  });
  dom.status(lines.melding.start);
  dom.hint('hold', lines.op);
};
