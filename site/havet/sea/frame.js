import { STUCK } from '../game/lines.js';
import { bearing, distance } from '../game/places.js';
import { angleTo } from './motion.js';

const AGROUND = { free: 3.2, mission: 5.5 };

const createHelm = voyage => {
  const { at, hud, radio, gull, missions, glasses, pilot, help, director } = voyage;
  const { drift, borders, shorecraft, story, tags, ocean } = voyage;
  let tagsIn = 0;
  let pushedRest = 0;

  const followWheel = () => {
    const wheel = drift.wheel();
    const away = wheel ? distance(wheel, at) : Infinity;
    if (gull.mode === 'follow' && away < 130 && away > 20) gull.circle(wheel);
    else if (gull.mode === 'circle' && away > 160) gull.follow();
  };

  const showWay = (current, target, way) => {
    const known = target.x !== null;
    hud.setGoal(current.short);
    hud.setNeedle(
      known ? -angleTo(ocean.view.heading, way) : null,
      known ? distance(at, target) : null,
    );
  };

  const showTags = (dt, animal) => {
    tagsIn -= dt;
    if (tagsIn <= 0) {
      tagsIn = 0.25;
      tags.measure();
    }
    tags.update(animal);
  };

  const pushOff = dt => {
    pushedRest -= dt;
    if (at.aground <= (missions.active ? AGROUND.mission : AGROUND.free)) return;
    at.aground = 0;
    at.speed = -4;
    if (pushedRest <= 0) radio.say(STUCK.ashore, { urgent: true });
    pushedRest = 25;
  };

  return (dt, current, target, way) => {
    borders.discover();
    const open = !missions.active && !glasses.on;
    const calm = open && !pilot.active;
    if (!calm) help.event();
    help.pause(!calm || voyage.offer !== null || radio.talking);
    help.update(dt, target, at);
    director.update(dt, open && at.speed > 1);
    followWheel();
    shorecraft.update(dt);
    const animal = glasses.on ? null : glasses.nearby();
    hud.pulse('kikkert', Boolean(animal) && at.speed < 9.6 && !missions.active);
    story.update(dt, { speed: at.speed, animal, free: calm });
    showWay(current, target, way);
    showTags(dt, animal);
    pushOff(dt);
  };
};

export const createFrame = voyage => {
  const { ocean, at, places, goal, controls, docking, shorecraft, roller, borders } = voyage;
  const { weather, beam, crew, gull, traffic, stall, wildlife, drift, lamp, friend } = voyage;
  const { missions, radio, sound, homecoming } = voyage;
  const atHelm = createHelm(voyage);

  const moveAll = (dt, time, free) => {
    crew.update(dt, time);
    gull.update(dt, time);
    traffic.update(dt, time);
    stall.update(dt, time);
    wildlife.update(dt, time, free && !missions.active && at.z < -118 && weather.mist < 0.1);
    drift.update(dt, time);
    lamp.update(voyage.night);
    friend.update(dt, time);
    missions.update(dt, time);
  };

  const hum = () => {
    sound.loop('water', Math.min(1, 0.12 + at.pace * 0.7));
    sound.loop('harbour', Math.max(0, 1 - distance(at, places.get('havn')) / 90) * 0.6);
  };

  return dt => {
    const current = goal.current(at);
    const target = voyage.spotOf(current);
    const way = target.x === null ? 0 : bearing(at, target);
    const free = !voyage.busy && !docking.busy;
    const input = controls.read(dt);
    docking.update(dt);
    shorecraft.swing(dt);
    voyage.film?.update(dt);
    homecoming.update(dt);
    roller.update(dt);
    ocean.update(dt, input, { goal: angleTo(at.heading, way) });
    const { time } = ocean;
    borders.keepInside(dt);
    weather.update(dt, time);
    beam.update(dt, way, voyage.night);
    moveAll(dt, time, free);
    radio.update(dt);
    hum();
    if (free) atHelm(dt, current, target, way);
  };
};
