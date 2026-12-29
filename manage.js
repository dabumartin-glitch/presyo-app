import { CATEGORIES, formatPrice, normalizeBarcode, parsePrice, searchItems, validateItem } from './core.js';
import { allItems, deleteItem, getSetting, replaceAll, saveItem, setSetting } from './db.js';
import { makeBackup, readBackup } from './backup.js';
import { shrinkPhoto } from './photo.js';
import { ask, h, say } from './dom.js';
import { scanBarcode } from './scan.js';
import { cropPhoto } from './crop.js';
import { cutOut } from './cutout.js';
import { lookupProduct } from './lookup.js';
import { backButton, forgetPhotos, photo, searchBox } from './browse.js';
import { goBack, render, setUnsaved } from './app.js';

let unlocked = false;
export const lock = () => { unlocked = false; };

async function showPin(root) {
  const saved = await getSetting('pin');
  let first = null;
  let typed = '';
  const title = h('h1', {}, saved ? 'Ilagay ang PIN' : 'Gumawa ng PIN');
  const note = h('p', { className: 'note', role: 'status' }, saved ? '' : 'Pumili ng 4 na numero. Tandaan ito.');
  const dots = h('p', { className: 'dots', 'aria-hidden': 'true' });
  const draw = () => { dots.textContent = '●'.repeat(typed.length) + '○'.repeat(4 - typed.length); };

  async function press(digit) {
    if (typed.length === 4) return;
    typed += digit;
    draw();
    if (typed.length < 4) return;
    const pin = typed;
    if (saved ? pin === saved : pin === first) {
      try {
        if (!saved) await setSetting('pin', pin);
      } catch {
        typed = ''; draw();
        note.textContent = 'Hindi na-save ang PIN. Baka puno na ang phone.';
        return;
      }
      unlocked = true;
      render();
      return;
    }
    typed = '';
    if (saved) note.textContent = 'Mali ang PIN. Subukan ulit.';
    else if (first === null) {
      first = pin;
      title.textContent = 'Ulitin ang PIN';
      note.textContent = 'Ilagay ulit ang parehong 4 na numero.';
    } else {
      first = null;
      title.textContent = 'Gumawa ng PIN';
      note.textContent = 'Hindi magkapareho. Magsimula ulit.';
    }
    draw();
  }

  const key = d => h('button', { type: 'button', onclick: () => press(d) }, d);
  draw();
  root.append(title, note, dots,
    h('div', { className: 'pad' }, [...'123456789'].map(key), h('span'), key('0'),
      h('button', { type: 'button', 'aria-label': 'Burahin ang huling numero', onclick: () => { if (typed.length < 4) { typed = typed.slice(0, -1); draw(); } } }, '⌫')),
    saved ? h('button', { type: 'button', onclick: () => showForgot(root) }, 'Nakalimutan ang PIN?') : '',
    h('div', { className: 'foot' }, backButton('/')));
}

function showForgot(root) {
  const input = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'characters' });
  const note = h('p', { className: 'note', role: 'status' });
  root.replaceChildren(h('h1', {}, 'Bagong PIN'),
    h('form', {
      onsubmit: async e => {
        e.preventDefault();
        if (input.value.trim().toUpperCase() !== 'BAGO') { note.textContent = 'I-type ang salitang BAGO.'; return; }
        await setSetting('pin', null);
        render();
      },
    }, h('label', {}, 'I-type ang BAGO para gumawa ng bagong PIN. Hindi mawawala ang mga paninda.', input), note,
    h('button', { className: 'main' }, 'Ituloy')),
    h('div', { className: 'foot' }, backButton('/')));
}

