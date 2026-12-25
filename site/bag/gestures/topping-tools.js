export const createHandTools = (stage, face, tools, still) => {
  let timer = 0;

  const putAway = (name, milliseconds) => {
    clearTimeout(timer);
    timer = setTimeout(
      () => {
        tools[name].visible = false;
        stage.wake();
      },
      still ? 0 : milliseconds,
    );
  };

  return {
    show: (name, { x, z }, height) => {
      clearTimeout(timer);
      tools[name].visible = true;
      tools[name].position.set(x, face.level + height, z);
      stage.wake();
    },
    putAway,
    putAllAway: milliseconds => {
      for (const name of Object.keys(tools)) putAway(name, milliseconds);
    },
    stop: () => clearTimeout(timer),
  };
};
