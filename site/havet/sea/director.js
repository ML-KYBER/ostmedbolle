import { createSurprises } from './surprises.js';

const QUIET = 17;

export const createDirector = ({ ocean, wildlife, drift, traffic, weather, stall }) => {
  let quiet = 0,
    sailed = 0;

  const ideas = createSurprises({
      ocean,
      wildlife,
      drift,
      traffic,
      weather,
      stall,
      sailed: () => sailed,
    }),
    used = new Map();

  return {
    calm() {
      quiet = 0;
    },
    update(dt, free) {
      if (!free) return;
      sailed += dt;
      quiet += dt;
      if (quiet < QUIET) return;
      quiet = QUIET - 6;
      const list = ideas
        .filter(idea => idea.fits())
        .map(idea => ({
          idea,
          weight: idea.worth() / (1 + (used.get(idea.id) ?? 0) * 1.5) + Math.random(),
        }))
        .sort((a, b) => b.weight - a.weight);
      for (const { idea } of list) {
        if (idea.run() === null) continue;
        used.set(idea.id, (used.get(idea.id) ?? 0) + 1);
        quiet = 0;
        return;
      }
    },
  };
};
