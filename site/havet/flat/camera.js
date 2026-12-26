import { near } from './draw.js';

export const createCamera = still => {
  const camera = {
    x: 0,
    y: 0,
    zoom: 1,
    shake: 0,
    left: 0,
    top: 0,
    width: 1,
    height: 1,
    bump: amount => {
      if (!still) camera.shake = Math.max(camera.shake, amount);
    },
    step: dt => {
      camera.shake = near(camera.shake, 0, 7, dt);
    },
    frame: view => {
      camera.width = view.w / camera.zoom;
      camera.height = view.h / camera.zoom;
      camera.left = camera.x - camera.width / 2;
      camera.top = camera.y - camera.height / 2;
    },
    world: (ctx, view, time) => {
      camera.frame(view);
      const k = view.dpr * camera.zoom;
      const jx = Math.sin(time * 71) * camera.shake;
      const jy = Math.cos(time * 57) * camera.shake;
      ctx.setTransform(k, 0, 0, k, (jx - camera.left) * k, (jy - camera.top) * k);
    },
    screen: (ctx, view) => ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0),
    toScreen: (x, y) => [(x - camera.left) * camera.zoom, (y - camera.top) * camera.zoom],
  };
  return camera;
};
