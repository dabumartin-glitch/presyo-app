import { normalizeBarcode } from './core.js';
import { numberKeys } from './keyboard.js';
import { h } from './dom.js';

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];

// Uses the barcode reader built into Chrome on Android. Phones without one can type the number.
async function makeReader() {
  if (!('BarcodeDetector' in window)) return null;
  const supported = await BarcodeDetector.getSupportedFormats();
  const formats = FORMATS.filter(f => supported.includes(f));
  return formats.length ? new BarcodeDetector({ formats }) : null;
}

// Opens the camera and resolves to a barcode, or null if the person goes back.
export function scanBarcode() {
  return new Promise(resolve => {
    let stream = null;
    let result = null;
    let last = null;
    const video = h('video', { muted: true, playsInline: true, autoplay: true });
    const view = h('div', { className: 'view' }, video);
    const hint = h('p', { role: 'status' }, 'Itapat ang barcode sa dilaw na kahon.');
    const input = h('input', { type: 'text', inputMode: 'none', autocomplete: 'off', maxLength: 40, 'aria-label': 'Numero ng barcode' });
    const form = h('form', {
      hidden: true,
      onsubmit: e => {
        e.preventDefault();
        const code = normalizeBarcode(input.value);
        if (code) finish(code);
        else hint.textContent = 'I-type ang numero sa ilalim ng barcode.';
      },
    }, input, numberKeys(input), h('button', { className: 'main' }, 'OK'));
    const typeButton = h('button', { type: 'button', onclick: () => showTyping('I-type ang numero sa ilalim ng barcode.') }, 'I-type ang numero');
    const box = h('dialog', { className: 'scanner' }, hint, view, typeButton, form,
      h('button', { type: 'button', className: 'back', onclick: () => box.close() }, '◀ Bumalik'));

    const finish = code => { result = code; navigator.vibrate?.(80); box.close(); };
    const stopCamera = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; };
    const showTyping = message => {
      stopCamera();
      hint.textContent = message;
      view.hidden = typeButton.hidden = true;
      form.hidden = false;
      input.focus();
    };
    const onHide = () => { if (document.visibilityState === 'hidden') box.close(); };

    async function start() {
      const reader = await makeReader().catch(() => null);
      if (!reader) return showTyping('Hindi kaya ng phone na ito ang mag-scan. I-type ang numero sa ilalim ng barcode.');
      let opened;
      try {
        opened = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      } catch (error) {
        if (!box.open) return;
        return showTyping(error.name === 'NotAllowedError'
          ? 'Hindi pinayagan ang camera. Payagan ito sa settings ng phone, o i-type ang numero.'
          : 'Hindi mabuksan ang camera. I-type ang numero sa ilalim ng barcode.');
      }
      stream = opened;
      // The person may have gone back, or chosen to type, while the phone was asking for permission.
      if (!box.open || view.hidden) return stopCamera();
      video.srcObject = stream;
      await video.play().catch(() => {});
      while (stream && box.open) {
        const found = await reader.detect(video).catch(() => []);
        if (!stream || !box.open) return;
        const code = normalizeBarcode(found[0]?.rawValue);
        // Two matching reads in a row, so a blurry misread never shows the wrong product.
        if (code && code === last) return finish(code);
        if (code) last = code;
        await new Promise(r => setTimeout(r, 120));
      }
    }

    box.onclose = () => {
      stopCamera();
      document.removeEventListener('visibilitychange', onHide);
      box.remove();
      resolve(result);
    };
    document.addEventListener('visibilitychange', onHide);
    document.body.append(box);
    box.showModal();
    start();
  });
}
