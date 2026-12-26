import { layers } from '@protomaps/basemaps';
import { writeFileSync } from 'node:fs';
import { DAY, DRAWN, NIGHT } from './style/colours.mjs';
import { extraLayers } from './style/layers.mjs';
import { HAND, NAME, PARTS } from './style/settings.mjs';

const OUT = ['site/kort/stil.js', 'studio/public/assets/map/stil.js'].map(
  file => new URL(`../../${file}`, import.meta.url),
);

const HAND_LETTERED = new Set([
  'places_subplace',
  'places_locality',
  'places_region',
  'places_country',
  'water_label_ocean',
  'water_label_lakes',
  'water_waterway_label',
  'earth_label_islands',
]);
const CASING = new Set([
  'roads_major_casing_late',
  'roads_major_casing_early',
  'roads_link_casing',
  'roads_bridges_major_casing',
  'roads_bridges_link_casing',
]);
const MOTORWAY_CASING = new Set([
  'roads_highway_casing_late',
  'roads_highway_casing_early',
  'roads_bridges_highway_casing',
]);
const FONTS = {
  regular: 'Noto Sans Regular',
  bold: 'Noto Sans Medium',
  italic: 'Noto Sans Italic',
};
const DROP = new Set(['roads_oneway', 'roads_shields', 'pois', 'address_label']);
const LITE = new Set([
  'earth',
  'landcover',
  'landuse_park',
  'landuse_urban_green',
  'water',
  'water_river',
  'roads_minor',
  'roads_major',
  'roads_highway',
  'roads_rail',
  'boundaries_country',
  'boundaries',
  'water_label_ocean',
  'earth_label_islands',
  'water_label_lakes',
  'places_subplace',
  'places_region',
  'places_locality',
  'places_country',
]);
const SENTENCE_CASE = new Set([
  'places_country',
  'places_region',
  'water_label_ocean',
  'water_label_lakes',
  'earth_label_islands',
  'water_waterway_label',
]);

const layoutOf = (id, layout) => {
  if ('text-field' in layout) layout['text-field'] = NAME;
  for (const k of Object.keys(layout)) if (k.startsWith('icon-')) delete layout[k];
  if (id === 'places_subplace') {
    layout['text-transform'] = 'none';
    layout['text-letter-spacing'] = 0;
    layout['text-font'] = [FONTS.bold];
    layout['text-size'] = ['interpolate', ['linear'], ['zoom'], 11, 12, 14, 15, 16, 17];
  }
  if (id === 'places_locality' && !PARTS.lettering) layout['text-font'] = [FONTS.bold];
  if (SENTENCE_CASE.has(id)) {
    layout['text-transform'] = 'none';
    layout['text-letter-spacing'] = 0;
  }
};

const paintCasing = (id, paint, colours) => {
  if (!PARTS.roads) return;
  if (CASING.has(id)) paint['line-color'] = colours.casing;
  if (MOTORWAY_CASING.has(id)) paint['line-color'] = colours.motorwayCasing;
};

const letterByHand = (layout, paint) => {
  layout['text-font'] = [HAND];
  layout['text-letter-spacing'] = 0;
  paint['text-halo-width'] = 1.4;
  paint['text-halo-blur'] = 0.4;
};

const restyle = (layer, colours) => {
  const layout = layer.layout ? { ...layer.layout } : undefined;
  const paint = layer.paint ? { ...layer.paint } : undefined;
  const filter =
    PARTS.roads && layer.id === 'roads_rail'
      ? { filter: ['all', layer.filter, ['has', 'is_tunnel']] }
      : {};
  paintCasing(layer.id, paint, colours);
  if (layout) layoutOf(layer.id, layout);
  if (PARTS.lettering && HAND_LETTERED.has(layer.id)) letterByHand(layout, paint);
  return { ...layer, ...filter, ...(layout ? { layout } : {}), ...(paint ? { paint } : {}) };
};

const build = (flavor, colours) => {
  const palette = PARTS.lettering
    ? { ...flavor, subplace_label: colours.district, ocean_label: colours.water }
    : flavor;
  const base = layers('src', { ...palette, ...FONTS }, { lang: 'da' })
    .filter(l => !DROP.has(l.id))
    .map(l => restyle(l, colours));
  const { before, after } = extraLayers(colours);
  const out = [base.find(l => l.id === 'background')];
  for (const [src, lite] of [
    ['verden', true],
    ['region', true],
    ['detalje', false],
  ]) {
    const addExtra = list => {
      for (const { only, ...x } of list || [])
        if (!only || only === src) out.push({ ...x, id: `${src}-${x.id}`, source: src });
    };
    for (const l of base) {
      if (l.id === 'background' || (lite && !LITE.has(l.id))) continue;
      addExtra(before[l.id]);
      out.push({ ...l, id: `${src}-${l.id}`, source: src });
      addExtra(after[l.id]);
    }
  }
  return out;
};

const style = { dag: build(DAY, DRAWN.day), nat: build(NIGHT, DRAWN.night) };
for (const file of OUT) writeFileSync(file, `export const lag = ${JSON.stringify(style)};\n`);
console.log(
  style.dag.length,
  'layers per theme,',
  Math.round(JSON.stringify(style).length / 1024),
  'KB',
);
