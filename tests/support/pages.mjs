/** Every page of the site, and what stands on it once it has started. */
export const PAGES = {
  '/': '.gade.spil .by-chip',
  '/kort/': '.klar #kort canvas',
  '/galaksen/#juno': 'h2:text-is("Juno"):visible',
  '/taarnet/#juno': 'h2:text-is("Juno"):visible',
  '/bag/': '#spil:not([data-lage=""])',
  '/havet/': '#kajen:not([hidden])',
  '/horoskop/': 'h1',
  '/bydel/': 'table tbody tr',
  '/boersen/': 'table tbody tr',
  '/indeks/': '.sticker',
  '/regnskab/': 'h1',
  '/404.html': 'h1',
};

/** What the map and the 3D pages show instead when the browser cannot draw in 3D. */
export const LISTS = {
  '/kort/': '#sted.ind .liste .rad',
  '/galaksen/': '#uden-webgl:not([hidden]) .fald-kort',
  '/taarnet/': '#uden-webgl:not([hidden]) .fald-kort',
};
