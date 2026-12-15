/** Minuscole, senza accenti né punteggiatura: la forma per confrontare nomi scritti a mano. */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * "latte, 2 pane, uova x6" → tre voci con la loro quantità.
 * Un numero attaccato a un'unità ("pasta 500g", "acqua 1.5l") fa parte del nome.
 */
export function parseNamedQuantities(text: string): { name: string; qty: number }[] {
  const out: { name: string; qty: number }[] = [];
  for (const part of text.split(/[,;\n]+/)) {
    let name = part.trim().replace(/\s+/g, ' ');
    if (!name) continue;
    let qty = 1;
    const leading = /^(\d{1,2})\s*x?\s+(.+)$/i.exec(name);
    const trailing = /^(.+?)\s+x?\s*(\d{1,2})$/i.exec(name) ?? /^(.+?)\s*x(\d{1,2})$/i.exec(name);
    if (leading) {
      qty = Number(leading[1]);
      name = leading[2];
    } else if (trailing) {
      qty = Number(trailing[2]);
      name = trailing[1];
    }
    out.push({ name: capitalize(name.trim()), qty: Math.max(1, qty) });
  }
  return out;
}
