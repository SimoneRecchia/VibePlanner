import { ALL_DAYS, WEEKEND, WORKDAYS } from './types';

export interface QuickHabit {
  title: string;
  days: number[];
  reminder?: string;
}

// Indice = Date.getDay() (0 = domenica).
const WEEKDAYS: string[][] = [
  ['dom', 'domenica', 'sun', 'sunday', 'sundays'],
  ['lun', 'lunedì', 'lunedi', 'mon', 'monday', 'mondays'],
  ['mar', 'martedì', 'martedi', 'tue', 'tuesday', 'tuesdays'],
  ['mer', 'mercoledì', 'mercoledi', 'wed', 'wednesday', 'wednesdays'],
  ['gio', 'giovedì', 'giovedi', 'thu', 'thursday', 'thursdays'],
  ['ven', 'venerdì', 'venerdi', 'fri', 'friday', 'fridays'],
  ['sab', 'sabato', 'sat', 'saturday', 'saturdays'],
];
/** Abbreviazioni che sono anche parole comuni ("get some sun"): valgono solo in un elenco di giorni. */
const AMBIGUOUS = new Set(['sun', 'sat', 'wed']);
// Gruppi di giorni: le frasi più lunghe prima.
const GROUPS: [string, number[]][] = [
  ['tutti i giorni', ALL_DAYS],
  ['ogni giorno', ALL_DAYS],
  ['every day', ALL_DAYS],
  ['giorni feriali', WORKDAYS],
  ['fine settimana', WEEKEND],
  ['everyday', ALL_DAYS],
  ['daily', ALL_DAYS],
  ['feriali', WORKDAYS],
  ['weekdays', WORKDAYS],
  ['lun-ven', WORKDAYS],
  ['mon-fri', WORKDAYS],
  ['weekend', WEEKEND],
  ['weekends', WEEKEND],
];
/** Parole che introducono i giorni e se ne vanno con loro: "ogni lunedì", "nel weekend", "tutti i sabati". */
const DAY_FILLERS = ['tutti i', 'tutte le', 'in the', 'on the', 'at the', 'ogni', 'il', 'la', 'di', 'nel', 'nei', 'every', 'on'];
/** Lo stesso per l'orario: "entro le 23:00", "by 11pm". */
const TIME_FILLERS = ['entro le', 'verso le', 'entro', 'verso', 'ore', 'by', 'around'];
const JOINERS = new Set(['e', 'ed', 'and', '&']);

const TIME = /^(\d{1,2})(?:[:.](\d{2}))?([ap]m)?$/;

/** "21", "21:30", "7.30", "9pm" → "HH:mm". */
function toTime(word: string, suffix?: string): string | undefined {
  const match = TIME.exec(word);
  if (!match) return undefined;
  const half = match[3] ?? suffix;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  if (half) {
    if (hour < 1 || hour > 12) return undefined;
    hour = (hour % 12) + (half === 'pm' ? 12 : 0);
  }
  if (hour > 23 || minute > 59) return undefined;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

const clean = (word: string) =>
  word
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/[.,;:!?]+$/, '');
const weekdayOf = (word: string | undefined) => (word ? WEEKDAYS.findIndex((names) => names.includes(word)) : -1);

/**
 * Capisce un'abitudine scritta al volo: "Leggere 10 pagine alle 21", "Palestra lun mer ven alle 18",
 * "Yoga weekend at 9am". L'orario diventa il promemoria; senza giorni vale per tutti i giorni.
 */
export function parseQuickAdd(text: string): QuickHabit {
  const words = text.trim().split(/\s+/);
  const lower = words.map(clean);
  const days = new Set<number>();
  let reminder: string | undefined;
  const kept: string[] = [];

  /** Toglie dal titolo la parola (o le due parole) che introduceva ciò che è stato appena riconosciuto. */
  const drop = (fillers: string[]) => {
    const tail = ` ${kept.slice(-2).map(clean).join(' ')}`;
    const filler = fillers.find((f) => tail.endsWith(` ${f}`));
    if (filler) kept.length -= filler.split(' ').length;
  };

  for (let i = 0; i < words.length; i++) {
    const word = lower[i];

    if (!reminder) {
      const intro = word === 'alle' || word === 'at' || word === '@';
      const at = intro ? i + 1 : i;
      const suffix = /^[ap]m$/.test(lower[at + 1] ?? '') ? lower[at + 1] : undefined;
      // Un numero da solo ("10 pagine") non è un orario: serve "alle", i due punti oppure am/pm.
      const time = intro || suffix || /:|[ap]m$/.test(lower[at] ?? '') ? toTime(lower[at] ?? '', suffix) : undefined;
      if (time) {
        reminder = time;
        i = at + (suffix ? 1 : 0);
        drop(TIME_FILLERS);
        continue;
      }
    }

    // Giorni: mai nella prima parola, che è sempre l'inizio del titolo.
    if (kept.length) {
      const group = GROUPS.find(([phrase]) => lower.slice(i, i + phrase.split(' ').length).join(' ') === phrase);
      if (group) {
        group[1].forEach((d) => days.add(d));
        i += group[0].split(' ').length - 1;
        drop(DAY_FILLERS);
        continue;
      }
      if (weekdayOf(word) >= 0) {
        // Una fila di giorni: "lun mer ven", "sabato e domenica".
        const run: number[] = [];
        let end = i;
        for (let j = i; j < words.length; j++) {
          const day = weekdayOf(lower[j]);
          if (day >= 0) {
            run.push(day);
            end = j;
          } else if (!JOINERS.has(lower[j]) || weekdayOf(lower[j + 1]) < 0) break;
        }
        if (run.length > 1 || !AMBIGUOUS.has(word)) {
          run.forEach((d) => days.add(d));
          i = end;
          drop(DAY_FILLERS);
          continue;
        }
      }
    }

    kept.push(words[i]);
  }

  const title = kept.join(' ').trim();
  // Se togliendo le parole non resta un titolo, teniamo il testo com'era.
  if (!title) return { title: text.trim(), days: [...ALL_DAYS] };
  return { title, days: days.size ? [...days].sort((a, b) => a - b) : [...ALL_DAYS], reminder };
}
