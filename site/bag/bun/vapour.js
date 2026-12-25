const BURNT = 2.2;
const STEAM_SECONDS = { halv: 2.2, ristet: 3.2 };
const STEAM_GAP = 0.22;
const SMOKE_GAP = 0.3;

export const createVapour = ({ steam, smoke }) => {
  let steamLeft = 0;
  let gap = 0;

  const emitSteam = (clock, top) =>
    steam.emit(Math.sin(clock * 7) * 0.22, top * 0.5, Math.cos(clock * 5) * 0.12, 0.12);

  const emitSmoke = (clock, top) =>
    smoke.emit(Math.sin(clock * 6) * 0.25, top * 0.8, Math.cos(clock * 4) * 0.1, 0.13);

  const stopSteam = () => {
    steamLeft = 0;
    steam.clear();
  };

  return {
    startSteam: cutId => {
      steamLeft = STEAM_SECONDS[cutId];
    },
    stopSteam,
    clear: () => {
      stopSteam();
      smoke.clear();
    },
    step: (dt, clock, { baked, amount }, top) => {
      const isBurnt = baked > 0.9 && amount >= BURNT;
      gap -= dt;
      if (steamLeft > 0) {
        steamLeft -= dt;
        if (gap <= 0) {
          emitSteam(clock, top);
          gap = STEAM_GAP;
        }
      } else if (isBurnt && gap <= 0) {
        emitSmoke(clock, top);
        gap = SMOKE_GAP;
      }
      const hasSteam = steam.step(dt);
      const hasSmoke = smoke.step(dt);
      return hasSteam || hasSmoke || steamLeft > 0 || isBurnt;
    },
  };
};
