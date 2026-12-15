import { normalizeText } from '@vibeplanner/core';

import type { CategoryId } from './types';

/** La forma usata per confrontare i nomi. */
export const normalize = normalizeText;

/**
 * Parole (o inizi di parola) che fanno riconoscere il reparto, in italiano e in inglese.
 * L'ordine conta: "pizza surgelata" è un surgelato, "latte detergente" non è un latticino.
 */
const RULES: [CategoryId, string][] = [
  ['pharmacy', 'farmac|medicin|tachipirin|aspirin|ibuprofen|paracetamol|cerott|termometr|integrator|vitamin|scirop|collirio|pharmacy|plaster|bandage|painkiller'],
  ['frozen', 'surgelat|gelat|ghiaccio|bastoncini|frozen|ice cream'],
  ['home', 'detersiv|detergent|ammorbident|candeggin|sgrassator|spugn|sacchett|sacchi|pellicola|alluminio|carta igienica|carta forno|scottex|rotolon|tovagliol|fazzolett|lampadin|pile|batterie|anticalcare|brillantante|lavastoviglie|bucato|cleaner|bleach|sponge|bin bags|foil|toilet paper|napkin|tissue|bulb|batteries'],
  ['care', 'shampoo|balsamo|bagnoschiuma|docciaschiuma|sapone|dentifricio|spazzolin|deodorant|rasoi|lamette|crema viso|crema mani|crema solare|assorbenti|cotone|cotton fioc|pannolin|salviett|colluttorio|soap|toothpaste|toothbrush|razor|lotion|diaper|wipes'],
  ['meat', 'carne|pollo|manzo|maiale|vitello|tacchino|salsicc|prosciutt|salame|bresaola|speck|wurstel|hamburger|bistecc|macinat|affettat|mortadella|pancetta|pesce|salmone|merluzz|gamber|cozze|vongole|orata|branzino|meat|chicken|beef|pork|ham|fish|salmon|sausage|turkey|bacon'],
  ['dairy', 'latte|yogurt|burro|formagg|mozzarell|parmigian|grana|ricotta|panna|uova|uovo|mascarpone|stracchino|gorgonzola|scamorza|milk|cheese|butter|eggs?|cream'],
  ['bakery', 'pane|panin|baguette|focacc|grissin|cracker|biscott|torta|cornett|brioche|fette biscottate|piadin|pizza|bread|buns?|cake|cookies?|croissant'],
  ['drinks', 'acqua|vino|birra|succo|succhi|coca|aranciata|bibit|spumante|prosecco|water|wine|beer|juice|soda|cola'],
  ['produce', 'mela|mele|pera|pere|banan|aranc|limon|fragol|uva|pesche|albicocc|ciliegi|insalat|lattuga|rucola|pomodor|zucchin|carot|patat|cipoll|aglio|verdur|frutt|spinac|melanzan|peperon|broccol|cavol|fungh|basilico|prezzemolo|kiwi|anguria|melone|avocado|zucca|finocch|sedano|cetriol|apples?|oranges?|lemons?|tomato|potato|onions?|garlic|salad|lettuce|carrots?|vegetables?|grapes?|berries|mushrooms?'],
  ['pantry', 'pasta|spaghett|penne|fusilli|riso|farina|zucchero|sale|olio|aceto|passata|pelati|sugo|tonno|legumi|fagioli|ceci|lenticchie|cereali|muesli|marmellat|miele|nutella|cioccolat|caffe|te|tisan|spezie|pepe|dado|brodo|patatine|snack|noci|mandorle|mais|piselli|salsa|maionese|ketchup|senape|lievito|rice|flour|sugar|salt|oil|vinegar|beans|cereal|jam|honey|chocolate|coffee|tea|spices?|sauce|nuts|chips'],
];

const COMPILED = RULES.map(([id, words]) => [id, new RegExp(`(^| )(${words})`)] as const);
/** Parole intere, non inizi: "te" non deve prendersi "tegame", "sale" non "salvietta". */
const WHOLE = new Set(['te', 'sale', 'pane', 'pile', 'uva', 'olio', 'pepe', 'riso', 'mela', 'mele', 'pera', 'pere', 'latte', 'vino', 'pasta', 'coca', 'grana', 'panna', 'pesce', 'carne', 'mais', 'tea', 'salt', 'oil', 'ham']);

/** Indovina il reparto dal nome; l'utente può sempre cambiarlo. */
export function guessCategory(name: string): CategoryId {
  const text = normalize(name);
  for (const [id, pattern] of COMPILED) {
    const found = pattern.exec(text);
    if (!found) continue;
    const word = found[2];
    if (!WHOLE.has(word)) return id;
    const after = text[found.index + found[0].length];
    if (after === undefined || after === ' ') return id;
  }
  return 'other';
}
