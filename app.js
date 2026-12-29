import { ask, h } from './dom.js';
import { showHome, showItem } from './browse.js';
import { showManage, showEdit, lock } from './manage.js';

const app = document.getElementById('app');
let route = null;
let previous = null;
let turn = 0;
let hiddenAt = null;
let unsaved = null;
const PUT_AWAY = 2 * 60 * 1000;

// While a form is open, `check` says whether it holds changes that are not saved yet.
export function setUnsaved(check) { unsaved = check; }

// Go to a parent screen without piling up history, so the phone's Back button agrees.
export function goBack(parent) {
  if (previous === parent) history.back();
  else location.replace('#' + parent);
}

export async function render() {
  const mine = ++turn;
  const next = location.hash.slice(1) || '/';
  if (next !== route) { previous = route; route = next; }
  unsaved = null;
  document.querySelectorAll('dialog').forEach(d => d.close());

  const [, screen, id, extra] = next.split('/');
  const page = h('main');
  let shown;
  try {
    if (screen === 'manage') shown = await showManage(page);
    else if (screen === 'edit') shown = await showEdit(page, id, extra);
    else {
      lock();
      shown = await (screen === 'item' ? showItem(page, id) : showHome(page));
    }
  } catch (error) {
    console.error(error);
    page.replaceChildren(h('p', { className: 'empty' }, 'Hindi mabuksan ang listahan. Isara ang app at buksan ulit.'));
  }
  if (mine !== turn) return;
  app.replaceChildren(page);
  scrollTo(0, 0);
  shown?.();
}

history.scrollRestoration = 'manual';
addEventListener('hashchange', async () => {
  const next = location.hash.slice(1) || '/';
  if (next === route || !unsaved?.()) return render();
  // Covers both Bumalik and the phone's Back button: stay on the form and ask first.
  history.pushState(null, '', '#' + route);
  if (await ask('Hindi pa na-save. Itapon ang binago?', 'Itapon')) {
    unsaved = null;
    history.back();
  }
});

// Lock the edit screens once the phone has been put away. Short trips, such as to the camera, are fine.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
  const away = hiddenAt !== null && Date.now() - hiddenAt > PUT_AWAY;
  hiddenAt = null;
  if (away && /^\/(manage|edit)/.test(route)) {
    unsaved = null;
    location.replace('#/');
  }
});
render();

navigator.serviceWorker?.register('sw.js').catch(console.error);
