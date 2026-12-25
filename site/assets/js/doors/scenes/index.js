const HOUSES = [
  'boers',
  'tek',
  'kasino',
  'kiosk',
  'galaksen',
  'taarnet',
  'horoskop',
  'indeks',
  'regnskab',
  'bydel',
  'bag',
];
const loaded = new Map();

export const sceneOf = link => HOUSES.find(house => link.classList.contains(`h-${house}`)) || '';

export const loadScene = id => {
  if (!HOUSES.includes(id)) return Promise.reject(new Error(`no scene for ${id}`));
  if (!loaded.has(id)) {
    const files = Promise.all([
      import(`./${id}.js`),
      import(`./art/${id}.js`),
      import('./art/figur.js'),
      import('./kit.js'),
    ]).then(([{ scene }, own, figure, kit]) => ({
      scene,
      art: { ...figure.art, ...own.art },
      kit,
    }));
    files.catch(() => loaded.delete(id));
    loaded.set(id, files);
  }
  return loaded.get(id);
};
