import * as THREE from '../../assets/three/three.module.min.js';
import { clamp } from '../../assets/js/core/numbers.js';
import { makeCanvas } from '../../assets/js/core/pictures.js';
import { symbolImage } from '../game/art.js';
import { built, sea } from '../game/state.js';
import { card, discard } from '../models/kit.js';
import { topOf } from '../quay/framing.js';
import { paintsOf } from '../quay/paints.js';
import { WATERLINE, flagsFor, papersFor, setFor } from '../quay/set.js';
import { LENS } from './view.js';

const EYE = 2.4;
const BOAT = 1700;
const TURNS = 420;
/** The sky goes on beside and over the picture, for the camera turns before it has faded. */
const SKY = { beside: 3000, over: 400 };
const AWAY = { luft: 440, himmel: 430, fjern: 330, skib: 7.5, bag: 2.5, kaj: 1.25, folk: 1.5 };
const ORDER = { luft: -8, himmel: -7, fjern: -6 };
const RISES = { luft: 0.1, himmel: 0.1, fjern: 0.1, kaj: 0.12, skib: 0.24, bag: 0.32, folk: 0.55 };
const RISING = 0.4;
const SHARP = { himmel: 1.4, fjern: 1, skib: 1.5, bag: 2, kaj: 1.4, folk: 2.2 };

/** How the quay's stylesheet dims things at night. */
const DIM = '#bdbdbd';
const AWAKE = '#e0e0e0';
const LIT = '#ffffff';
const CLOUD = 0.45;

const springy = share => 1 + 2.4 * (share - 1) ** 3 + 1.4 * (share - 1) ** 2;

const noteImage = ({ width, height, fill }) => {
  const [canvas, pen] = makeCanvas(width * 2, height * 2);
  pen.fillStyle = fill;
  pen.strokeStyle = '#2b1d14';
  pen.lineWidth = 6;
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);
  return canvas;
};

const skyImage = (paints, { height }) => {
  const [canvas, pen] = makeCanvas(4, 512);
  const whole = height + SKY.over;
  const fall = pen.createLinearGradient(0, 0, 0, canvas.height);
  fall.addColorStop(SKY.over / whole, paints.get('--hoej'));
  fall.addColorStop((SKY.over + height * 0.6) / whole, paints.get('--lav'));
  pen.fillStyle = fall;
  pen.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
};

const skyOver = ({ x, top, width, height }) => ({
  x: x - width / 2 - SKY.beside,
  y: top - SKY.over,
  width: width + 2 * SKY.beside,
  height: height + SKY.over,
});

/** What the quay shows, for the camera at sea: in metres, seen from the boat. */
export const shotOf = ({ x, middle, height }) => ({
  half: height / 200,
  ahead: (x - BOAT) / 100,
  aim: (WATERLINE - middle) / 100,
});

const flagsNow = night => flagsFor({ night, built: built(), done: sea().done });

/** A set is built for what stands on the quay and for the window; it fits until one of them changes. */
export const keyOf = ({ night, frame }) =>
  [...flagsNow(night), frame.width, frame.height].join(' ');

/** Sets a card where the camera sees it as on the quay, however far behind the boat it stands. */
const placeIn = frame => {
  const reach = frame.height / 200 / Math.tan((LENS.flat * Math.PI) / 360);
  const centre = (BOAT - frame.x) / 100;
  return (image, { x, y, width, height, turn = 0 }, away, night) => {
    const grow = (reach + away) / reach;
    const mesh = card(image, (width / 100) * grow, (height / 100) * grow, { night });
    const foot = (WATERLINE - y - height) / 100;
    const along = (BOAT - x - width / 2) / 100;
    mesh.rotation.set(0, Math.PI / 2, (-turn * Math.PI) / 180, 'YXZ');
    mesh.position.set(-away, EYE + (foot - EYE) * grow, centre + (along - centre) * grow);
    return mesh;
  };
};

const tintOf = ({ id, glows }, awake) => {
  if (glows) return LIT;
  return id === 'baadhus' && awake ? AWAKE : DIM;
};

const inSight = ({ x, width }) => {
  const edge = width / 2 + TURNS;
  return entry =>
    ['himmel', 'fjern'].includes(entry.layer) ||
    (entry.x + entry.width > x - edge && entry.x < x + edge);
};

export const buildPaperSet = async ({ night, frame }) => {
  const flags = flagsNow(night);
  const awake = !flags.has('shut');
  const paints = paintsOf({ night, awake });
  const place = placeIn(frame);
  const group = new THREE.Group();
  const rising = [];
  const images = new Map();

  const picture = (sheet, id, scale) => {
    const key = `${sheet}#${id}`;
    if (!images.has(key)) images.set(key, symbolImage(sheet, id, scale, paints));
    return images.get(key);
  };

  const stand = (mesh, layer, full = 1) => {
    const fades = layer in ORDER;
    if (fades) {
      mesh.material.fog = false;
      mesh.renderOrder = ORDER[layer];
    } else {
      mesh.material.alphaTest = 0.4;
      mesh.material.depthWrite = true;
    }
    rising.push({ mesh, from: RISES[layer], fades, full });
    group.add(mesh);
  };

  const sky = place(skyImage(paints, frame), skyOver(frame), AWAY.luft, LIT);
  sky.name = 'luft';
  stand(sky, 'luft');
  await Promise.all(
    setFor(flags)
      .filter(inSight(frame))
      .map(async entry => {
        const layer = entry.id === 'kaptajn' ? 'folk' : entry.layer;
        const image = await picture(entry.sheet, entry.id, SHARP[layer]);
        const spot = { ...entry, y: topOf(entry, frame) };
        const mesh = place(image, spot, AWAY[layer], tintOf(entry, awake));
        mesh.name = entry.id;
        if (entry.flip) mesh.scale.x = -1;
        stand(mesh, layer, night && entry.id.startsWith('sky-') ? CLOUD : 1);
      }),
  );
  for (const note of papersFor(flags))
    stand(place(noteImage(note), note, AWAY.bag - 0.12, DIM), 'bag');

  return {
    group,
    frame,
    /** The cards stand up one layer at a time, as in a pop-up book, and the sky fades in. */
    rise(share) {
      for (const { mesh, from, fades, full } of rising) {
        const up = clamp((share - from) / RISING, 0, 1);
        mesh.visible = up > 0;
        if (fades) mesh.material.opacity = up * full;
        else mesh.scale.y = Math.max(0.002, springy(up));
      }
    },
    dispose() {
      for (const mesh of [...group.children]) discard(mesh);
      group.removeFromParent();
    },
  };
};
