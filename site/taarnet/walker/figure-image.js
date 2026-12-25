const SIZE = /<svg([^>]*?)\swidth="[^"]*"\sheight="[^"]*"/;

export const imageOf = (svg, width, height) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    const sized = svg.replace(SIZE, `<svg$1 width="${width}" height="${height}"`);
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sized)}`;
  });
