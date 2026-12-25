const NEW_STOP = 0.05;

export const createProgress = ({ stage, layout, motion }) => {
  const moveListeners = [];
  const arriveListeners = [];
  let shown = 0;
  let index = null;
  let lastStop = 0;

  const nearest = () => layout.indexAt(Math.round(motion.shown));

  const publish = () => {
    const slot = motion.shown;
    const hasMoved = slot !== shown;
    if (!hasMoved && index !== null) return;
    shown = slot;
    stage.setProgress(slot);
    const next = nearest();
    if (next !== index) {
      index = next;
      stage.focus(next);
    }
    if (hasMoved) for (const listener of moveListeners) listener(slot, next);
  };

  const isNewStop = () => Math.abs(motion.shown - lastStop) >= NEW_STOP;

  const arrive = () => {
    lastStop = motion.shown;
    const stop = nearest();
    for (const listener of arriveListeners) listener(stop);
  };

  const restart = () => {
    shown = stage.progress;
    index = null;
    publish();
  };

  return {
    nearest,
    publish,
    isNewStop,
    arrive,
    restart,
    waiting: () => motion.shown - shown,
    onMove: listener => moveListeners.push(listener),
    onArrive: listener => arriveListeners.push(listener),
  };
};
