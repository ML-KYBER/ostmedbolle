import { layers } from '@protomaps/basemaps';
import { writeFileSync } from 'node:fs';

const OUT = new URL('../../site/kort/stil.js', import.meta.url);

const DAG = {
  background: '#F9F3E8',
  earth: '#F9F3E8',
  park_a: '#E6EDCD',
  park_b: '#D6E4B7',
  wood_a: '#E3EBCA',
  wood_b: '#D2E1B2',
  scrub_a: '#E9EDD2',
  scrub_b: '#DCE6C2',
  hospital: '#F7E7E0',
  industrial: '#F1E9DD',
  school: '#F6ECDB',
  pedestrian: '#F5ECDD',
  glacier: '#FCF9F3',
  sand: '#F6EACB',
  beach: '#F8E8C0',
  aerodrome: '#F0E9DE',
  runway: '#E7DCCB',
  zoo: '#E5ECCF',
  military: '#EEE7DB',
  water: '#BEDDEB',
  pier: '#F3EADB',
  buildings: '#EFE3CF',
  tunnel_other_casing: '#F1E7D6',
  tunnel_minor_casing: '#ECDFCA',
  tunnel_link_casing: '#ECDFCA',
  tunnel_major_casing: '#ECD6AE',
  tunnel_highway_casing: '#ECC995',
  tunnel_other: '#F7F0E4',
  tunnel_minor: '#FBF6EE',
  tunnel_link: '#FCEFD3',
  tunnel_major: '#FCEFD3',
  tunnel_highway: '#FCE4BE',
  minor_service_casing: '#ECDFCA',
  minor_casing: '#E7D8C0',
  link_casing: '#EBC98A',
  major_casing_late: '#EBC98A',
  highway_casing_late: '#E3A24A',
  other: '#E6D6BC',
  minor_service: '#FFFFFF',
  minor_a: '#FFFDF8',
  minor_b: '#FFFFFF',
  link: '#FFE6B0',
  major_casing_early: '#EBC98A',
  major: '#FFE6B0',
  highway_casing_early: '#E3A24A',
  highway: '#FFC870',
  railway: '#C9B79C',
  boundaries: '#C4A588',
  bridges_other_casing: '#E7D8C0',
  bridges_minor_casing: '#E7D8C0',
  bridges_link_casing: '#EBC98A',
  bridges_major_casing: '#EBC98A',
  bridges_highway_casing: '#E3A24A',
  bridges_other: '#E6D6BC',
  bridges_minor: '#FFFFFF',
  bridges_link: '#FFE6B0',
  bridges_major: '#FFE6B0',
  bridges_highway: '#FFC870',
  roads_label_minor: '#8A7563',
  roads_label_minor_halo: '#FFFDF8',
  roads_label_major: '#6B5A4C',
  roads_label_major_halo: '#FFFDF8',
  ocean_label: '#5A90AB',
  subplace_label: '#9A7A5C',
  subplace_label_halo: '#F9F3E8',
  city_label: '#2B1D14',
  city_label_halo: '#F9F3E8',
  state_label: '#A8957F',
  state_label_halo: '#F9F3E8',
  country_label: '#8A7563',
  address_label: '#A8957F',
  address_label_halo: '#F9F3E8',
  landcover: {
    barren: '#F3EDDF',
    farmland: '#F4EEDB',
    forest: '#E3EBCA',
    glacier: '#FCF9F3',
    grassland: '#EEF0D6',
    scrub: '#E9EDD2',
    urban_area: '#F2E8D6',
  },
};

