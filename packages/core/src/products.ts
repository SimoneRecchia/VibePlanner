import type { ProductInfo } from './types';

const OFF_API = 'https://world.openfoodfacts.org/api/v2/product';
const TIMEOUT_MS = 12_000;

interface OffBody {
  status?: number;
  product?: { product_name?: string; product_name_it?: string; brands?: string; quantity?: string };
}

/** Legge un prodotto da Open Food Facts. `undefined` = non trovato; lancia un errore se la rete manca. */
export async function fetchProduct(code: string, fetchImpl: typeof fetch = fetch): Promise<ProductInfo | undefined> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(`${OFF_API}/${encodeURIComponent(code)}.json?fields=product_name,product_name_it,brands,quantity`, {
      headers: { 'User-Agent': 'VibePlanner/0.2 (app)' },
      signal: abort.signal,
    });
    if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as OffBody;
    const name = (body.product?.product_name_it || body.product?.product_name)?.trim();
    if (body.status !== 1 || !name) return undefined;
    return {
      code,
      name,
      brand: body.product?.brands?.split(',')[0]?.trim() || undefined,
      quantity: body.product?.quantity?.trim() || undefined,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Solo cifre, 8–14: i codici a barre dei prodotti (EAN/UPC/GTIN). */
export function isProductCode(code: string): boolean {
  return /^\d{8,14}$/.test(code.trim());
}
