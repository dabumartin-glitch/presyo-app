// Text is always added as text, never as HTML, so item names cannot break the page.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key in el) el[key] = value;
    else el.setAttribute(key, value);
  }
  el.append(...children.flat().filter(c => c != null));
  return el;
}

function openDialog(message, buttons) {
  return new Promise(resolve => {
    const box = h('dialog', {}, h('p', {}, message));
    for (const { label, value, className = '' } of buttons)
      box.append(h('button', { type: 'button', className, onclick: () => box.close(value) }, label));
    box.onclose = () => { box.remove(); resolve(box.returnValue === 'yes'); };
    document.body.append(box);
    box.showModal();
  });
}

export const say = message => openDialog(message, [{ label: 'OK', value: 'ok' }]);
export const ask = (message, yes, className = 'danger') => openDialog(message, [
  { label: 'Cancel', value: 'no' },
  { label: yes, value: 'yes', className },
]);
