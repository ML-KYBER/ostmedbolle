import { openCard } from '../cards/card.js';
import { openChart } from '../cards/chart.js';
import { button, el } from '../cards/dom.js';
import { CARD, DONE, FOG, LAND, MISSION_TITLES, PAGE } from '../game/lines.js';
import { placeOf } from '../game/places.js';
import { finishMission, isDone, sixes } from '../game/state.js';

const STORY = { ...DONE, seks: FOG.captain };

const say = (title, lines, extra = null) =>
  openCard({
    title,
    className: 'blad-smal',
    build: (body, close) => {
      body.append(...lines.map(line => el('p', {}, line)));
      if (extra) body.append(button(extra.label, () => extra.run(close), 'kn-ost kn-bred'));
    },
  });

export const sailWithoutDepth = ({ playLand, back, onCard, to = null }) => {
  const settle = (id, result) => {
    if (result?.done) finishMission(id, result);
    back();
    if (!result) say(placeOf(id).name, [LAND.locked]);
    else if (result.done) say(MISSION_TITLES[id], DONE[id]);
  };
  const postcard = {
    label: CARD.title,
    run(close) {
      close(true);
      onCard('postkort');
    },
  };
  const visit = async ({ id, kind, name }) => {
    if (kind === 'land') return settle(id, await playLand(id).catch(() => null));
    back();
    if (!STORY[id]) return;
    const count = sixes().length;
    if (id === 'seks' && count < 3) return say(name, [FOG.shut({ count })]);
    say(name, [PAGE.seaOnly], {
      label: PAGE.tellMe,
      run(close) {
        close(true);
        if (!isDone(id)) finishMission(id, { helped: true });
        say(MISSION_TITLES[id], STORY[id], id === 'seks' ? postcard : null);
      },
    });
  };
  back();
  if (to) return visit(to);
  const chart = openChart({ onCourse: visit });
  chart.body.prepend(el('p', {}, PAGE.noDepth));
};
