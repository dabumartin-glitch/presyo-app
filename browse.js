import { CATEGORIES, findByBarcode, formatPrice, searchItems } from './core.js';
import { allItems } from './db.js';
import { ask, h } from './dom.js';
import { letterKeys } from './keyboard.js';
import { scanBarcode } from './scan.js';
import { openTally } from './kuwenta.js';
import { totalOf } from './tally.js';
import { cameFrom, goBack } from './app.js';

// Kept while a price is open, so going back shows the same list in the same place.
const view = { query: '', scroll: 0 };

const tile = (x, y) => `M${x + 3} ${y}h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-12a3 3 0 0 1-3-3v-12a3 3 0 0 1 3-3z`;
const ICONS = {
  categories: tile(4, 4) + tile(26, 4) + tile(4, 26) + tile(26, 26),
  search: 'M20 3a17 17 0 1 0 10.2 30.6l10 10a3.4 3.4 0 0 0 4.8-4.8l-10-10A17 17 0 0 0 20 3zm0 6.5a10.5 10.5 0 1 1 0 21 10.5 10.5 0 0 1 0-21z',
  barcode: 'M3 3h12v5H8v7H3zM33 3h12v12h-5V8h-7zM3 33h5v7h7v5H3zM40 33h5v12H33v-5h7zM12 13h4v22h-4zM19 13h2.5v22H19zM24.5 13h4.5v22h-4.5zM32 13h4v22h-4z',
  back: 'M22 6L4 24l18 18V31h22V17H22z',
  total: 'M12 3h24a4 4 0 0 1 4 4v34a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zm2 6v9h20V9zM14 23v5h5v-5zm7.5 0v5h5v-5zm7.5 0v5h5v-5zM14 33v5h5v-5zm7.5 0v5h5v-5zm7.5 0v5h5v-5z',
  customer: 'M18 5a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM2 42q0-16 16-16t16 16zM36 12h4v6h6v4h-6v6h-4v-6h-6v-4h6z',
};
export function icon(name) {
  const make = (tag, props) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(props)) el.setAttribute(key, value);
    return el;
  };
  const svg = make('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true' });
  svg.append(make('path', { d: ICONS[name], 'fill-rule': 'evenodd' }));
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

export function searchBox(value, onChange, inputMode = 'text') {
  const input = h('input', {
    type: 'text', value, inputMode, placeholder: 'Search', autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'Search items',
    oninput: () => { clear.hidden = !input.value; onChange(input.value); },
    onkeydown: e => { if (e.key === 'Enter') input.blur(); },
  });
  const clear = h('button', {
    type: 'button', className: 'clear', hidden: !value, 'aria-label': 'Clear the search',
    onclick: () => { input.value = ''; clear.hidden = true; onChange(''); input.focus(); input.click(); }, // The click brings back the in-app keys.
  }, '✕');
  return h('div', { className: 'search' }, input, clear);
}

// A price must never wrap: "₱190." with the 50 on the next line reads as the wrong price.
// Its length is handed to the stylesheet, which shrinks long prices to fit one line.
export function bigPrice(centavos) {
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

// Scans one barcode and says which screen to open next, or null if the person went back.
export async function scanItem(items) {
  const code = await scanBarcode();
  if (!code) return null;
  const item = findByBarcode(items, code);
  if (item) return '/item/' + item.id;
  return await ask(`Barcode ${code} is not in the list yet. Add it?`, 'Add', 'main') ? '/edit/new/' + code : null;
}

export const countItems = n => `${n} ${n === 1 ? 'item' : 'items'}`;

const cards = items => h('div', { className: 'cards' }, items.map(card));
const nothing = text => h('p', { className: 'empty' }, text);

const mark = name => h('i', {}, icon(name));

export const fresh = () => { view.query = ''; view.scroll = 0; };
// Searching from the total goes back to the total.
const searchParent = () => (cameFrom() === '/kuwenta' ? '/kuwenta' : '/');

export async function showHome(root) {
  const [items, tally] = await Promise.all([allItems(), openTally()]);
  const scan = async () => {
    const found = await scanItem(items);
    if (found) location.hash = '#' + found;
  };
  root.className = 'home';
  root.append(
    h('h1', {}, "MA' MAGKANO?"),
    // An unfinished total stays in sight, so it is not mixed into the next customer's.
    tally.length ? h('a', { className: 'going', href: '#/kuwenta' },
      h('span', {}, 'Current Sale', h('small', {}, countItems(tally.length))), h('span', { className: 'tag' }, bigPrice(totalOf(tally)))) : '',
    ...(items.length ? [
      h('a', { className: 'button way green', href: '#/uri' }, mark('categories'), 'Search by Categories'),
      h('a', { className: 'button way orange', href: '#/hanap', onclick: fresh }, mark('search'), 'Search Manually'),
    ] : [nothing('No items yet'), h('a', { className: 'button main', href: '#/manage' }, 'Add Item')]),
    h('button', { type: 'button', className: 'way', onclick: scan }, mark('barcode'), 'SCAN BARCODE'),
    h('a', { className: 'button edit', href: '#/manage' }, 'Settings'));
}

const KINDS = [{ id: 'lahat', label: 'All', icon: '🏪' }, ...CATEGORIES];

export function showKinds(root) {
  root.append(
    h('h1', {}, 'Categories'),
    h('div', { className: 'categories' }, KINDS.map(k => h('a', {
      className: 'button' + (k.wide ? ' wide' : ''), href: '#/uri/' + k.id, onclick: () => { view.scroll = 0; },
    }, h('span', { 'aria-hidden': 'true' }, k.icon), k.label))),
    foot(searchParent()));
}

export async function showKind(root, id) {
  const kind = KINDS.find(k => k.id === id) ?? KINDS[0];
  const items = searchItems(await allItems(), '', kind.id === 'lahat' ? null : kind.id);
  root.append(
    h('h1', {}, h('span', { 'aria-hidden': 'true' }, kind.icon + ' '), kind.label),
    items.length ? cards(items) : nothing('No items here yet'),
    foot('/uri'));
  return () => scrollTo(0, view.scroll);
}

export async function showFind(root) {
  const items = await allItems();
  const list = h('div');
  const draw = () => {
    const found = searchItems(items, view.query);
    list.replaceChildren(found.length ? cards(found) : nothing('Nothing found'));
  };
  const search = searchBox(view.query, query => { view.query = query; draw(); scrollTo(0, 0); }, 'none');
  const input = search.querySelector('input');
  const keys = letterKeys(input);
  // Coming back from a price: leave the room to the results.
  keys.hidden = Boolean(view.query);
  root.append(h('div', { className: 'top' }, search), list, h('div', { className: 'foot' }, keys, backButton(searchParent())));
  draw();
  return () => {
    scrollTo(0, view.scroll);
    if (!keys.hidden) input.focus();
  };
}

export const backButton = (parent, small) =>
  h('button', { type: 'button', className: small ? 'half' : 'back', onclick: () => goBack(parent) }, small ? [icon('back'), 'Back'] : '◀ Back');
const foot = parent => h('div', { className: 'foot' }, backButton(parent));
