// The running total for one customer: a list of { id, name, label, centavos, qty }, newest first.
export const MAX_QTY = 999;

const same = (a, b) => a.id === b.id && a.label === b.label && a.centavos === b.centavos;

export function addLine(lines, line, qty) {
  const before = lines.find(l => same(l, line));
  const { id, name, label, centavos } = line;
  return [{ id, name, label, centavos, qty: Math.min(MAX_QTY, (before?.qty ?? 0) + qty) }, ...lines.filter(l => l !== before)];
}

export const setQty = (lines, index, qty) =>
  lines.map((l, i) => i === index ? { ...l, qty } : l).filter(l => l.qty > 0);

export const totalOf = lines => lines.reduce((sum, l) => sum + l.centavos * l.qty, 0);
