/** Unità in cui si conta una scorta. */
export type UnitKind =
  | 'tablet'
  | 'capsule'
  | 'sachet'
  | 'vial'
  | 'syringe'
  | 'pen'
  | 'patch'
  | 'suppository'
  | 'ovule'
  | 'lozenge'
  | 'granule'
  | 'dose'
  | 'drop'
  | 'ml'
  | 'pack'
  | 'piece';

export const UNIT_KINDS: UnitKind[] = [
  'tablet',
  'capsule',
  'sachet',
  'drop',
  'ml',
  'dose',
  'vial',
  'syringe',
  'pen',
  'patch',
  'suppository',
  'ovule',
  'lozenge',
  'granule',
  'pack',
  'piece',
];

export interface PackageInfo {
  /** Unità contenute nella confezione integra. */
  units: number;
  unit: UnitKind;
}

/** Parole che indicano l'unità nelle descrizioni AIFA. Prima le più specifiche. */
const WORDS: [string, UnitKind][] = [
  ['COMPRESS[AE]|CPR|TAVOLETT[AE]|CONFETT[OI]|TABLETS?', 'tablet'],
  ['CAPSUL[AE]|CAPSULES|CPS|PERLE|SOFTGELS?', 'capsule'],
  ['BUSTIN[AE]|BUST[AE]|STICK(?:\\s?PACK)?S?|SACHETS?', 'sachet'],
  ['SUPPOST[AE]', 'suppository'],
  ['OVUL[IO]', 'ovule'],
  ['CEROTT[IO]', 'patch'],
  ['PASTIGLI[AE]|PASTICCH[AE]|GOMM[AE]|PASTILL[AE]', 'lozenge'],
  ['GRANULI|GLOBULI', 'granule'],
  ['EROGAZION[EI]|DOS[EI]|SPRUZZ[IO]|INALAZION[EI]|PUFFS?', 'dose'],
  ['SIRINGH?[AE]', 'syringe'],
  ['PENN[AE]', 'pen'],
  ['FIAL[AE]|FIALOID[EI]|FLACONCIN[IO]|CONTENITOR[EI]\\s+MONODOSE|MONODOSE', 'vial'],
];

const CONTAINERS = 'BLISTER|FLACON[EI]|CONTENITOR[EI]|INALATOR[EI]|CARTUCC(?:IA|E)|ASTUCC(?:IO|I)|TUB[IO]|BOMBOLETT[AE]|NEBULIZZATOR[EI]|DISPENSER|PENN[AE]';

const NUM = '(\\d{1,4})';
const TIMES = '\\s*[Xx×]\\s*';

const MATCHERS = WORDS.map(([words, unit]) => ({
  unit,
  // "28 COMPRESSE", "28X1 COMPRESSE", "56 (4X14) COMPRESSE", "98 (UD) COMPRESSE"
  count: new RegExp(`(?<![\\d.,/])${NUM}(?:${TIMES}${NUM})?\\s*(?:\\([^)]{0,14}\\)\\s*)?(?:${words})(?![A-Z])`, 'g'),
  // "(20X1) CAPSULE"
  grouped: new RegExp(`\\(\\s*${NUM}${TIMES}${NUM}\\s*\\)\\s*(?:${words})(?![A-Z])`),
  // "2 BLISTER DA 14 COMPRESSE", "1 CONTENITORE SOTTO PRESSIONE DA 120 EROGAZIONI"
  packed: new RegExp(`(?<![\\d.,/])${NUM}\\s+(?:${CONTAINERS})\\b[^+;]{0,60}?\\bDA\\s+${NUM}\\s*(?:${words})(?![A-Z])`),
}));

const LIQUID_FORM = /ORALE|SCIROPPO|GOCCE|ELISIR/;
const VOLUME = new RegExp(`(?:(?<![\\d.,/])${NUM}\\s+)?(?:FLACON[EI]|BOTTIGLI[AE]|CONTENITOR[EI])\\b[^+;]{0,90}?(?<![\\d.,/])(\\d{1,4})(?:[.,](\\d))?\\s*ML\\b`);

/**
 * Ricava quante unità contiene una confezione dalla descrizione AIFA
 * (es. "20 MG COMPRESSE- 28 COMPRESSE IN BLISTER" → 28 compresse).
 * Quando il contenuto non si conta a pezzi (creme, colliri…) vale una confezione.
 */
export function parsePackage(description: string, form = ''): PackageInfo {
  const text = description.toUpperCase().replace(/\s+/g, ' ');
  const kind = form.toUpperCase();

  let best: PackageInfo | undefined;
  for (const m of MATCHERS) {
    const packed = m.packed.exec(text);
    if (packed) {
      const units = Number(packed[1]) * Number(packed[2]);
      if (units > 0) {
        best = { units, unit: m.unit };
        break;
      }
    }
    m.count.lastIndex = 0;
    const hit = m.count.exec(text) ?? m.grouped.exec(text);
    if (hit) {
      const units = Number(hit[1]) * (hit[2] ? Number(hit[2]) : 1);
      if (units > 0) {
        best = { units, unit: m.unit };
        break;
      }
    }
  }
  if (best && best.units <= 5000) return best;

  if (LIQUID_FORM.test(kind) || LIQUID_FORM.test(text)) {
    const v = VOLUME.exec(text);
    if (v) {
      const ml = Math.round((v[1] ? Number(v[1]) : 1) * Number(`${v[2]}.${v[3] ?? 0}`));
      if (ml > 0 && ml <= 5000) return { units: ml, unit: 'ml' };
    }
  }
  return { units: 1, unit: 'pack' };
}
