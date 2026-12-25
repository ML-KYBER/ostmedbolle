import { PICTURE } from './set-plan.js';

export const createPlatePicture = ({ renderer, set, lens, seats, journey, bun, render, wake }) => {
  const { width, height, frame: box } = PICTURE;

  const stack = parts => {
    const sheet = document.createElement('canvas');
    sheet.width = width;
    sheet.height = height;
    const pen = sheet.getContext('2d');
    for (const part of parts) pen.drawImage(part, 0, 0, width, height);
    return sheet;
  };

  return async () => {
    journey.finish();
    const [behind, before] = await set.raster(box, width, height);
    const kept = { frame: lens.frame, seat: seats.taken, ratio: renderer.getPixelRatio() };
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    lens.aim(box);
    seats.sit('plate');
    bun.step(0, true);
    render();
    const sheet = stack([behind, renderer.domElement, before]);
    renderer.setPixelRatio(kept.ratio);
    lens.fit();
    lens.aim(kept.frame);
    seats.sit(kept.seat);
    render();
    wake();
    return sheet;
  };
};
