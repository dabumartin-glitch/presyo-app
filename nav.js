// Remembers the screens under the current one, so Bumalik and the phone's Back button agree.
export function createTrail() {
  const trail = [];
  let leaving = null;
  return {
    from: () => trail.at(-2) ?? null,
    visit(route) {
      const planned = leaving?.route === route ? leaving : null;
      leaving = null;
      if (planned) trail.length = planned.keep;
      else if (route === trail.at(-2)) trail.length -= 2;
      if (route !== trail.at(-1)) trail.push(route);
    },
    // Call before opening a screen that may also be the previous one, so it is not taken for going back.
    stepOnto(route) { leaving = { route, keep: trail.length }; },
    // How many steps back a screen is. 0 means it is not in the history, so it takes the current one's place.
    stepsTo(route) {
      const top = trail.length - 1;
      const at = trail.slice(0, top).lastIndexOf(route);
      leaving = { route, keep: at < 0 ? top : at };
      return at < 0 ? 0 : top - at;
    },
  };
}
