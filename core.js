export const CATEGORIES = [
  { id: 'inumin', label: 'Inumin', icon: '🥤' },
  { id: 'meryenda', label: 'Meryenda', icon: '🍪' },
  { id: 'delata', label: 'De lata', icon: '🥫' },
  { id: 'noodles', label: 'Noodles', icon: '🍜' },
  { id: 'lutuin', label: 'Lutuin', icon: '🍚' },
  { id: 'sabon', label: 'Sabon pang tao', icon: '🧼' },
  { id: 'yosi', label: 'Yosi/Alak', icon: '🚬' },
  { id: 'laundry', label: 'Panlaba/Dishwashing', icon: '👕', wide: true },
  { id: 'load', label: 'Load', icon: '📱' },
  { id: 'iba', label: 'Iba pa', icon: '📦' },
];

const MAX_CENTAVOS = 99999999;
const isPrice = c => Number.isInteger(c) && c > 0 && c <= MAX_CENTAVOS;

export function parsePrice(text) {
  const clean = String(text).trim().replace(/^₱\s*/, '');
  if (!/^(\d+|\d{1,3}(,\d{3})+)?(\.\d{1,2})?$/.test(clean)) return null;
  const centavos = Math.round(Number(clean.replaceAll(',', '')) * 100);
  return isPrice(centavos) ? centavos : null;
}

export function formatPrice(centavos) {
  const digits = centavos % 100 ? 2 : 0;
  return '₱' + (centavos / 100).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function searchItems(items, query, category) {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return items
    .filter(i => (!category || i.category === category) && words.every(w => plain(i.name).includes(w)))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// A search that finds nothing in the chosen category looks through everything instead.
export function findItems(items, query, category) {
  const found = searchItems(items, query, category);
  if (found.length || !category || !query.trim()) return { found, category };
  const all = searchItems(items, query, null);
  return all.length ? { found: all, category: null } : { found, category };
}

export function normalizeBarcode(text) {
  const code = String(text ?? '').replace(/\s/g, '');
  if (!/^[0-9A-Za-z-]{4,40}$/.test(code)) return null;
  // A 12-digit code is the same product as its 13-digit form with a leading zero.
  return /^\d{12}$/.test(code) ? '0' + code : code;
}

export function findByBarcode(items, text) {
  const code = normalizeBarcode(text);
  return code ? items.find(i => i.barcode === code) : undefined;
}

export function validateItem(draft) {
  const errors = [];
  if (typeof draft?.name !== 'string' || !draft.name.trim()) errors.push('Ilagay ang pangalan ng paninda.');
  if (!CATEGORIES.some(c => c.id === draft?.category)) errors.push('Pumili ng uri ng paninda.');
  if (!Array.isArray(draft?.prices) || !draft.prices.length || !draft.prices.every(p => isPrice(p?.centavos)))
    errors.push('Ilagay ang tamang presyo. Halimbawa: 25 o 12.50');
  if (draft?.barcode && !normalizeBarcode(draft.barcode)) errors.push('Mali ang barcode. I-scan ulit o burahin.');
  return errors;
}
