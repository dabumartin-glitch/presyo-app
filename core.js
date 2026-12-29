export const CATEGORIES = [
  { id: 'inumin', label: 'Drinks', icon: '🥤' },
  { id: 'meryenda', label: 'Snacks', icon: '🍪' },
  { id: 'delata', label: 'Canned Goods', icon: '🥫' },
  { id: 'noodles', label: 'Noodles', icon: '🍜' },
  { id: 'lutuin', label: 'Cooking Needs', icon: '🍚' },
  { id: 'sabon', label: 'Bath Soap', icon: '🧼' },
  { id: 'yosi', label: 'Cigarettes & Liquor', icon: '🚬' },
  { id: 'laundry', label: 'Laundry/Dishwashing', icon: '👕', wide: true },
  { id: 'load', label: 'Load', icon: '📱' },
  { id: 'iba', label: 'Others', icon: '📦' },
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
  if (typeof draft?.name !== 'string' || !draft.name.trim()) errors.push('Enter the item name.');
  if (!CATEGORIES.some(c => c.id === draft?.category)) errors.push('Choose a category.');
  if (!Array.isArray(draft?.prices) || !draft.prices.length || !draft.prices.every(p => isPrice(p?.centavos)))
    errors.push('Enter a correct price. Example: 25 or 12.50');
  if (draft?.barcode && !normalizeBarcode(draft.barcode)) errors.push('The barcode is not valid. Scan it again or clear it.');
  return errors;
}
