import { callAsMember } from '../../support/studio/client.mjs';
import { wanted } from '../../support/suite.mjs';

export const NO_ID = '0123456789abcdef';

const DRAFT = 'abcdef0123456789abcdef0123456789';

export const COLUMNS = [
  'side',
  'out',
  'clip',
  'touch',
  'field',
  'cover',
  'unequal',
  'contrast',
  'errors',
  'kbd',
  'focus',
  'order',
  'sheet',
  'motion',
  'shift',
  'task',
];

export const PHONES = [
  [320, 568],
  [375, 667],
  [390, 844],
  [430, 932],
  [844, 390],
  [768, 1024],
];

export const DESKTOPS = [
  [1024, 768],
  [1280, 600],
  [1440, 900],
  [1920, 1080],
  [2560, 1305],
];

export const PHONE_SHEET = '390x844';

export const DESKTOP_SHEET = '1440x900';

export const ROUTES = {
  login: () => null,
  hjem: () => '#hjem',
  'ny-sted': () => '#ny',
  'ny-karakterer': ids => `#ny/${DRAFT}/2?sted=${ids.place}`,
  'ny-detaljer': ids => `#ny/${DRAFT}/3?sted=${ids.place}`,
  'ny-udgiv': ids => `#ny/${DRAFT}/4?sted=${ids.place}`,
  steder: () => '#steder',
  sted: ids => `#sted/${ids.place}`,
  instagram: ids => `#instagram/${ids.visit}`,
  papirkurv: () => '#papirkurv',
  sikkerhed: () => '#sikkerhed',
  mere: () => '#mere',
  eksport: () => '#eksport',
  kort: ids => `#sted/${ids.place}`,
};

export const SCREENS = Object.keys(ROUTES).filter(name => wanted(name));

export const MAP_VIEWS = {
  kort: [
    {
      name: 'ny',
      hash: () => '#ny',
      section: 'ny-',
      host: '#nyt-form .pin',
      prepare: async page => {
        await page.getByRole('button', { name: 'Nyt sted' }).click();
        await page.fill('#f-lat', '55.7012');
        await page.fill('#f-lon', '12.5521');
        await page.locator('#f-lon').blur();
      },
    },
    {
      name: 'sted',
      hash: ids => `#sted/${ids.place}`,
      section: 'sted',
      host: '.sted-pin',
      needsPlace: true,
    },
  ],
};

export async function findIds(server) {
  const list = (await callAsMember(server, 'steder')).steder ?? [];
  if (!list.length) return { place: NO_ID, visit: NO_ID, longest: '' };
  const longest = list.reduce((a, b) => (b.navn.length > a.navn.length ? b : a));
  const place = (await callAsMember(server, 'sted', `&id=${longest.id}`)).sted;
  return { place: longest.id, visit: place?.besog?.[0]?.id ?? NO_ID, longest: longest.navn };
}

export async function openMap(page, view, tap) {
  await view.prepare?.(page);
  const offer = page.locator(`${view.host} button`, { hasText: 'Vis kortet' });
  if (tap) await offer.tap();
  else await offer.click();
  await page.locator(`${view.host} .pin-knap`).waitFor({ timeout: 30000 });
  return page.evaluate(
    host =>
      new Promise(resolve => {
        const node = document.querySelector(`${host} .pinvaelger`);
        const map = node.map;
        const deadline = performance.now() + 30000;
        const issues = [];
        const check = () => {
          map.once('render', () => {
            if (map.loaded()) {
              const gl = map.getCanvas().getContext('webgl2');
              const width = gl.drawingBufferWidth;
              const height = gl.drawingBufferHeight;
              const pixels = new Uint8Array(width * height * 4);
              gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
              const counts = new Map();
              for (let index = 0; index < pixels.length; index += 16) {
                const key =
                  ((pixels[index] >> 4) << 8) |
                  ((pixels[index + 1] >> 4) << 4) |
                  (pixels[index + 2] >> 4);
                counts.set(key, (counts.get(key) ?? 0) + 1);
              }
              const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
              if (counts.size >= 8 && Math.max(...counts.values()) / total < 0.93) {
                const frame = node.querySelector('.kortflade').getBoundingClientRect();
                const pin = node.querySelector('.pin-knap').getBoundingClientRect();
                const off = Math.hypot(
                  pin.left + pin.width / 2 - (frame.left + frame.width / 2),
                  pin.top + pin.height / 2 - (frame.top + frame.height / 2),
                );
                if (off > 3) issues.push(`pin ${Math.round(off)}px off the map centre`);
                resolve(issues);
                return;
              }
            }
            if (performance.now() > deadline) {
              resolve(['map did not draw']);
              return;
            }
            check();
          });
          map.triggerRepaint();
        };
        check();
      }),
    view.host,
  );
}
