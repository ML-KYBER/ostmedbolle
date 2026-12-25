const FLIGHT_SECONDS = 3.8;

export const createStory = ({ camera, sun, meteor, explosion, knocks, figure, hooks }) => {
  const story = { stage: 'calm', launchedAt: 0, impactAt: 0 };

  const isTimeToLaunch = ({ now, seconds }) =>
    figure.bornAt > 0 && now - figure.bornAt > 3500 && seconds > 9.5;

  const launch = seconds => {
    story.stage = 'flight';
    story.launchedAt = seconds;
    meteor.launch(camera);
    if (hooks.launch) hooks.launch();
  };

  const explode = seconds => {
    story.stage = 'explosion';
    story.impactAt = seconds;
    meteor.hide();
    explosion.ignite();
    knocks.blastAway(figure.holder.position, sun.position);
    if (!hooks.boom) return;
    const spot = sun.position.clone().project(camera);
    hooks.boom(((spot.x + 1) / 2) * innerWidth, ((1 - spot.y) / 2) * innerHeight);
  };

  const fly = ({ seconds, delta }) => {
    const progress = Math.min(1, (seconds - story.launchedAt) / FLIGHT_SECONDS);
    meteor.fly(progress, sun.position, delta);
    if (progress >= 1) explode(seconds);
  };

  const burn = ({ seconds, delta }) => {
    const sinceImpact = seconds - story.impactAt;
    const spread = 1 - Math.pow(1 - Math.min(1, sinceImpact / 1.1), 3);
    sun.burst(sinceImpact, spread);
    explosion.spread(sinceImpact, spread, delta);
  };

  return {
    advance: time => {
      if (story.stage !== 'explosion') sun.pulse(time.drift);
      if (story.stage === 'calm' && isTimeToLaunch(time)) launch(time.seconds);
      if (story.stage === 'flight') fly(time);
      else if (story.stage === 'explosion') burn(time);
      meteor.coolTrail(time.delta);
    },
    sinceImpact: seconds => (story.stage === 'explosion' ? seconds - story.impactAt : null),
    reset: () => {
      story.stage = 'calm';
      sun.reset();
      meteor.reset();
      explosion.reset();
    },
  };
};