async function backup() {
  try {
    const now = new Date();
    const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    const file = new File([await makeBackup(await allItems())], `presyo-${day}.json`, { type: 'application/json' });
    // Phones only allow saving right after a tap, so ask for a fresh one now that the file is ready.
    if (!await ask('Handa na ang backup.', 'I-save ang file', 'main')) return;
    // iPhones save files through the share sheet; elsewhere this is a normal download.
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (error) { if (error.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(file);
    h('a', { href: url, download: file.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    await say(`Hanapin ang ${file.name} sa Downloads. Kung wala, subukan ulit. Magtago ng kopya sa ibang phone o sa email.`);
  } catch (error) {
    console.error(error);
    await say('Hindi nagawa ang backup. Subukan ulit.');
  }
}

async function restore(file) {
  let items;
  try {
    items = await readBackup(await file.text());
  } catch {
    await say('Hindi ito tamang backup. Walang nabago sa mga paninda.');
    return;
  }
  const current = (await allItems()).length;
  if (!await ask(`Papalitan ng ${items.length} paninda mula sa backup ang ${current} paninda ngayon. Ituloy?`, 'Palitan')) return;
  try {
    await replaceAll(items);
  } catch {
    await say('Hindi naibalik ang backup. Walang nabago sa mga paninda.');
    return;
  }
  forgetPhotos();
  await render();
  await say('Naibalik na ang mga paninda.');
}

export async function showManage(root) {
  if (!unlocked) return showPin(root);
  const items = await allItems();
  const list = h('div', { className: 'rows' });
  const draw = query => list.replaceChildren(...searchItems(items, query, null).map(item =>
    h('a', { className: 'row', href: '#/edit/' + item.id }, photo(item, 'mini'),
      h('span', {}, item.name, h('b', {}, formatPrice(item.prices[0].centavos))))));
  const picker = h('input', {
    type: 'file', hidden: true,
    onchange: () => { const [file] = picker.files; picker.value = ''; if (file) restore(file); },
  });
  root.append(h('h1', {}, 'Ayusin ang paninda'),
    h('a', { className: 'button main', href: '#/edit/new' }, '+ Magdagdag'),
    items.length ? h('button', { type: 'button', onclick: backup }, 'Mag-backup') : '',
    h('button', { type: 'button', onclick: () => picker.click() }, 'Ibalik ang backup'), picker,
    items.length ? searchBox('', draw) : '', list,
    h('div', { className: 'foot' }, backButton('/')));
  draw('');
}

export async function showEdit(root, id, scanned) {
  if (!unlocked) return showPin(root);
  const old = id === 'new' ? null : (await allItems()).find(i => i.id === id);
  if (id !== 'new' && !old) {
    root.append(h('p', { className: 'empty' }, 'Wala na ang panindang ito'), backButton('/manage'));
    return;
  }

  let original = old?.photo ?? null;
  let full = original; // before cropping, so a crop can be redone
  let cut = null;
  let picture = original;
  let cutting = null;
  let previewUrl = null;
  const preview = h('div', { className: 'preview' });
  const drawPreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = picture && URL.createObjectURL(picture);
    preview.replaceChildren(picture ? h('img', { className: 'big', alt: 'Litrato ng paninda', src: previewUrl }) : 'Wala pang litrato');
  };
  drawPreview();

  const cutNote = h('p', { className: 'found', role: 'status' });
  const cutButton = h('button', { type: 'button', onclick: () => {
    cutNote.textContent = '';
    if (!cut) return removeBackground(false);
    picture = picture === cut ? original : cut;
    drawPreview();
    drawCutButton();
  } });
  const cropButton = h('button', { type: 'button', onclick: () => crop(full).catch(() => { cutNote.textContent = 'Hindi mabuksan ang litrato.'; }) }, 'I-crop at i-zoom');
  const drawCutButton = () => {
    cropButton.hidden = !original;
    cutButton.hidden = !original;
    cutButton.disabled = cutting === original;
    cutButton.textContent = cutButton.disabled ? 'Inaalis ang background…' : cut && picture === cut ? 'Ibalik ang dati' : 'Alisin ang background';
  };
  drawCutButton();

  async function removeBackground(automatic) {
    const source = original;
    cutting = source;
    drawCutButton();
    let message = '';
    let result = null;
    try {
      result = await cutOut(source);
    } catch {
      message = 'Hindi naalis ang background. Kailangan ng internet sa unang beses.';
    }
    if (original !== source || !form.isConnected) return;
    cutting = null;
    cut = result?.photo ?? null;
    if (cut && (result.sure || !automatic)) picture = cut;
    else if (result) message = 'Hindi sigurado sa background, kaya hindi ito inalis.';
    cutNote.textContent = message;
    drawPreview();
    drawCutButton();
  }

  async function crop(whole) {
    const photo = await cropPhoto(whole);
    if (!photo || !form.isConnected) return;
    usePhoto(photo, whole);
  }

  function usePhoto(photo, whole = photo) {
    original = picture = photo;
    full = whole;
    cut = cutting = null;
    cutNote.textContent = '';
    drawPreview();
    drawCutButton();
    // A saved photo may already have had its background removed, so cropping it changes nothing else.
    if (photo && whole !== old?.photo) removeBackground(true);
  }

  const note = h('p', { className: 'note', role: 'alert' });
  const save = h('button', { className: 'main' }, 'I-save');
  const pick = (label, props) => {
    const input = h('input', {
      type: 'file', accept: 'image/*', ...props,
      onchange: async () => {
        const [file] = input.files;
        input.value = '';
        if (!file) return;
        save.disabled = true;
        try {
          await crop(await shrinkPhoto(file, 2000));
          note.textContent = '';
        } catch {
          note.textContent = 'Hindi mabuksan ang litrato. Pumili ng iba.';
        }
        save.disabled = false;
      },
    });
    return h('label', { className: 'button file' }, label, input);
  };

  const name = h('input', { type: 'text', value: old?.name ?? '', maxLength: 80, autocomplete: 'off' });
  const category = h('select', {}, h('option', { value: '' }, 'Pumili'), CATEGORIES.map(c => h('option', { value: c.id }, c.label)));
  category.value = old?.category ?? '';

  const barcode = h('input', { type: 'text', inputMode: 'numeric', value: old?.barcode ?? normalizeBarcode(scanned) ?? '', maxLength: 40, autocomplete: 'off', onchange: () => fillIn() });
  const found = h('p', { className: 'found', role: 'status' });

  // Fills in only what is blank or came from an earlier lookup, never what the person entered.
  let filled = { name: '', picture: null };
  let search = 0;
  async function fillIn() {
    const code = normalizeBarcode(barcode.value);
    const mine = ++search;
    const nameFree = () => !name.value.trim() || name.value === filled.name;
    const pictureFree = () => !original || original === filled.picture;
    found.textContent = '';
    if (!code || !(nameFree() || pictureFree())) return;
    found.textContent = 'Hinahanap ang produkto…';
    let message;
    let product = null;
    let newPicture = null;
    try {
      product = await lookupProduct(code);
      newPicture = product?.photo ? await shrinkPhoto(product.photo).catch(() => null) : null;
      message = product ? 'Galing sa Open Food Facts. Tingnan kung tama, saka ilagay ang uri at presyo.' : 'Hindi nakita ang produkto. I-type ang pangalan.';
    } catch {
      message = 'Hindi makakonekta sa internet. I-type ang pangalan.';
    }
    if (mine !== search || !form.isConnected) return;
    const next = { name: product?.name ?? '', picture: newPicture };
    if (nameFree()) name.value = next.name;
    if (pictureFree()) usePhoto(next.picture);
    filled = next;
    found.textContent = message;
  }

  const scan = h('button', {
    type: 'button',
    onclick: async () => {
      const code = await scanBarcode();
      if (!code) return;
      barcode.value = code;
      fillIn();
    },
  }, 'I-scan ang barcode');

  const rows = h('div', { className: 'price-rows' });
  const addRow = price => {
    const row = h('fieldset', {},
      h('label', {}, 'Presyo', h('input', {
        className: 'amount', type: 'text', inputMode: 'decimal', autocomplete: 'off', placeholder: '₱',
        value: price ? formatPrice(price.centavos).slice(1) : '',
      })),
      h('label', {}, 'Para sa (kung kailangan)', h('input', {
        className: 'kind', type: 'text', maxLength: 20, autocomplete: 'off', placeholder: 'Piraso', value: price?.label ?? '',
      })),
      h('button', { type: 'button', className: 'remove', onclick: () => row.remove() }, 'Alisin ang presyong ito'));
    row.querySelector('.kind').setAttribute('list', 'kinds');
    rows.append(row);
  };
  (old?.prices ?? [null]).forEach(addRow);

  const form = h('form', {
    noValidate: true,
    onsubmit: async e => {
      e.preventDefault();
      if (save.disabled) return;
      const item = {
        id: old?.id ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        name: name.value.trim(), category: category.value, photo: picture, updatedAt: Date.now(),
        barcode: normalizeBarcode(barcode.value) ?? barcode.value.trim(),
        prices: [...rows.children].map(r => ({
          label: r.querySelector('.kind').value.trim(), centavos: parsePrice(r.querySelector('.amount').value),
        })),
      };
      const errors = validateItem(item);
      if (errors.length) { note.textContent = errors.join(' '); return; }
      save.disabled = true;
      try {
        const same = (await allItems()).find(i => i.id !== item.id && item.barcode && i.barcode === item.barcode);
        if (same) {
          note.textContent = `Gamit na ng ${same.name} ang barcode na ito.`;
          save.disabled = false;
          return;
        }
        await saveItem(item);
      } catch {
        note.textContent = 'Hindi na-save. Baka puno na ang phone. Magbura ng ibang files, saka subukan ulit.';
        save.disabled = false;
        return;
      }
      setUnsaved(null);
      navigator.storage?.persist?.().catch(() => {});
      goBack('/manage');
    },
  },
  h('label', {}, 'Barcode (kung meron)', barcode), scan, found,
  preview, cutButton, cutNote, cropButton, pick('📷 Kumuha ng litrato', { capture: 'environment' }), pick('Pumili sa gallery', {}),
  h('label', {}, 'Pangalan', name), h('label', {}, 'Uri', category), rows,
  h('button', { type: 'button', onclick: () => addRow(null) }, '+ Isa pang presyo'),
  h('datalist', { id: 'kinds' }, ['Piraso', 'Pakete', 'Tingi'].map(v => h('option', { value: v }))),
  note, save);

  root.append(h('h1', {}, old ? 'Baguhin' : 'Bagong paninda'), form);
  if (old) root.append(h('button', {
    type: 'button', className: 'danger',
    onclick: async () => {
      if (!await ask(`Burahin ang ${old.name}?`, 'Burahin')) return;
      try { await deleteItem(old.id); } catch { note.textContent = 'Hindi nabura. Subukan ulit.'; return; }
      setUnsaved(null);
      goBack('/manage');
    },
  }, 'Burahin'));
  root.append(h('div', { className: 'foot' }, backButton('/manage')));

  const typed = () => JSON.stringify([...form.querySelectorAll('input:not([type=file]), select')].map(el => el.value));
  const before = typed();
  return () => {
    setUnsaved(() => picture !== (old?.photo ?? null) || typed() !== before);
    if (scanned && !old) fillIn();
  };
}