const NAT = {
  background: '#1B2440',
  earth: '#1B2440',
  park_a: '#1F2D45',
  park_b: '#223450',
  wood_a: '#1F2D45',
  wood_b: '#213350',
  scrub_a: '#1E2B45',
  scrub_b: '#21304B',
  hospital: '#232A48',
  industrial: '#1E2643',
  school: '#212946',
  pedestrian: '#212A48',
  glacier: '#2A3456',
  sand: '#252B45',
  beach: '#272D47',
  aerodrome: '#1F2744',
  runway: '#2B345A',
  zoo: '#1F2D45',
  military: '#1F2744',
  water: '#0F1528',
  pier: '#222B4A',
  buildings: '#232D50',
  tunnel_other_casing: '#1B2440',
  tunnel_minor_casing: '#1B2440',
  tunnel_link_casing: '#1B2440',
  tunnel_major_casing: '#1B2440',
  tunnel_highway_casing: '#1B2440',
  tunnel_other: '#262F52',
  tunnel_minor: '#262F52',
  tunnel_link: '#2C365C',
  tunnel_major: '#2C365C',
  tunnel_highway: '#363F70',
  minor_service_casing: '#1B2440',
  minor_casing: '#1B2440',
  link_casing: '#1B2440',
  major_casing_late: '#1B2440',
  highway_casing_late: '#1B2440',
  other: '#2A3356',
  minor_service: '#2C365C',
  minor_a: '#2C365C',
  minor_b: '#323C66',
  link: '#3D4778',
  major_casing_early: '#1B2440',
  major: '#3D4778',
  highway_casing_early: '#1B2440',
  highway: '#5A5EA8',
  railway: '#3A4470',
  boundaries: '#4A5384',
  bridges_other_casing: '#1B2440',
  bridges_minor_casing: '#1B2440',
  bridges_link_casing: '#1B2440',
  bridges_major_casing: '#1B2440',
  bridges_highway_casing: '#1B2440',
  bridges_other: '#2A3356',
  bridges_minor: '#323C66',
  bridges_link: '#3D4778',
  bridges_major: '#3D4778',
  bridges_highway: '#5A5EA8',
  roads_label_minor: '#8C93BA',
  roads_label_minor_halo: '#1B2440',
  roads_label_major: '#A3ABCF',
  roads_label_major_halo: '#1B2440',
  ocean_label: '#6E7BB0',
  subplace_label: '#B8AEFF',
  subplace_label_halo: '#141B2F',
  city_label: '#EDEFFA',
  city_label_halo: '#141B2F',
  state_label: '#7E86AE',
  state_label_halo: '#141B2F',
  country_label: '#A3ABCF',
  address_label: '#7E86AE',
  address_label_halo: '#141B2F',
  landcover: {
    barren: '#1E2643',
    farmland: '#1D2542',
    forest: '#1F2D45',
    glacier: '#2A3456',
    grassland: '#1E2A44',
    scrub: '#1E2B45',
    urban_area: '#1F2744',
  },
};

const HAAND = {
  dag: {
    kyst: '#86B2C8',
    bolge: ['#A8CDDE', '#B2D3E2'],
    kant: ['interpolate', ['linear'], ['zoom'], 10, '#E6CB9A', 13, '#CDA674', 16, '#A87D4E'],
    kantMotorvej: ['interpolate', ['linear'], ['zoom'], 8, '#E0AA66', 14, '#A06B36'],
    hus: '#C2A47E',
    spor: '#A08A6C',
    omrade: '#8E5E3A',
    vand: '#3E7795',
    park: '#5F7D3B',
    parkGlod: '#F9F3E8',
    papir: 'mpapir-dag',
    skrav: 'mskrav-dag',
  },
  nat: {
    kyst: '#4A5689',
    bolge: ['#202949', '#1A2242'],
    kant: ['interpolate', ['linear'], ['zoom'], 10, '#262E57', 14, '#434C80', 16, '#525B92'],
    kantMotorvej: ['interpolate', ['linear'], ['zoom'], 8, '#333A74', 14, '#5F63B2'],
    hus: '#3A4672',
    spor: '#56618F',
    omrade: '#B8AEFF',
    vand: '#8D9AD6',
    park: '#9DBA88',
    parkGlod: '#1B2440',
    papir: 'mpapir-nat',
    skrav: 'mskrav-nat',
  },
};

