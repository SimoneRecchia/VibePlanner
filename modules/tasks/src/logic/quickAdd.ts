import { addDaysKey, toDateKey, type DateKey } from '@vibeplanner/core';

import type { Duration, Priority } from './types';

export interface QuickAdd {
  title: string;
  due?: DateKey;
  priority?: Priority;
  duration?: Duration;
}

/** "10m", "45min", "2h", "1,5h" → la taglia più vicina. */
function parseDuration(word: string): Duration | undefined {
  const match = /^(\d+(?:[.,]\d+)?)(m|min|h)$/.exec(word);
  if (!match) return undefined;
  const minutes = Number(match[1].replace(',', '.')) * (match[2] === 'h' ? 60 : 1);
  if (!(minutes > 0)) return undefined;
  if (minutes <= 10) return 'xs';
  if (minutes <= 60) return 's';
  if (minutes <= 180) return 'm';
  if (minutes <= 480) return 'l';
  return 'xl';
}

// Indice = Date.getDay() (0 = domenica).
const WEEKDAYS: string[][] = [
  ['domenica', 'sunday'],
  ['lunedì', 'lunedi', 'monday'],
  ['martedì', 'martedi', 'tuesday'],
  ['mercoledì', 'mercoledi', 'wednesday'],
  ['giovedì', 'giovedi', 'thursday'],
  ['venerdì', 'venerdi', 'friday'],
  ['sabato', 'saturday'],
];
const FILLERS = new Set(['entro', 'per', 'by', 'on', 'il']);

/**
 * Capisce le date scritte al volo: "Chiamare il medico domani", "Relazione entro venerdì 2h !",
 * "Bollo 15/1". Un punto esclamativo isolato (o alla fine) segna la priorità alta, "10m" o "2h"
 * la durata.
 */
export function parseQuickAdd(text: string, now: number): QuickAdd {
  const today = toDateKey(now);
  const words = text.trim().split(/\s+/);
  let due: DateKey | undefined;
  let priority: Priority | undefined;
  let duration: Duration | undefined;
  const kept: string[] = [];

  const drop = () => {
    // Toglie anche la preposizione che introduceva la data ("entro", "per").
    if (kept.length && FILLERS.has(kept[kept.length - 1].toLowerCase())) kept.pop();
  };

  for (let i = 0; i < words.length; i++) {
    let w = words[i];
    if (/^!+$/.test(w)) {
      priority = 3;
      continue;
    }
    if (i === words.length - 1 && w.length > 1 && w.endsWith('!')) {
      priority = 3;
      w = w.replace(/!+$/, '');
    }
    const lower = w.toLowerCase().replace(/[.,;]$/, '');
    if (!duration && kept.length > 0) {
      duration = parseDuration(lower);
      if (duration) continue;
    }
    if (!due) {
      if (lower === 'oggi' || lower === 'today') {
        due = today;
      } else if (lower === 'domani' || lower === 'tomorrow') {
        due = addDaysKey(today, 1);
      } else if (lower === 'dopodomani') {
        due = addDaysKey(today, 2);
      } else {
        const weekday = WEEKDAYS.findIndex((names) => names.includes(lower));
        const inDays = /^(tra|fra|in)$/.test(lower) && /^\d+$/.test(words[i + 1] ?? '') && /^(giorn[oi]|days?)$/i.test(words[i + 2] ?? '');
        const date = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/.exec(lower);
        if (weekday >= 0 && kept.length > 0) {
          const diff = (weekday - new Date(now).getDay() + 7) % 7 || 7;
          due = addDaysKey(today, diff);
        } else if (inDays) {
          due = addDaysKey(today, Number(words[i + 1]));
          i += 2;
        } else if (date) {
          const day = Number(date[1]);
          const month = Number(date[2]);
          let year = date[3] ? Number(date[3].length === 2 ? `20${date[3]}` : date[3]) : new Date(now).getFullYear();
          if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
            const pad = (n: number) => String(n).padStart(2, '0');
            let key = `${year}-${pad(month)}-${pad(day)}`;
            if (!date[3] && key < today) key = `${++year}-${pad(month)}-${pad(day)}`;
            due = key;
          }
        }
      }
      if (due) {
        drop();
        continue;
      }
    }
    kept.push(w);
  }
  const title = kept.join(' ').trim();
  // Se togliendo le parole non resta un titolo, teniamo il testo com'era.
  return title ? { title, due, priority, duration } : { title: text.trim() };
}
