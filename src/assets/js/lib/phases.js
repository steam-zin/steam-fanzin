// "Tijek": the phases of making each issue, from sadrzaj/tijek.json, the oldest first:
//
//   [{ id, number: 3, schoolYear: '2026./2027.', phases: [{ title, text, start, end }] }]
//
// The number and the school year are entered by hand, and don't depend on the issues that are out (journal.js).
// Phases are added one by one, as the work on an issue goes on. `start` and `end` are months ("2026-11");
// a phase without `end` is in progress until it gets one.
//
// A news is linked to a phase by name: `faza: "Broj 3 2026./2027.: Informacijska pismenost"` in vijest.md.
// Used by the website, the editor and the build (Node).

import { issueTitle } from './journal.js';
import { slugify } from './news-file.js';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** "Broj 3 2026./2027." */
export const entryName = (entry) => [issueTitle(entry)?.hr, entry.schoolYear].filter(Boolean).join(' ');
export const phaseName = (entry, phase) => `${entryName(entry)}: ${phase.title?.hr ?? ''}`;
const idOf = (text) => slugify(text, 300);
export const phaseId = (entry, phase) => idOf(phaseName(entry, phase));

/** [{ id, entry, phase }], the newest entry first */
export const allPhases = (timeline) => [...timeline].reverse().flatMap((entry) => (entry.phases ?? []).map((phase) => ({ id: phaseId(entry, phase), entry, phase })));

/** The phase that is written in a news: its id, or its whole name ("Broj 3 2026./2027.: Informacijska pismenost"). */
export const matchPhase = (timeline, value) => (value && allPhases(timeline).find(({ id }) => id === idOf(value))) || null;

/** 'upcoming' | 'active' | 'done' */
export function phaseState(phase, month = new Date().toLocaleDateString('sv-SE').slice(0, 7)) {
  if (phase.start > month) return 'upcoming';
  return phase.end && phase.end < month ? 'done' : 'active';
}

/** "Studeni – prosinac 2026.", "Od studenoga 2026." */
export function phasePeriod({ start, end }, language = 'hr') {
  if (!MONTH.test(start ?? '')) return '';
  const en = language === 'en';
  const locale = en ? 'en-GB' : 'hr-HR';
  const dot = en ? '' : '.';
  const date = (value) => new Date(`${value}-01T12:00`);
  const year = (value) => `${value.slice(0, 4)}${dot}`;
  const month = (value) => date(value).toLocaleDateString(locale, { month: 'long' });
  // With a day in the format, Croatian months come out in the genitive ("studenoga")
  const ofMonth = (value) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' })
    .formatToParts(date(value)).find((part) => part.type === 'month').value;

  let text;
  if (!end) text = `${en ? 'from' : 'od'} ${ofMonth(start)} ${year(start)}`;
  else if (start === end) text = `${month(start)} ${year(start)}`;
  else if (start.slice(0, 4) === end.slice(0, 4)) text = `${month(start)} – ${month(end)} ${year(end)}`;
  else text = `${month(start)} ${year(start)} – ${month(end)} ${year(end)}`;
  return text[0].toUpperCase() + text.slice(1);
}

/** Mistakes in sadrzaj/tijek.json, in plain words. `say(message, place)`: place = where in the file. */
export function checkTimeline(timeline, say) {
  const entries = new Set();
  timeline.forEach((entry, i) => {
    const name = issueTitle(entry)?.hr;
    const where = name ? `tijek "${entryName(entry)}"` : `${i + 1}. tijek`;
    if (!name) say(`${where}: nedostaje broj časopisa.`, `${i}/number`);
    else if (entries.has(idOf(entryName(entry)))) say(`${where} već postoji.`, `${i}/number`);
    entries.add(idOf(entryName(entry)));
    if (!Array.isArray(entry.phases)) { say(`${where}: "phases" mora biti popis u uglatim zagradama [ ].`); return; }

    const names = new Set();
    entry.phases.forEach((phase, n) => {
      const at = `${where}, ${phase.title?.hr ? `faza "${phase.title.hr}"` : `${n + 1}. faza`}`;
      const place = `${i}/phases/${n}`;
      if (!phase.title?.hr) say(`${at}: nedostaje naziv.`, `${place}/title`);
      else if (names.has(idOf(phase.title.hr))) say(`${at} već postoji.`, `${place}/title`);
      names.add(idOf(phase.title?.hr));
      if (!MONTH.test(phase.start ?? '')) say(`${at}: početak ("start") mora biti mjesec, npr. "2026-11".`, `${place}/start`);
      if (phase.end && !MONTH.test(phase.end)) say(`${at}: kraj ("end") mora biti mjesec, npr. "2026-12" (ili ga izostavite dok faza traje).`, `${place}/end`);
      else if (phase.end && phase.end < phase.start) say(`${at}: kraj je prije početka.`, `${place}/end`);
    });
  });
}
