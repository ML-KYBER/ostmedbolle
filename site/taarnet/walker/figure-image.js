import { loadImage, svgAddress } from '../../assets/js/core/pictures.js';

const SIZE = /<svg([^>]*?)\swidth="[^"]*"\sheight="[^"]*"/;

export const imageOf = (svg, width, height) =>
  loadImage(svgAddress(svg.replace(SIZE, `<svg$1 width="${width}" height="${height}"`)));
