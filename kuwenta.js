import { formatPrice } from './core.js';
import { allItems, getSetting, setSetting } from './db.js';
import { ask, h, say } from './dom.js';
import { MAX_QTY, addLine, setQty, totalOf } from './tally.js';
import { backButton, bigPrice, countItems, fresh, icon, photo, scanItem } from './browse.js';
import { cameFrom, goBack, goTo } from './app.js';

const KEY = 'kuwenta';
// Kept on the phone, so a call or a closed app in the middle of a sale does not lose the list.
export const openTally = async () => (await getSetting(KEY)) ?? [];
const save = lines => setSetting(KEY, lines);

const working = action => async e => {
  const button = e.currentTarget;
  button.disabled = true;
  try { await action(); }
  catch (error) {
    console.error(error);
    await say('Could not save the sale. Try again.');
  } finally { button.disabled = false; }
};

function quantity(start, onChange) {
  let qty = start;
  const number = h('b', {});
  const unit = h('small', {});
  const step = by => () => { qty = Math.min(MAX_QTY, Math.max(1, qty + by)); draw(); };
  const less = h('button', { type: 'button', 'aria-label': 'Less', onclick: step(-1) }, '−');
  const more = h('button', { type: 'button', 'aria-label': 'More', onclick: step(1) }, '+');
  const draw = () => {
    number.textContent = qty;
    unit.textContent = onChange(qty) || qty === 1 ? 'piece' : 'pieces';
    less.disabled = qty === 1;
    more.disabled = qty === MAX_QTY;
  };
  return { box: h('div', { className: 'qty' }, less, h('p', { role: 'status' }, number, unit), more), draw, value: () => qty };
}

const showSum = (el, qty, centavos) => {
  el.textContent = qty > 1 ? `${qty} × ${formatPrice(centavos)} = ${formatPrice(qty * centavos)}` : '';
};
const priceTag = p => h('p', { className: 'tag' }, p.label ? h('small', {}, p.label) : null, bigPrice(p.centavos));
const title = name => h('h1', { className: name.length > 40 ? 'long' : '' }, name);

export async function showItem(root, id) {
  const items = await allItems();
  const item = items.find(i => i.id === id);
  if (!item) {
    root.append(h('p', { className: 'empty' }, 'This item is no longer in the list'), h('div', { className: 'foot' }, backButton('/')));
    return;
  }
  const { prices } = item;
  const several = prices.length > 1;
  let chosen = prices[0];
  const sum = h('p', { className: 'sum' });
  const qty = quantity(1, n => { showSum(sum, n, chosen.centavos); return chosen.label; });
  const choices = !several ? [] : prices.map(p => h('button', {
    type: 'button', className: 'choice', onclick: () => { chosen = p; drawChoices(); qty.draw(); },
  }, h('i', { 'aria-hidden': 'true' }, '✓'), priceTag(p)));
  const drawChoices = () => choices.forEach((b, i) => b.setAttribute('aria-pressed', prices[i] === chosen));

  const add = async () => save(addLine(await openTally(),
    { id: item.id, name: item.name, label: chosen.label ?? '', centavos: chosen.centavos }, qty.value()));
  const next = working(async () => {
    const here = location.hash;
    await add();
    const found = await scanItem(items);
    // The phone's Back button also closes the scanner. Then the person has already chosen where to go.
    if (location.hash === here) goBack(found ?? '/kuwenta');
  });
  const toTotal = working(async () => { await add(); goBack('/kuwenta'); });

  const from = cameFrom();
  drawChoices();
  qty.draw();
  root.className = 'item';
  root.append(
    photo(item, several ? 'big short' : 'big'), title(item.name),
    several ? h('div', { className: 'prices' }, choices) : priceTag(chosen),
    qty.box, sum,
    h('div', { className: 'foot stack' },
      h('button', { type: 'button', className: 'main', onclick: next }, icon('barcode'), 'SCAN NEXT'),
      backButton(/^\/(uri\/|hanap|kuwenta)/.test(from) ? from : '/', true),
      h('button', { type: 'button', className: 'half', onclick: toTotal }, icon('total'), 'Total')));
}

export async function showKuwenta(root) {
  const [items, lines] = await Promise.all([allItems(), openTally()]);
  const scan = async () => {
    const found = await scanItem(items);
    if (found) location.hash = '#' + found;
  };
  const clear = working(async () => {
    if (!await ask('Clear this list and start from zero?', 'New Sale')) return;
    await save([]);
    goBack('/');
  });
  const search = (route, name, color, label) => h('button', {
    type: 'button', className: 'half ' + color, onclick: () => { fresh(); goTo(route); },
  }, icon(name), label);
  const back = backButton(cameFrom() ?? '/', true);
  if (!lines.length) back.classList.add('wide');
  root.className = 'kuwenta';
  root.append(
    h('header', {}, h('h1', {}, 'Current Sale'), lines.length ? h('span', {}, countItems(lines.length)) : null),
    lines.length ? h('div', { className: 'lines' }, lines.map((line, i) =>
      h('a', { className: 'line', href: '#/linya/' + i },
        photo(items.find(item => item.id === line.id) ?? {}, 'mini'),
        h('span', {}, h('span', { className: 'line-name' }, line.name), line.label ? h('small', {}, line.label) : null,
          h('span', { className: 'line-sum' }, h('small', {}, `${line.qty} × ${formatPrice(line.centavos)}`), h('b', {}, formatPrice(line.qty * line.centavos)))))))
      : h('p', { className: 'empty' }, 'No items yet'),
    h('div', { className: 'foot stack' },
      lines.length ? h('p', { className: 'tag total', role: 'status' }, h('span', {}, 'Total'), bigPrice(totalOf(lines))) : null,
      h('button', { type: 'button', className: 'main', onclick: scan }, icon('barcode'), lines.length ? 'SCAN NEXT' : 'SCAN BARCODE'),
      ...(items.length ? [
        search('/uri', 'categories', 'green', 'Search by Categories'),
        search('/hanap', 'search', 'orange', 'Search Manually'),
      ] : []),
      back,
      lines.length ? h('button', { type: 'button', className: 'half', onclick: clear }, icon('customer'), 'New Sale') : null));
}

export async function showLine(root, index) {
  const [items, lines] = await Promise.all([allItems(), openTally()]);
  const line = lines[index];
  if (!line) {
    root.append(h('p', { className: 'empty' }, 'This is no longer in the sale'), h('div', { className: 'foot' }, backButton('/kuwenta')));
    return;
  }
  const sum = h('p', { className: 'sum' });
  const qty = quantity(line.qty, n => { showSum(sum, n, line.centavos); return line.label; });
  const change = getQty => working(async () => { await save(setQty(lines, Number(index), getQty())); goBack('/kuwenta'); });
  qty.draw();
  root.className = 'item';
  root.append(
    photo(items.find(item => item.id === line.id) ?? {}, 'big'), title(line.name), priceTag(line), qty.box, sum,
    h('div', { className: 'foot stack' },
      h('button', { type: 'button', className: 'main', onclick: change(qty.value) }, 'OK'),
      h('button', { type: 'button', className: 'wide', onclick: change(() => 0) }, 'Remove from Sale')));
}
