import { CATEGORIES, findByBarcode, findItems, formatPrice } from './core.js';
import { allItems } from './db.js';
import { ask, h } from './dom.js';
import { scanBarcode } from './scan.js';
import { goBack } from './app.js';

const view = { query: '', category: null, scroll: 0 };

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
    h('span', { className: 'name' }, item.name),
    h('span', { className: 'tag' }, bigPrice(first.centavos), first.label ? h('small', {}, first.label) : null));
}

async function checkPrice(items) {
  const code = await scanBarcode();
  if (!code) return;
  const item = findByBarcode(items, code);
  if (item) location.hash = '#/item/' + item.id;
  else if (await ask(`Wala pa sa listahan ang barcode na ${code}. Idagdag ito?`, 'Idagdag', 'main')) location.hash = '#/edit/new/' + code;
}

export async function showHome(root) {
  const items = await allItems();
  const list = h('div');

  const draw = () => {
    const { found, category } = findItems(items, view.query, view.category);
    view.category = category;
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', choices[i].id === category));
    const chosen = choices.find(c => c.id && c.id === category);
    if (found.length) list.replaceChildren(h('div', { className: 'cards' }, found.map(card)));
    else list.replaceChildren(h('p', { className: 'empty' }, items.length ? 'Walang nakita' : 'Wala pang paninda'),
      items.length ? '' : h('a', { className: 'button main', href: '#/manage' }, 'Magdagdag'));
    if (chosen) list.prepend(h('div', { className: 'chosen' }, h('h2', {}, chosen.label),
      h('button', { type: 'button', onclick: () => choose(null) }, '◀ Bumalik')));
  };

  // Bring the first result up under the search box, past the category buttons.
  const redraw = () => {
    draw();
    const results = view.query.trim() || view.category;
    scrollTo(0, results ? list.getBoundingClientRect().top + scrollY - top.offsetHeight - 12 : 0);
    view.scroll = scrollY;
  };
  const choose = category => {
    view.category = category;
    view.query = '';
    search.querySelector('input').value = '';
    search.querySelector('.clear').hidden = true;
    redraw();
  };

  const choices = [{ id: null, label: 'Lahat', icon: '🏪' }, ...CATEGORIES];
  const buttons = choices.map(c => h('button', {
    type: 'button', className: c.wide ? 'wide' : '', onclick: () => choose(c.id),
  }, h('span', { 'aria-hidden': 'true' }, c.icon), c.label));
  const search = searchBox(view.query, q => { view.query = q; redraw(); });
  const top = h('div', { className: 'top' }, search,
    h('button', { type: 'button', className: 'main scan', 'aria-label': 'I-scan ang barcode', onclick: () => checkPrice(items) }, 'Scan'));

  root.append(
    h('header', {}, h('h1', {}, 'Presyo'), h('a', { className: 'button', href: '#/manage', onclick: () => { view.scroll = scrollY; } }, 'Ayusin')),
    top,
    h('div', { className: 'categories' }, buttons),
    list);
  draw();
  return () => scrollTo(0, view.scroll);
}

export const backButton = parent =>
  h('button', { type: 'button', className: 'back', onclick: () => goBack(parent) }, '◀ Bumalik');

export async function showItem(root, id) {
  const item = (await allItems()).find(i => i.id === id);
  if (!item) {
    root.append(h('p', { className: 'empty' }, 'Wala na ang panindang ito'), backButton('/'));
    return;
  }
  root.className = 'item';
  root.append(
    photo(item, item.prices.length > 1 ? 'big short' : 'big'),
    h('div', { className: 'prices' }, item.prices.map(p =>
      h('p', { className: 'tag' }, p.label ? h('small', {}, p.label) : null, bigPrice(p.centavos)))),
    h('h1', {}, item.name),
    h('div', { className: 'foot' }, backButton('/')));
}
