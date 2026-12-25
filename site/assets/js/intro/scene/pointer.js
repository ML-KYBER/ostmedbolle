import * as THREE from '../../../three/three.module.min.js';

export const createAim = (canvas, camera) => {
  const raycaster = new THREE.Raycaster();
  const spot = new THREE.Vector2();
  return (x, y) => {
    const box = canvas.getBoundingClientRect();
    spot.set(((x - box.left) / box.width) * 2 - 1, ((box.top - y) / box.height) * 2 + 1);
    raycaster.setFromCamera(spot, camera);
    return raycaster;
  };
};

export const listenForPointer = (canvas, { isOverFigure, turn, tap }) => {
  let grip = null;
  let hover = null;
  let hoverCheckedAt = 0;

  canvas.addEventListener('pointerdown', event => {
    const holdsFigure = isOverFigure(event.clientX, event.clientY);
    grip = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      at: event.timeStamp,
      hasMoved: false,
      holdsFigure,
    };
    if (holdsFigure) canvas.classList.add('grab');
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {}
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse') hover = [event.clientX, event.clientY];
    if (!grip || grip.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - grip.startX, event.clientY - grip.startY) > 8)
      grip.hasMoved = true;
    if (grip.holdsFigure) turn(event.clientX - grip.x, event.clientY - grip.y);
    grip.x = event.clientX;
    grip.y = event.clientY;
  });
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    canvas.classList.remove('gribbar');
  });
  const release = event => {
    if (!grip || grip.id !== event.pointerId) return;
    if (event.type === 'pointerup' && !grip.hasMoved && event.timeStamp - grip.at < 600)
      tap(event.clientX, event.clientY);
    grip = null;
    canvas.classList.remove('grab');
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  return {
    holdsFigure: () => Boolean(grip?.holdsFigure),
    showGrip: now => {
      if (!hover || grip || now - hoverCheckedAt <= 120) return;
      hoverCheckedAt = now;
      canvas.classList.toggle('gribbar', isOverFigure(hover[0], hover[1]));
    },
    forget: () => {
      grip = null;
      hover = null;
    },
  };
};
