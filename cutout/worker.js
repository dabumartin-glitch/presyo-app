// Runs away from the screen's own thread, so typing stays smooth while the model works.
import * as ort from './ort.wasm.min.mjs';
import { readMask } from './mask.js';

const SIZE = 320;
const MEAN = [0.485, 0.456, 0.406];
const SPREAD = [0.229, 0.224, 0.225];
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href;

let session;
const model = () => session ??= ort.InferenceSession.create(new URL('u2netp.onnx', import.meta.url).href, { executionProviders: ['wasm'] });

async function cutOut(photo) {
  const run = await model();
  const image = await createImageBitmap(photo);
  const small = new OffscreenCanvas(SIZE, SIZE);
  const ctx = small.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, SIZE, SIZE);
  const pixels = ctx.getImageData(0, 0, SIZE, SIZE);
  let brightest = 1;
  for (let i = 0; i < pixels.data.length; i++) if (i % 4 < 3) brightest = Math.max(brightest, pixels.data[i]);
  const count = SIZE * SIZE;
  const input = new Float32Array(3 * count);
  for (let i = 0; i < count; i++)
    for (let c = 0; c < 3; c++) input[c * count + i] = (pixels.data[i * 4 + c] / brightest - MEAN[c]) / SPREAD[c];
  const output = await run.run({ [run.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) });
  const { alpha, box, sure } = readMask(output[run.outputNames[0]].data, SIZE);
  if (!box) return { photo: null, sure: false };

  for (let i = 0; i < count; i++) pixels.data[i * 4 + 3] = alpha[i];
  ctx.putImageData(pixels, 0, 0);
  const full = new OffscreenCanvas(image.width, image.height);
  const cut = full.getContext('2d');
  cut.imageSmoothingQuality = 'high';
  cut.drawImage(small, 0, 0, image.width, image.height);
  cut.globalCompositeOperation = 'source-in';
  cut.drawImage(image, 0, 0);

  // A white square with the whole product in the middle, so nothing is cropped on the home screen.
  const sx = box.x / SIZE * image.width;
  const sy = box.y / SIZE * image.height;
  const width = box.width / SIZE * image.width;
  const height = box.height / SIZE * image.height;
  const side = Math.round(Math.max(width, height) * 1.08);
  const square = new OffscreenCanvas(side, side);
  const out = square.getContext('2d');
  out.fillStyle = '#fff';
  out.fillRect(0, 0, side, side);
  out.drawImage(full, (side - width) / 2 - sx, (side - height) / 2 - sy);
  image.close();
  return { photo: await square.convertToBlob({ type: 'image/jpeg', quality: 0.85 }), sure };
}

onmessage = async ({ data: { id, photo } }) => {
  try {
    postMessage({ id, ...await cutOut(photo) });
  } catch (error) {
    session = undefined;
    postMessage({ id, error: String(error) });
  }
};