const UDEN = new Set((process.env.UDEN || '').split(',').filter(Boolean));
const DEL = {
  skrift: !UDEN.has('skrift'),
  vand: !UDEN.has('vand'),
  veje: !UDEN.has('veje'),
  papir: !UDEN.has('papir'),
};
const HAND = 'Caveat Brush Regular';
const SKRIFT = new Set([
  'places_subplace',
  'places_locality',
  'places_region',
  'places_country',
  'water_label_ocean',
  'water_label_lakes',
  'water_waterway_label',
  'earth_label_islands',
]);
const KANT = new Set([
  'roads_major_casing_late',
  'roads_major_casing_early',
  'roads_link_casing',
  'roads_bridges_major_casing',
  'roads_bridges_link_casing',
]);
const KANT_MV = new Set([
  'roads_highway_casing_late',
  'roads_highway_casing_early',
  'roads_bridges_highway_casing',
]);
const GRON = [
  'national_park',
  'park',
  'cemetery',
  'protected_area',
  'nature_reserve',
  'forest',
  'golf_course',
  'wood',
  'garden',
];
const PARKER = [
  'park',
  'garden',
  'cemetery',
  'nature_reserve',
  'forest',
  'zoo',
  'golf_course',
  'national_park',
];
const VAND = [
  'all',
  ['==', ['geometry-type'], 'Polygon'],
  ['!', ['in', ['get', 'kind'], ['literal', ['swimming_pool', 'fountain']]]],
  ['any', ['==', ['get', 'kind'], 'ocean'], ['>=', ['zoom'], 10]],
];
const zoom = (...stop) => ['interpolate', ['linear'], ['zoom'], ...stop];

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
const NAME = ['coalesce', ['get', 'name:da'], ['get', 'name:en'], ['get', 'name']];

const ekstra = h => {
  const foer = {},
    efter = {};
  if (DEL.papir) {
    foer.water = [
      {
        id: 'papir',
        type: 'fill',
        'source-layer': 'earth',
        filter: ['==', '$type', 'Polygon'],
        paint: { 'fill-pattern': h.papir },
      },
      {
        id: 'skravering',
        type: 'fill',
        'source-layer': 'landuse',
        minzoom: 10,
        filter: ['in', 'kind', ...GRON],
        paint: { 'fill-pattern': h.skrav, 'fill-opacity': zoom(10, 0, 12, 1) },
      },
    ];
    efter.buildings = [
      {
        id: 'huskant',
        type: 'line',
        'source-layer': 'buildings',
        minzoom: 14.5,
        filter: ['in', 'kind', 'building', 'building_part'],
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': h.hus,
          'line-width': zoom(15, 0.5, 18, 1),
          'line-opacity': zoom(14.5, 0, 15.5, 0.85),
        },
      },
    ];
  }
  if (DEL.vand) {
    efter.water = [
      {
        id: 'bolge2',
        type: 'line',
        'source-layer': 'water',
        filter: VAND,
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': h.bolge[1],
          'line-width': 0.75,
          'line-offset': zoom(3, 3, 10, 5, 15, 7, 18, 9),
          'line-opacity': zoom(3, 0.5, 9, 0.8, 11, 0, 14.5, 0, 15.5, 0.85),
        },
      },
      {
        id: 'bolge1',
        type: 'line',
        'source-layer': 'water',
        filter: VAND,
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': h.bolge[0],
          'line-width': 0.85,
          'line-offset': zoom(3, 1.8, 10, 2.8, 14, 3.4, 18, 4.5),
          'line-opacity': zoom(3, 0.6, 12, 1),
        },
      },
      {
        id: 'kyst',
        type: 'line',
        'source-layer': 'water',
        filter: ['==', ['geometry-type'], 'Polygon'],
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': h.kyst,
          'line-width': zoom(3, 0.4, 8, 0.6, 12, 0.8, 14, 1, 18, 1.5),
        },
      },
    ];
  }
  if (DEL.veje) {
    efter.roads_rail = [
      {
        id: 'spor',
        type: 'line',
        'source-layer': 'roads',
        filter: ['all', ['==', 'kind', 'rail'], ['!has', 'is_tunnel']],
        paint: {
          'line-color': h.spor,
          'line-opacity': 0.85,
          'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 8, 0.3, 12, 0.8, 18, 2],
        },
      },
      {
        id: 'sveller',
        type: 'line',
        'source-layer': 'roads',
        minzoom: 12.5,
        filter: ['all', ['==', 'kind', 'rail'], ['!has', 'is_tunnel']],
        paint: {
          'line-color': h.spor,
          'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 12.5, 3, 18, 8],
          'line-dasharray': [0.2, 2],
          'line-opacity': zoom(12.5, 0, 13.5, 0.7),
        },
      },
    ];
  }
  if (DEL.skrift) {
    efter.water_label_lakes = [
      {
        id: 'parknavne',
        kun: 'detalje',
        type: 'symbol',
        'source-layer': 'pois',
        minzoom: 13,
        filter: [
          'all',
          ['in', ['get', 'kind'], ['literal', PARKER]],
          ['>=', ['zoom'], ['coalesce', ['get', 'min_zoom'], 15]],
        ],
        layout: {
          'symbol-sort-key': ['coalesce', ['get', 'min_zoom'], 15],
          'text-field': NAME,
          'text-font': [HAND],
          'text-size': zoom(13, 12, 16, 15),
          'text-max-width': 7,
          'text-padding': 6,
        },
        paint: {
          'text-color': h.park,
          'text-halo-color': h.parkGlod,
          'text-halo-width': 1.4,
          'text-halo-blur': 0.4,
        },
      },
    ];
  }
  return { foer, efter };
};

