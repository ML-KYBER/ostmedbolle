export const createHandTools = (stage, face, tools, still) => {
  const timers = {};

  const putAway = (name, milliseconds) => {
    clearTimeout(timers[name]);
    timers[name] = setTimeout(
      () => {
        tools[name].visible = false;
        stage.wake();
      },
      still ? 0 : milliseconds,
    );
  };

  return {
    show: (name, { x, z }, height) => {
      clearTimeout(timers[name]);
      tools[name].visible = true;
      tools[name].position.set(x, face.level + height, z);
      stage.wake();
    },
    putAway,
    putAllAway: milliseconds => {
      for (const name of Object.keys(tools)) putAway(name, milliseconds);
    },
    stop: () => {
      for (const timer of Object.values(timers)) clearTimeout(timer);
    },
  };
};
