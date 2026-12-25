const MOVED_AT = 0.12;
const REST_MS = 140;
const SNAPPED = 0.03;

export const createCloseView = ({ stage, walker, layout, still, onSettled }) => {
  let wanted = false;
  let held = false;
  let restAt = null;
  let timer = 0;
  let sharp = false;

  const settled = () => {
    if (wanted && !sharp) {
      sharp = true;
      dispatchEvent(new Event('resize'));
    }
    onSettled();
  };

  const set = value => {
    if (value === wanted) return;
    wanted = value;
    stage.setCloseUp(value, { done: settled });
  };

  const atRest = () => {
    const slot = walker.progress;
    const near = Math.round(slot);
    if (
      held ||
      Math.abs(slot - near) > SNAPPED ||
      layout.indexAt(near) < 0 ||
      layout.indexAt(near) === layout.count - 1
    )
      return;
    restAt = slot;
    set(true);
  };

  walker.onMove(slot => {
    clearTimeout(timer);
    if (held) return;
    if (restAt === null || Math.abs(slot - restAt) > MOVED_AT) {
      restAt = null;
      set(false);
    }
    timer = setTimeout(atRest, still ? 0 : REST_MS);
  });

  return {
    hold: value => {
      held = value;
      clearTimeout(timer);
      if (value) {
        restAt = null;
        wanted = false;
        stage.setCloseUp(false, { instant: true });
      } else timer = setTimeout(atRest, REST_MS);
    },
  };
};
