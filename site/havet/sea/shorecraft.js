import { dayKey } from '../game/daily.js';
import { FLOUR, LAND, RADIO, STUCK } from '../game/lines.js';
import { distance } from '../game/places.js';
import { deliverFreight, isDone, sea, tell } from '../game/state.js';

const CLOSE = 15;
const SLOW = 7.4;
const ASHORE = 1.15;
const AWAY = 1.3;
const REPLAY = ['sael', 'vrag', 'storm'];
const PATIENCE = 3;

const smooth = share => share * share * (3 - 2 * share);

export const createShorecraft = voyage => {
  const { ocean, radio, sound, hud, docking, missions, goal, stall, tries } = voyage,
    { places, at, view } = ocean;
  let swing = null;

  const turnTo = (to, seconds, then) => {
    swing = { from: view.swing, to, seconds, age: 0, then };
  };

  const moor = (place, then) => {
    voyage.hold();
    sound.play('reb');
    docking.to(place.dock, ASHORE, () => {
      sound.play('stoed');
      then();
    });
  };

  const land = place => {
    moor(place, () => {});
    turnTo(0, ASHORE + 0.35, () => voyage.onLand(place.id));
  };

  const home = () => {
    moor(places.get('havn'), () => {});
    turnTo(0, ASHORE + 0.35, () => voyage.onHome());
  };

  const visitMiller = place => {
    if (missions.active) return;
    moor(place, () => {
      voyage.scene(true);
      ocean.view.setShot(null);
      radio.say(FLOUR.meet, { who: 'moeller', urgent: true });
      hud.ask(
        [
          { id: 'ja', label: FLOUR.take },
          { id: 'nej', label: FLOUR.later, soft: true },
        ],
        choice => {
          hud.ask(null);
          voyage.scene(false);
          if (choice === 'ja') missions.start('hvede');
        },
      );
    });
  };

  const into = id => `${LAND.go} ${LAND.into[id]}`;

  const atDock = () => {
    if (Math.abs(at.speed) > SLOW) return null;
    for (const place of places.values()) {
      const far = Math.min(distance(place.dock, at), distance(place, at) - place.shore);
      if (far > CLOSE) continue;
      const { id, kind } = place,
        task = goal.task;
      if (task?.id === 'fragt' && task.to === id)
        return {
          choices: [{ id: 'fragt', label: LAND.deliver }],
          action() {
            const cheese = deliverFreight(dayKey());
            voyage.freight = null;
            goal.setTask(null);
            sound.play('sted-klar');
            voyage.crew.cheer();
            radio.say(LAND.delivered, { urgent: true });
            if (cheese) voyage.cheer(cheese);
          },
        };
      if (missions.active) {
        if (task?.to !== id || distance(place.dock, at) > CLOSE) continue;
        return {
          choices: [{ id: 'laeg', label: `${LAND.dock} ${LAND.into[id]}` }],
          action: () => moor(place, () => missions.arrive(id) && voyage.ready()),
        };
      }
      if (distance(place.dock, at) > CLOSE) continue;
      if (kind === 'havn')
        return {
          choices: [{ id: 'hjem', label: `${LAND.dock} ${LAND.into.havn}`, soft: true }],
          action: home,
        };
      if (kind === 'land') {
        const choices = [{ id: 'land', label: into(id), soft: isDone(id) }];
        if (!isDone(id) && tries.count(id) >= PATIENCE)
          choices.push({ id: 'krumme', label: STUCK.skipYes, soft: true });
        return {
          choices,
          action(choice) {
            if (choice !== 'krumme') {
              land(place);
              return;
            }
            radio.say(STUCK.skipDone, { urgent: true });
            voyage.finish(id, { helped: true });
          },
        };
      }
      if (id === 'hvede')
        return {
          choices: [
            { id: 'laeg', label: `${LAND.dock} ${LAND.into.hvede}`, soft: isDone('hvede') },
          ],
          action: () => visitMiller(place),
        };
    }
    return null;
  };

  const replay = () => {
    if (missions.active || Math.abs(at.speed) > 2.4) return null;
    for (const id of REPLAY) {
      const place = places.get(id);
      if (!isDone(id) || sea().done[id].perfect || distance(place, at) > place.shore + 26) continue;
      return {
        choices: [{ id: 'igen', label: LAND.again, soft: true }],
        action: () => missions.start(id),
      };
    }
    return null;
  };

  const atStall = () => {
    if (!stall.near || missions.active || at.speed > 5) return null;
    if (tell('butik')) radio.say(RADIO.stall);
    return {
      choices: [{ id: 'varer', label: LAND.goods }],
      action: () => voyage.onCard('butik', { stall: true }),
    };
  };

  const helpOffer = () => {
    const { offer } = voyage;
    if (!offer) return null;
    return {
      choices: [
        { id: 'vis', label: STUCK.yes },
        { id: 'nej', label: STUCK.no, soft: true },
      ],
      action(choice) {
        voyage.offer = null;
        if (choice === 'vis') {
          voyage.setCourse(voyage.spotOf(offer.target));
          return;
        }
        voyage.help.leaveAlone();
        radio.say(STUCK.quiet);
      },
    };
  };

  const sailing = () =>
    voyage.pilot.active
      ? {
          choices: [{ id: 'selv', label: LAND.steer, soft: true }],
          action: () => voyage.takeOver(),
        }
      : null;

  return {
    turnTo,
    get swinging() {
      return swing !== null;
    },
    swing(dt) {
      if (!swing) return;
      swing.age += dt;
      const share = Math.min(1, swing.age / swing.seconds);
      view.setSwing(swing.from + (swing.to - swing.from) * smooth(share));
      if (share < 1) return;
      const { then } = swing;
      swing = null;
      then?.();
    },
    comeBack(then) {
      view.setSwing(0);
      turnTo(1, AWAY, then);
    },
    failed(id) {
      const count = tries.fail(id);
      if (count === 2) radio.say(STUCK.gentler);
      if (count === PATIENCE) radio.say(STUCK.skipOffer);
    },
    update(dt) {
      if (voyage.offer) {
        voyage.offer.left -= dt;
        if (voyage.offer.left <= 0) voyage.offer = null;
      }
      if (voyage.reward.open) {
        hud.ask(null);
        return;
      }
      const prompt =
        helpOffer() ?? missions.prompt() ?? atDock() ?? atStall() ?? sailing() ?? replay();
      hud.ask(prompt?.choices ?? null, prompt?.action);
    },
  };
};
