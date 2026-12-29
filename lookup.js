// Product names and photos come from the free Open Food Facts databases. Only the barcode is sent.
const SOURCE = 'https://world.openfoodfacts.org/api/v2/product/';
const WAIT = 8000;

const letters = s => s.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();

export function productName({ brands, product_name, quantity }) {
  let name = (product_name ?? '').replace(/\(\w\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!name) return '';
  if (name === name.toLowerCase()) name = name.replace(/(^|[\s(])\p{L}/gu, c => c.toUpperCase());
  const brand = (brands ?? '').split(',')[0].trim();
  if (brand && !letters(name).includes(letters(brand))) name = `${brand} ${name}`;
  const size = (quantity ?? '').trim();
  if (/\d\s*(g|kg|ml|l|oz|pcs?)\b/i.test(size) && !letters(name).includes(letters(size))) name += ` ${size}`;
  return name.slice(0, 80).trim();
}

async function load(get, url, tries = 2) {
  try {
    const answer = await get(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(WAIT) });
    if (answer.status < 500 || tries === 1) return answer;
  } catch (error) {
    if (tries === 1) throw error;
  }
  return load(get, url, tries - 1);
}

// Resolves to null when the product is not in the database, and throws when it cannot be reached.
export async function lookupProduct(code, get = (...args) => fetch(...args)) {
  const answer = await load(get, `${SOURCE}${encodeURIComponent(code)}?product_type=all&fields=product_name,brands,quantity,image_front_url`);
  if (answer.status === 404) return null;
  if (!answer.ok) throw new Error('Lookup failed: ' + answer.status);
  const { product } = await answer.json();
  if (!product) return null;
  let photo = null;
  try {
    if (product.image_front_url) {
      const image = await load(get, product.image_front_url);
      if (image.ok) photo = await image.blob();
    }
  } catch { /* The name is still useful without the photo. */ }
  const name = productName(product);
  return name || photo ? { name, photo } : null;
}
