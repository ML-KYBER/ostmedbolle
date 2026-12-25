export const TAP_PX = 12;
const TAP_MS = 500;

export const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const pointOf = event => ({ x: event.clientX, y: event.clientY });

export const isQuick = (event, start) => event.timeStamp - start.time < TAP_MS;

export const isTap = (event, start) => gap(pointOf(event), start) < TAP_PX && isQuick(event, start);

export const watchPointer = (root, handlers) => {
  let active = null;

  const letGo = id => {
    try {
      root.releasePointerCapture(id);
    } catch {}
  };

  const finish = (name, event) => {
    if (!active) return;
    const start = active;
    active = null;
    letGo(start.id);
    handlers[name](event, start);
  };

  const isActive = event => active !== null && event.pointerId === active.id;

  const listeners = {
    pointerdown: event => {
      if (active || (event.pointerType === 'mouse' && event.button !== 0)) return;
      if (handlers.down(event) === false) return;
      active = { id: event.pointerId, time: event.timeStamp, ...pointOf(event) };
      try {
        root.setPointerCapture(event.pointerId);
      } catch {}
    },
    pointermove: event => {
      if (isActive(event)) handlers.move?.(event, active);
    },
    pointerup: event => {
      if (isActive(event)) finish('up', event);
    },
    pointercancel: event => {
      if (isActive(event)) finish('cancel', event);
    },
    lostpointercapture: event => {
      if (isActive(event)) finish('cancel', event);
    },
  };

  const onVisibility = () => {
    if (document.hidden) finish('cancel', null);
  };

  for (const [name, listener] of Object.entries(listeners)) root.addEventListener(name, listener);
  document.addEventListener('visibilitychange', onVisibility);

  return {
    get isHeld() {
      return active !== null;
    },
    off: () => {
      for (const [name, listener] of Object.entries(listeners))
        root.removeEventListener(name, listener);
      document.removeEventListener('visibilitychange', onVisibility);
      if (active) letGo(active.id);
      active = null;
    },
  };
};
