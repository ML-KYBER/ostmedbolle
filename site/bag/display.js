export const createDisplay = first => {
  let current = first,
    last = null;
  return {
    show: (bake, made, options) => {
      last = [bake, made];
      return current.show(bake, made, options);
    },
    view: (name, options) => current.view(name, options),
    wake: () => current.wake(),
    line: on => current.line(on),
    picture: () => current.picture(),
    get three() {
      return current.three;
    },
    set: {
      dawn: amount => current.set.dawn(amount),
      heat: amount => current.set.heat(amount),
      pan: amount => current.set.pan(amount),
    },
    swap: next => {
      const old = current;
      current = next;
      if (last) next.show(...last, { instant: true });
      old.dispose();
    },
  };
};
