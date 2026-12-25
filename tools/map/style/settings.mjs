const WITHOUT = new Set((process.env.UDEN || '').split(',').filter(Boolean));
export const PARTS = {
  lettering: !WITHOUT.has('skrift'),
  water: !WITHOUT.has('vand'),
  roads: !WITHOUT.has('veje'),
  paper: !WITHOUT.has('papir'),
};

export const HAND = 'Caveat Brush Regular';
export const NAME = ['coalesce', ['get', 'name:da'], ['get', 'name:en'], ['get', 'name']];
