import { normalizeBarcode, validateItem } from './core.js';

async function toDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:${blob.type};base64,${btoa(binary)}`;
}

function toBlob(url) {
  const match = /^data:(image\/[\w.+-]+);base64,(.+)$/.exec(url);
  if (!match) throw new Error('Invalid photo');
  return new Blob([Uint8Array.from(atob(match[2]), c => c.charCodeAt(0))], { type: match[1] });
}

export async function makeBackup(items) {
  const out = [];
  for (const item of items) out.push({ ...item, photo: item.photo ? await toDataUrl(item.photo) : null });
  return JSON.stringify({ app: 'presyo', version: 1, items: out });
}

export async function readBackup(text) {
  const data = JSON.parse(text);
  if (data?.app !== 'presyo' || data.version !== 1 || !Array.isArray(data.items)) throw new Error('Not a backup file');
  return data.items.map(raw => {
    if (validateItem(raw).length || typeof raw.id !== 'string' || !raw.id
      || !raw.prices.every(p => typeof p.label === 'string')) throw new Error('Invalid item');
    return {
      id: raw.id, name: raw.name, category: raw.category, updatedAt: Number(raw.updatedAt) || 0,
      prices: raw.prices.map(({ label, centavos }) => ({ label, centavos })),
      barcode: normalizeBarcode(raw.barcode) ?? '',
      photo: raw.photo ? toBlob(raw.photo) : null,
    };
  });
}
