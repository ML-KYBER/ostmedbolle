export const createDisplay = first => {
  let current = first;
  let last = null;

  return {
    show: (bake, made, options) => {
      last = [bake, made];
      current.show(bake, made, options);
    },
    view: (name, options) => current.view(name, options),
    dawn: amount => current.set.dawn(amount),
    picture: () => current.picture(),
    get isDrawn() {
      return !current.three;
    },
    swap: next => {
      const old = current;
      current = next;
      if (last) next.show(...last, { instant: true });
      old.dispose();
    },
  };
};
