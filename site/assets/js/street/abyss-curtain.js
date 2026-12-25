const LIFT = 600;
const SLIDE = 450;
const root = document.documentElement;

/** The dark that rises over the edge. The page's own bars slide out of the way with it. */
export function createCurtain(calm) {
  const dark = document.createElement('div');
  dark.className = 'afgrund-dunkel';
  dark.hidden = true;
  dark.setAttribute('aria-hidden', 'true');
  document.body.append(dark);
  let liftTimer = 0;
  let slideTimer = 0;

  const hide = () => {
    clearTimeout(liftTimer);
    dark.hidden = true;
    dark.classList.remove('op', 'ud');
  };
  const cover = () => {
    dark.classList.remove('ud');
    dark.hidden = false;
    dark.classList.add('op');
  };
  const rise = () => {
    clearTimeout(liftTimer);
    dark.classList.remove('ud');
    dark.hidden = false;
    if (!calm.matches) void dark.offsetWidth;
    dark.classList.add('op');
  };
  const lift = () => {
    if (calm.matches) return hide();
    dark.classList.add('ud');
    dark.classList.remove('op');
    liftTimer = setTimeout(hide, LIFT);
  };

  const barsOut = () => {
    clearTimeout(slideTimer);
    root.classList.remove('afgrund-hjem');
    root.classList.add('afgrund-ind');
  };
  const barsBack = slide => {
    clearTimeout(slideTimer);
    root.classList.toggle('afgrund-hjem', slide && !calm.matches);
    root.classList.remove('afgrund-ind');
    if (slide) slideTimer = setTimeout(() => root.classList.remove('afgrund-hjem'), SLIDE);
  };

  return { hide, cover, rise, lift, barsOut, barsBack, slideTime: SLIDE };
}
