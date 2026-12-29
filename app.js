import { ask, h } from './dom.js';
import { showFind, showHome, showKind, showKinds } from './browse.js';
import { showItem, showKuwenta, showLine } from './kuwenta.js';
import { showManage, showEdit } from './manage.js';
import { createTrail } from './nav.js';

const app = document.getElementById('app');
let route = null;
const trail = createTrail();
let turn = 0;
let unsaved = null;

// While a form is open, `check` says whether it holds changes that are not saved yet.
export function setUnsaved(check) { unsaved = check; }

// Go to a parent or a replacement screen without piling up history, so the phone's Back button agrees.
export function goBack(parent) {
  if (parent === route) return render();
  const steps = trail.stepsTo(parent);
  if (steps) history.go(-steps);
  else location.replace('#' + parent);
}
export function goTo(next) {
  trail.stepOnto(next);
  location.hash = '#' + next;
}
export const cameFrom = () => trail.from();

export async function render() {
  const mine = ++turn;
  const next = location.hash.slice(1) || '/';
  route = next;
  trail.visit(next);
  unsaved = null;
  document.querySelectorAll('dialog').forEach(d => d.close());

  const [, screen, id, extra] = next.split('/');
  const page = h('main');
  let shown;
  try {
    if (screen === 'manage') shown = await showManage(page);
    else if (screen === 'edit') shown = await showEdit(page, id, extra);
    else {
      shown = await (screen === 'item' ? showItem(page, id)
        : screen === 'uri' ? (id ? showKind(page, id) : showKinds(page))
        : screen === 'kuwenta' ? showKuwenta(page)
        : screen === 'linya' ? showLine(page, id)
        : screen === 'hanap' ? showFind(page) : showHome(page));
    }
  } catch (error) {
    console.error(error);
    page.replaceChildren(h('p', { className: 'empty' }, 'Could not open the list. Close the app and open it again.'));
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
  if (await ask('Changes are not saved. Discard them?', 'Discard')) {
    unsaved = null;
    history.back();
  }
});

render();

navigator.serviceWorker?.register('sw.js').catch(console.error);
