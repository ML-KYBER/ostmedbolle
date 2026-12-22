export const watchPointer = (root, handlers) => {
  let active = null;

  const finish = (event, name) => {
    if (!active) return;
    const held = active;
    active = null;
    try {
      root.releasePointerCapture(held.id);
    } catch {}
    handlers[name]?.(event, held);
  };

  const down = event => {
    if (active || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const taken = handlers.down?.(event);
    if (taken === false) return;
    active = { id: event.pointerId, time: event.timeStamp, x: event.clientX, y: event.clientY };
    try {
      root.setPointerCapture(event.pointerId);
    } catch {}
  };
  const move = event => {
    if (active && event.pointerId === active.id) handlers.move?.(event, active);
  };
  const up = event => {
    if (active && event.pointerId === active.id) finish(event, 'up');
  };
  const cancel = event => {
    if (active && event.pointerId === active.id) finish(event, 'cancel');
  };
  const hidden = () => {
    if (document.hidden) finish(null, 'cancel');
  };

  root.addEventListener('pointerdown', down);
  root.addEventListener('pointermove', move);
  root.addEventListener('pointerup', up);
  root.addEventListener('pointercancel', cancel);
  root.addEventListener('lostpointercapture', cancel);
  document.addEventListener('visibilitychange', hidden);

  return {
    get active() {
      return active;
    },
    cancel: () => finish(null, 'cancel'),
    off: () => {
      root.removeEventListener('pointerdown', down);
      root.removeEventListener('pointermove', move);
      root.removeEventListener('pointerup', up);
      root.removeEventListener('pointercancel', cancel);
      root.removeEventListener('lostpointercapture', cancel);
      document.removeEventListener('visibilitychange', hidden);
      if (active) {
        try {
          root.releasePointerCapture(active.id);
        } catch {}
        active = null;
      }
    },
  };
};
