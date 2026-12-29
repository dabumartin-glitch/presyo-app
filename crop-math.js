// The view is a square of `side` screen pixels. It holds the photo point at its centre (x, y) and the scale.
export const MAX_ZOOM = 8;

const fitScale = (image, side) => side / Math.max(image.width, image.height);

function hold(centre, length, shown) {
  return shown >= length ? length / 2 : Math.min(length - shown / 2, Math.max(shown / 2, centre));
}

function keepInside({ scale, x, y }, image, side) {
  const shown = side / scale;
  return { scale, x: hold(x, image.width, shown), y: hold(y, image.height, shown) };
}

export const fit = (image, side) => ({ scale: fitScale(image, side), x: image.width / 2, y: image.height / 2 });

export const move = (view, dx, dy, image, side) =>
  keepInside({ ...view, x: view.x - dx / view.scale, y: view.y - dy / view.scale }, image, side);

// Zooms around a point on the screen, so whatever is under the finger stays there.
export function zoom(view, factor, px, py, image, side) {
  const least = fitScale(image, side);
  const scale = Math.min(least * MAX_ZOOM, Math.max(least, view.scale * factor));
  const shift = 1 / view.scale - 1 / scale;
  return keepInside({ scale, x: view.x + (px - side / 2) * shift, y: view.y + (py - side / 2) * shift }, image, side);
}

// The part of the photo inside the square, without any empty space around it.
export function visible(view, image, side) {
  const shown = side / view.scale;
  const x = Math.max(0, view.x - shown / 2);
  const y = Math.max(0, view.y - shown / 2);
  return { x, y, width: Math.min(image.width, view.x + shown / 2) - x, height: Math.min(image.height, view.y + shown / 2) - y };
}
