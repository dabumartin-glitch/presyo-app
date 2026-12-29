import { CATEGORIES, findByBarcode, formatPrice, searchItems } from './core.js';
import { allItems } from './db.js';
import { ask, h } from './dom.js';
import { scanBarcode } from './scan.js';
import { cameFrom, goBack } from './app.js';

// Kept while a price is open, so going back shows the same list in the same place.
const view = { query: '', scroll: 0 };

const ICONS = {
  pictures: 'M3 3h7.5v7.5H3zM13.5 3H21v7.5h-7.5zM3 13.5h7.5V21H3zM13.5 13.5H21V21h-7.5z',
  keys: 'M4 6h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 15h10',
  barcode: 'M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4M7 8v8M10.5 8v8M14 8v8M17 8v8',
};
function icon(name) {
  const make = (tag, props) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(props)) el.setAttribute(key, value);
    return el;
  };
  const svg = make('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
  svg.append(make('path', { d: ICONS[name] }));
  return svg;
}

const urls = new Map();
export function forgetPhotos() {
  for (const { url } of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
}

export function photo(item, className) {
  if (!item.photo) {
    const icon = CATEGORIES.find(c => c.id === item.category)?.icon ?? '📦';
    return h('div', { className: className + ' no-photo', 'aria-hidden': 'true' }, icon);
  }
  let saved = urls.get(item.id);
  if (saved?.updatedAt !== item.updatedAt) {
    if (saved) URL.revokeObjectURL(saved.url);
    saved = { updatedAt: item.updatedAt, url: URL.createObjectURL(item.photo) };
    urls.set(item.id, saved);
  }
  return h('img', { className, loading: 'lazy', decoding: 'async', alt: '', src: saved.url });
}

export function searchBox(value, onChange) {
  const input = h('input', {
    type: 'text', value, placeholder: 'Hanapin', autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'Hanapin ang paninda',
    oninput: () => { clear.hidden = !input.value; onChange(input.value); },
    onkeydown: e => { if (e.key === 'Enter') input.blur(); },
  });
  const clear = h('button', {
    type: 'button', className: 'clear', hidden: !value, 'aria-label': 'Alisin ang hinahanap',
    onclick: () => { input.value = ''; clear.hidden = true; onChange(''); input.focus(); },
  }, '✕');
  return h('div', { className: 'search' }, input, clear);
}

// A price must never wrap: "₱190." with the 50 on the next line reads as the wrong price.
// Its length is handed to the stylesheet, which shrinks long prices to fit one line.
function bigPrice(centavos) {
  const text = formatPrice(centavos);
  const el = h('b', {}, text);
  el.style.setProperty('--length', text.length - 0.5 * text.replace(/[^.,]/g, '').length);
  return el;
}

function card(item) {
  const [first] = item.prices;
  return h('a', { className: 'card', href: '#/item/' + item.id, onclick: () => { view.scroll = scrollY; } },
    photo(item, 'thumb'),
    h('span', { className: 'about' },
      h('span', { className: 'name' }, item.name),
      h('span', { className: 'tag' }, first.label ? h('small', {}, first.label) : null, bigPrice(first.centavos))));
}

async function checkPrice(items) {
  const code = await scanBarcode();
  if (!code) return;
  const item = findByBarcode(items, code);
  if (item) location.hash = '#/item/' + item.id;
  else if (await ask(`Wala pa sa listahan ang barcode na ${code}. Idagdag ito?`, 'Idagdag', 'main')) location.hash = '#/edit/new/' + code;
}

const cards = items => h('div', { className: 'cards' }, items.map(card));
const nothing = text => h('p', { className: 'empty' }, text);

export async function showHome(root) {
  const items = await allItems();
  const fresh = () => { view.query = ''; view.scroll = 0; };
  root.className = 'home';
  root.append(
    ...(items.length ? [
      h('h1', {}, 'Paano hahanapin?'),
      h('a', { className: 'button way pictures', href: '#/uri' }, icon('pictures'), 'Tingnan ang litrato'),
      h('a', { className: 'button way', href: '#/hanap', onclick: fresh }, icon('keys'), 'I-type ang pangalan'),
    ] : [nothing('Wala pang paninda'), h('a', { className: 'button main', href: '#/manage' }, 'Magdagdag')]),
    h('button', { type: 'button', className: 'way main', onclick: () => checkPrice(items) }, icon('barcode'), 'I-scan ang barcode'),
    h('a', { className: 'button edit', href: '#/manage' }, 'Ayusin'));
}

const KINDS = [{ id: 'lahat', label: 'Lahat', icon: '🏪' }, ...CATEGORIES];

export function showKinds(root) {
  root.append(
    h('h1', {}, 'Anong uri?'),
    h('div', { className: 'categories' }, KINDS.map(k => h('a', {
      className: 'button' + (k.wide ? ' wide' : ''), href: '#/uri/' + k.id, onclick: () => { view.scroll = 0; },
    }, h('span', { 'aria-hidden': 'true' }, k.icon), k.label))),
    foot('/'));
}

export async function showKind(root, id) {
  const kind = KINDS.find(k => k.id === id) ?? KINDS[0];
  const items = searchItems(await allItems(), '', kind.id === 'lahat' ? null : kind.id);
  root.append(
    h('h1', {}, h('span', { 'aria-hidden': 'true' }, kind.icon + ' '), kind.label),
    items.length ? cards(items) : nothing('Wala pang paninda rito'),
    foot('/uri'));
  return () => scrollTo(0, view.scroll);
}

export async function showFind(root) {
  const items = await allItems();
  const list = h('div');
  const draw = () => {
    const found = searchItems(items, view.query);
    list.replaceChildren(found.length ? cards(found) : nothing('Walang nakita'));
  };
  const search = searchBox(view.query, query => { view.query = query; draw(); scrollTo(0, 0); });
  root.append(h('div', { className: 'top' }, search), list, foot('/'));
  draw();
  return () => {
    scrollTo(0, view.scroll);
    if (!view.query && !view.scroll) search.querySelector('input').focus();
  };
}

export const backButton = parent =>
  h('button', { type: 'button', className: 'back', onclick: () => goBack(parent) }, '◀ Bumalik');
const foot = parent => h('div', { className: 'foot' }, backButton(parent));

export async function showItem(root, id) {
  const item = (await allItems()).find(i => i.id === id);
  if (!item) {
    root.append(h('p', { className: 'empty' }, 'Wala na ang panindang ito'), foot('/'));
    return;
  }
  root.className = 'item';
  root.append(
    photo(item, item.prices.length > 1 ? 'big short' : 'big'),
    h('h1', { className: item.name.length > 40 ? 'long' : '' }, item.name),
    h('div', { className: 'prices' }, item.prices.map(p =>
      h('p', { className: 'tag' }, p.label ? h('small', {}, p.label) : null, bigPrice(p.centavos)))),
    foot(/^\/(uri\/|hanap)/.test(cameFrom()) ? cameFrom() : '/'));
}