const fix = (l, h) => {
  const lay = l.layout ? { ...l.layout } : undefined;
  const paint = l.paint ? { ...l.paint } : undefined;
  if (DEL.veje && KANT.has(l.id)) paint['line-color'] = h.kant;
  if (DEL.veje && KANT_MV.has(l.id)) paint['line-color'] = h.kantMotorvej;
  if (DEL.veje && l.id === 'roads_rail')
    l = { ...l, filter: ['all', l.filter, ['has', 'is_tunnel']] };
  if (lay) {
    if ('text-field' in lay) lay['text-field'] = NAME;
    for (const k of Object.keys(lay)) if (k.startsWith('icon-')) delete lay[k];
    if (l.id === 'places_subplace') {
      lay['text-transform'] = 'none';
      lay['text-letter-spacing'] = 0;
      lay['text-font'] = [FONTS.bold];
      lay['text-size'] = ['interpolate', ['linear'], ['zoom'], 11, 12, 14, 15, 16, 17];
    }
    if (l.id === 'places_locality' && !DEL.skrift) lay['text-font'] = [FONTS.bold];
    if (
      [
        'places_country',
        'places_region',
        'water_label_ocean',
        'water_label_lakes',
        'earth_label_islands',
        'water_waterway_label',
      ].includes(l.id)
    ) {
      lay['text-transform'] = 'none';
      lay['text-letter-spacing'] = 0;
    }
  }
  if (DEL.skrift && SKRIFT.has(l.id)) {
    lay['text-font'] = [HAND];
    lay['text-letter-spacing'] = 0;
    paint['text-halo-width'] = 1.4;
    paint['text-halo-blur'] = 0.4;
  }
  return { ...l, ...(lay ? { layout: lay } : {}), ...(paint ? { paint } : {}) };
};

const build = (flavor, h) => {
  const farver = DEL.skrift ? { ...flavor, subplace_label: h.omrade, ocean_label: h.vand } : flavor;
  const base = layers('src', { ...farver, ...FONTS }, { lang: 'da' })
    .filter(l => !DROP.has(l.id))
    .map(l => fix(l, h));
  const { foer, efter } = ekstra(h);
  const out = [base.find(l => l.id === 'background')];
  for (const [src, lite] of [
    ['verden', true],
    ['region', true],
    ['detalje', false],
  ]) {
    const laeg = liste => {
      for (const { kun, ...x } of liste || [])
        if (!kun || kun === src) out.push({ ...x, id: `${src}-${x.id}`, source: src });
    };
    for (const l of base) {
      if (l.id === 'background' || (lite && !LITE.has(l.id))) continue;
      laeg(foer[l.id]);
      out.push({ ...l, id: `${src}-${l.id}`, source: src });
      laeg(efter[l.id]);
    }
  }
  return out;
};

const stil = { dag: build(DAG, HAAND.dag), nat: build(NAT, HAAND.nat) };
writeFileSync(OUT, `export const lag = ${JSON.stringify(stil)};\n`);
console.log(
  stil.dag.length,
  'layers per theme,',
  Math.round(JSON.stringify(stil).length / 1024),
  'KB',
);
