export const createCheer = (people, milliseconds) => {
  let timer = 0;

  return {
    now: () => {
      people?.apprentice('cheer');
      clearTimeout(timer);
      timer = setTimeout(() => people?.apprentice('idle'), milliseconds);
    },
    stop: () => {
      clearTimeout(timer);
      people?.apprentice('idle');
    },
  };
};
