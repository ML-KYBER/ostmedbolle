import { steder } from '../../../site/kort/steder.js';
import { tourStops } from '../../../site/taarnet/guide/tour-stops.js';
import { towerFrom } from '../../../site/taarnet/tower-data.js';

const { niches } = towerFrom(steder);

export const data = {
  niches,
  expected: steder.filter(place => place.besog?.length).length,
  stops: tourStops(niches),
};
