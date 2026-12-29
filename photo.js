const LONGEST = 1000;

// An <img> also turns sideways photos upright on older iPhones, where createImageBitmap cannot.
export async function openImage(file) {
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(image.src);
  }
}

// Saves one part of an image as a JPEG, no longer than `longest` on either side.
export function drawPhoto(image, part, longest = LONGEST) {
  const scale = Math.min(1, longest / Math.max(part.width, part.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(part.width * scale));
  canvas.height = Math.max(1, Math.round(part.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, part.x, part.y, part.width, part.height, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Photo failed')), 'image/jpeg', 0.8));
}

export async function shrinkPhoto(file, longest = LONGEST) {
  const image = await openImage(file);
  return drawPhoto(image, { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight }, longest);
}
