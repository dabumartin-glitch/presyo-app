// Remembers the screens under the current one, so Bumalik and the phone's Back button agree.
export function createTrail() {
  const trail = [];
  let replacing = false;
  return {
    from: () => trail.at(-2) ?? null,
    visit(route) {
      if (replacing) trail.pop();
      replacing = false;
      if (route === trail.at(-1)) return;
      if (route === trail.at(-2)) trail.pop();
      else trail.push(route);
    },
    // Says how to reach a parent screen without piling up history.
    leaveTo(parent) {
      if (trail.at(-2) === parent) return 'back';
      replacing = true;
      return 'replace';
    },
  };
}
