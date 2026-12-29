import { h } from './dom.js';

export function typeKey(text, key, max = 80) {
  if (key === 'delete') return text.slice(0, -1);
  if (text.length >= max || (key === ' ' && (!text || text.endsWith(' ')))) return text;
  return text + key;
}

// Fields that use these keys need inputMode 'none', which keeps the phone's own keyboard closed.
function keyFor(input) {
  return (key, label = key, props = {}) => h('button', {
    type: 'button', ...props,
    // Keeps the cursor in the field.
    onmousedown: e => e.preventDefault(),
    onclick: () => {
      const max = input.maxLength > 0 ? input.maxLength : undefined;
      input.value = typeKey(input.value, key, max);
      input.dispatchEvent(new Event('input'));
    },
  }, label);
}

const erase = key => key('delete', '⌫', { className: 'erase', 'aria-label': 'Burahin ang huling letra' });

export function numberKeys(input, corner = '') {
  const key = keyFor(input);
  return h('div', { className: 'keys numbers' }, [...'123456789'].map(d => key(d)), corner ? key(corner) : h('span'), key('0'), erase(key));
}

// Letters go in ABC order in rows of seven, so each key can be much wider than on a phone keyboard.
export function letterKeys(input) {
  const key = keyFor(input);
  const letters = h('div', { className: 'keys letters' }, [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(l => key(l.toLowerCase(), l)), erase(key));
  const numbers = numberKeys(input, '-');
  numbers.hidden = true;
  const swap = h('button', {
    type: 'button', onmousedown: e => e.preventDefault(),
    onclick: () => {
      letters.hidden = !letters.hidden;
      numbers.hidden = !numbers.hidden;
      swap.textContent = numbers.hidden ? '123' : 'ABC';
    },
  }, '123');
  const box = h('div', { className: 'keyboard' }, letters, numbers,
    h('div', { className: 'keys under' }, swap, key(' ', 'Space'),
      h('button', { type: 'button', onclick: () => { box.hidden = true; } }, 'Itago')));
  input.addEventListener('click', () => { box.hidden = false; });
  return box;
}
