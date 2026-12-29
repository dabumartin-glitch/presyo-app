const LONGEST = 1000;

export async function shrinkPhoto(file) {
  // An <img> also turns sideways photos upright on older iPhones, where createImageBitmap cannot.
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    return await draw(image, image.naturalWidth, image.naturalHeight);
  } finally {
    URL.revokeObjectURL(image.src);
  }
}

function draw(image, width, height) {
  const scale = Math.min(1, LONGEST / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Photo failed')), 'image/jpeg', 0.8));
}
