import { h } from './dom.js';
import { fit, move, visible, zoom } from './crop-math.js';
import { drawPhoto, openImage } from './photo.js';

const STEP = 1.35;

// Resolves to the chosen part of the photo, or null if the person goes back.
export async function cropPhoto(photo) {
  const image = await openImage(photo);
  const size = { width: image.naturalWidth, height: image.naturalHeight };
  return new Promise((resolve, reject) => {
    const canvas = h('canvas', { 'aria-label': 'Litrato' });
    const fingers = new Map();
    let side = 0;
    let view = null;
    let chosen = null;

    const draw = () => {
      if (!side) return;
      const ctx = canvas.getContext('2d');
      const sharp = canvas.width / side;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const scale = view.scale * sharp;
      ctx.drawImage(image, canvas.width / 2 - view.x * scale, canvas.height / 2 - view.y * scale, size.width * scale, size.height * scale);
      smaller.disabled = view.scale <= fit(size, side).scale * 1.001;
    };
    const resize = () => {
      const next = canvas.clientWidth;
      if (!next || next === side) return;
      view = view ? move({ ...view, scale: view.scale * next / side }, 0, 0, size, next) : fit(size, next);
      side = next;
      canvas.width = canvas.height = Math.round(side * Math.min(devicePixelRatio, 2));
      draw();
    };
    const step = factor => { view = zoom(view, factor, side / 2, side / 2, size, side); draw(); };

    canvas.onpointerdown = e => {
      canvas.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    };
    canvas.onpointermove = e => {
      const before = fingers.get(e.pointerId);
      if (!before) return;
      const now = { x: e.offsetX, y: e.offsetY };
      const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const spread = p => Math.max(20, Math.hypot(p.x - other.x, p.y - other.y));
        view = move(view, (now.x - before.x) / 2, (now.y - before.y) / 2, size, side);
        view = zoom(view, spread(now) / spread(before), (now.x + other.x) / 2, (now.y + other.y) / 2, size, side);
      } else view = move(view, now.x - before.x, now.y - before.y, size, side);
      fingers.set(e.pointerId, now);
      draw();
    };
    canvas.onpointerup = canvas.onpointercancel = e => { fingers.delete(e.pointerId); };

    const smaller = h('button', { type: 'button', onclick: () => step(1 / STEP) }, '− Paliitin');
    const use = h('button', {
      type: 'button', className: 'main',
      onclick: async () => {
        use.disabled = true;
        const { x, y, width, height } = visible(view, size, side);
        try {
          chosen = await drawPhoto(image, { x, y, width, height });
          box.close();
        } catch (error) { box.remove(); reject(error); }
      },
    }, 'Gamitin');
    const box = h('dialog', { className: 'cropper' },
      h('p', {}, 'Palakihin at igalaw ang litrato.'),
      h('div', { className: 'crop-view' }, canvas),
      h('div', { className: 'pair' }, smaller, h('button', { type: 'button', onclick: () => step(STEP) }, '+ Palakihin')),
      h('div', { className: 'pair' }, h('button', { type: 'button', onclick: () => box.close() }, '◀ Bumalik'), use));
    const watch = new ResizeObserver(resize);
    box.onclose = () => { watch.disconnect(); box.remove(); resolve(chosen); };
    document.body.append(box);
    box.showModal();
    watch.observe(canvas);
    resize();
  });
}
