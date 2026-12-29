import { CATEGORIES, formatPrice, normalizeBarcode, parsePrice, searchItems, validateItem } from './core.js';
import { allItems, deleteItem, replaceAll, saveItem } from './db.js';
import { makeBackup, readBackup } from './backup.js';
import { shrinkPhoto } from './photo.js';
import { ask, h, say } from './dom.js';
import { scanBarcode } from './scan.js';
import { cropPhoto } from './crop.js';
import { cutOut } from './cutout.js';
import { lookupProduct } from './lookup.js';
import { backButton, countItems, forgetPhotos, icon, photo, searchBox } from './browse.js';
import { goBack, render, setUnsaved } from './app.js';

async function backup() {
  try {
    const now = new Date();
    const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    const file = new File([await makeBackup(await allItems())], `presyo-${day}.json`, { type: 'application/json' });
    // Phones only allow saving right after a tap, so ask for a fresh one now that the file is ready.
    if (!await ask('The backup is ready.', 'Save the File', 'main')) return;
    // iPhones save files through the share sheet; elsewhere this is a normal download.
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (error) { if (error.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(file);
    h('a', { href: url, download: file.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    await say(`Look for ${file.name} in Downloads. If it is not there, try again. Keep a copy on another phone or in your email.`);
  } catch (error) {
    console.error(error);
    await say('Could not make the backup. Try again.');
  }
}

async function restore(file) {
  let items;
  try {
    items = await readBackup(await file.text());
  } catch {
    await say('This is not a valid backup file. No items were changed.');
    return;
  }
  const current = (await allItems()).length;
  if (!await ask(`Replace the ${countItems(current)} here now with ${countItems(items.length)} from the backup?`, 'Replace')) return;
  try {
    await replaceAll(items);
  } catch {
    await say('Could not restore the backup. No items were changed.');
    return;
  }
  forgetPhotos();
  await render();
  await say('The items are restored.');
}

export async function showManage(root) {
  const items = await allItems();
  const list = h('div', { className: 'rows' });
  const draw = query => list.replaceChildren(...searchItems(items, query, null).map(item =>
    h('a', { className: 'row', href: '#/edit/' + item.id }, photo(item, 'mini'),
      h('span', {}, item.name, h('b', {}, formatPrice(item.prices[0].centavos))))));
  const picker = h('input', {
    type: 'file', hidden: true,
    onchange: () => { const [file] = picker.files; picker.value = ''; if (file) restore(file); },
  });
  root.append(h('h1', {}, 'Settings'),
    h('a', { className: 'button main', href: '#/edit/new' }, '+ Add Item'),
    items.length ? h('button', { type: 'button', onclick: backup }, 'Back Up') : '',
    h('button', { type: 'button', onclick: () => picker.click() }, 'Restore Backup'), picker,
    items.length ? searchBox('', draw) : '', list,
    h('div', { className: 'foot' }, backButton('/')));
  draw('');
}

export async function showEdit(root, id, scanned) {
  const old = id === 'new' ? null : (await allItems()).find(i => i.id === id);
  if (id !== 'new' && !old) {
    root.append(h('p', { className: 'empty' }, 'This item is no longer in the list'), backButton('/manage'));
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
    preview.replaceChildren(picture ? h('img', { className: 'big', alt: 'Item photo', src: previewUrl }) : 'No photo yet');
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
  const cropButton = h('button', { type: 'button', onclick: () => crop(full).catch(() => { cutNote.textContent = 'Could not open the photo.'; }) }, 'Crop and Zoom');
  const drawCutButton = () => {
    cropButton.hidden = !original;
    cutButton.hidden = !original;
    cutButton.disabled = cutting === original;
    cutButton.textContent = cutButton.disabled ? 'Removing background…' : cut && picture === cut ? 'Undo' : 'Remove Background';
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
      message = 'Could not remove the background. The first time needs internet.';
    }
    if (original !== source || !form.isConnected) return;
    cutting = null;
    cut = result?.photo ?? null;
    if (cut && (result.sure || !automatic)) picture = cut;
    else if (result) message = 'The background was not clear, so it was not removed.';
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
  const save = h('button', { className: 'main' }, 'Save');
  const camera = h('input', {
    type: 'file', accept: 'image/*', capture: 'environment',
    onchange: async () => {
      const [file] = camera.files;
      camera.value = '';
      if (!file) return;
      save.disabled = true;
      try {
        await crop(await shrinkPhoto(file, 2000));
        note.textContent = '';
      } catch {
        note.textContent = 'Could not open the photo. Take another one.';
      }
      save.disabled = false;
    },
  });
  const takePhoto = h('label', { className: 'button file' }, '📷 Take Photo', camera);

  const name = h('input', { type: 'text', value: old?.name ?? '', maxLength: 80, autocomplete: 'off' });
  const category = h('select', {}, h('option', { value: '' }, 'Choose'), CATEGORIES.map(c => h('option', { value: c.id }, c.label)));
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
    found.textContent = 'Looking up the product…';
    let message;
    let product = null;
    let newPicture = null;
    try {
      product = await lookupProduct(code);
      newPicture = product?.photo ? await shrinkPhoto(product.photo).catch(() => null) : null;
      message = product ? 'From Open Food Facts. Check that it is right, then add the category and price.' : 'Product not found. Type the name.';
    } catch {
      message = 'Could not connect to the internet. Type the name.';
    }
    if (mine !== search || !form.isConnected) return;
    const next = { name: product?.name ?? '', picture: newPicture };
    if (nameFree()) name.value = next.name;
    if (pictureFree()) usePhoto(next.picture);
    filled = next;
    found.textContent = message;
  }

  const scan = h('button', {
    type: 'button', className: 'main scan',
    onclick: async () => {
      const code = await scanBarcode();
      if (!code) return;
      barcode.value = code;
      fillIn();
    },
  }, icon('barcode'), 'Scan Barcode');

  const rows = h('div', { className: 'price-rows' });
  const addRow = price => {
    const row = h('fieldset', {},
      h('label', {}, 'Price', h('input', {
        className: 'amount', type: 'text', inputMode: 'decimal', autocomplete: 'off', placeholder: '₱',
        value: price ? formatPrice(price.centavos).slice(1) : '',
      })),
      h('label', {}, 'Per (optional)', h('input', {
        className: 'kind', type: 'text', maxLength: 20, autocomplete: 'off', placeholder: 'Piece', value: price?.label ?? '',
      })),
      h('button', { type: 'button', className: 'remove', onclick: () => row.remove() }, 'Remove This Price'));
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
          note.textContent = `${same.name} already uses this barcode.`;
          save.disabled = false;
          return;
        }
        await saveItem(item);
      } catch {
        note.textContent = 'Not saved. The phone may be full. Delete some files, then try again.';
        save.disabled = false;
        return;
      }
      setUnsaved(null);
      navigator.storage?.persist?.().catch(() => {});
      goBack('/manage');
    },
  },
  scan, h('label', {}, 'Barcode (optional)', barcode), found,
  preview, cutButton, cutNote, cropButton, takePhoto,
  h('label', {}, 'Name', name), h('label', {}, 'Category', category), rows,
  h('button', { type: 'button', onclick: () => addRow(null) }, '+ Another Price'),
  h('datalist', { id: 'kinds' }, ['Piece', 'Pack', 'Sachet'].map(v => h('option', { value: v }))),
  note, save);

  root.append(h('h1', {}, old ? 'Edit Item' : 'New Item'), form);
  if (old) root.append(h('button', {
    type: 'button', className: 'danger',
    onclick: async () => {
      if (!await ask(`Delete ${old.name}?`, 'Delete')) return;
      try { await deleteItem(old.id); } catch { note.textContent = 'Could not delete it. Try again.'; return; }
      setUnsaved(null);
      goBack('/manage');
    },
  }, 'Delete'));
  root.append(h('div', { className: 'foot' }, backButton('/manage')));

  const typed = () => JSON.stringify([...form.querySelectorAll('input:not([type=file]), select')].map(el => el.value));
  const before = typed();
  return () => {
    setUnsaved(() => picture !== (old?.photo ?? null) || typed() !== before);
    if (scanned && !old) fillIn();
  };
}
