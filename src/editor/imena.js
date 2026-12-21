// Names that stay Croatian in an English text: institutions, the journal, and titles of papers, books, exhibitions…
// A name is found in any case ("na Fakultetu strojarstva i brodogradnje") and written as it is called.

/** The school and the partners are added by the editor. */
const INSTITUTIONS = [
  'Ministarstvo znanosti, obrazovanja i mladih', 'Ministarstvo znanosti i obrazovanja',
  'Agencija za odgoj i obrazovanje', 'Agencija za strukovno obrazovanje i obrazovanje odraslih', 'Agencija za mobilnost i programe Europske unije',
  'Nacionalni centar za vanjsko vrednovanje obrazovanja', 'Regionalni centar kompetentnosti Ruđera Boškovića', 'Regionalni centar kompetentnosti',
  'Hrvatska akademija znanosti i umjetnosti', 'Hrvatska zajednica tehničke kulture', 'Zagrebačka zajednica tehničke kulture',
  'Hrvatsko matematičko društvo', 'Hrvatsko fizikalno društvo', 'Hrvatski savez informatičara',
  'Institut Ruđer Bošković', 'Institut za fiziku', 'Državni hidrometeorološki zavod',
  'Hrvatski prirodoslovni muzej', 'Tehnički muzej Nikola Tesla', 'Muzej suvremene umjetnosti',
  'Nacionalna i sveučilišna knjižnica', 'Knjižnice grada Zagreba', 'Zvjezdarnica Zagreb',
  'Sveučilište u Zagrebu', 'Sveučilište u Splitu', 'Sveučilište u Rijeci', 'Sveučilište u Zadru', 'Sveučilište Sjever',
  'Sveučilište Josipa Jurja Strossmayera u Osijeku', 'Hrvatsko katoličko sveučilište', 'Tehničko veleučilište u Zagrebu',
  'Fakultet elektrotehnike i računarstva', 'Fakultet strojarstva i brodogradnje', 'Fakultet kemijskog inženjerstva i tehnologije',
  'Fakultet organizacije i informatike', 'Fakultet prometnih znanosti', 'Fakultet političkih znanosti', 'Fakultet hrvatskih studija',
  'Fakultet elektrotehnike, strojarstva i brodogradnje', 'Fakultet elektrotehnike, računarstva i informacijskih tehnologija',
  'Akademija likovnih umjetnosti', 'Akademija dramske umjetnosti', 'Muzička akademija', 'Hrvatski studiji',
];
const SHORT = 'PMF|FER|FSB|FFZG|FKIT|FOI|FPZ|FESB|FERIT|TVZ|ALU|ADU|HAZU|AZOO|ASOO|AMPEU|NCVVO|MZOM|MZO|HZTK|ZZTK|HMD|HFD|HSIN|IRB|DHMZ|NSK|KGZ|CARNET|SRCE|TSRB';
const WORKS = 'rad(?:a|u|om|ovi|ova|ove|ovima)?|član(?:ak|ka|ku|kom|ci|aka|ke|cima)|knjig\\p{L}{1,3}|roman\\p{L}{0,3}|zbirk\\p{L}{1,3}|priručnik\\p{L}{0,3}|časopis\\p{L}{0,3}|film\\p{L}{0,4}|izložb\\p{L}{1,3}|predstav\\p{L}{1,3}|pjesm\\p{L}{1,3}|projekt\\p{L}{0,3}|udrug\\p{L}{1,3}|zaklad\\p{L}{1,3}';
const PROPER = '(?:\\s+\\p{Lu}\\p{L}+)+';                   // "Ivana Gundulića"

const words = (pattern, flags = 'gu') => new RegExp(`(?<!\\p{L})(?:${pattern})(?!\\p{L})`, flags);
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** "Tehnička škola" → also "Tehničke škole", "Tehničkoj školi"… */
const inAnyCase = (name) => words(name.split(' ').map((word) => {
  const [, letters, mark] = word.match(/^(.*?)([,.]?)$/);
  if (letters.length <= 3) return escape(word);
  const stem = /[^aeiou]ar$/.test(letters) ? `${escape(letters.slice(0, -2))}a?r` : escape(letters.replace(/[aeiou]$/, ''));
  return `${stem}\\p{L}{0,3}${escape(mark)}`;
}).join('\\s+'), 'giu');

/** [pattern, how it is called] for names that follow a rule. */
const RULES = [
  [words('STEAM fanzin(?:a|u|om)?'), () => 'STEAM fanzin'],
  [/Ruđerov prozor u budućnost/g, ([name]) => name],
  [/\{\w+\}/g, ([mark]) => mark],
  [words(`(${SHORT})(?:-(?:a|u|om|ov\\p{L}{1,3}))?`), ([, name]) => name],
  // "Ekonomskog fakulteta", "Matematičkom odsjeku"
  [words('(\\p{Lu}[\\p{L}-]*k)(?:i|og|oga|om|ome|omu|im)\\s+(fakultet|odsjek|muzej|zavod|institut)(?:a|u|om|em)?'), ([, first, second]) => `${first}i ${second}`],
  // "Osnovne škole Ivana Gundulića", "XV. gimnaziji", "Gimnaziji Lucijana Vranjanina"
  [words(`(\\p{Lu}\\p{L}+?)(?:a|e|oj|u|om)\\s+škol(?:a|e|i|u|om)(${PROPER})`), ([, first, rest]) => `${first}a škola${rest}`],
  [words('([IVX]+\\.)\\s+gimnazij(?:a|e|i|u|om)'), ([, number]) => `${number} gimnazija`],
  [words(`Gimnazij(?:a|e|i|u|om)(${PROPER})`), ([, rest]) => `Gimnazija${rest}`],
  // „Mreža iza mreže” after the word članak, knjiga, izložba…
  [new RegExp(`(?<=(?<!\\p{L})(?:${WORKS})(?:\\s+(?:pod\\s+)?(?:nazivom|naslovom|naslova|naziva))?\\s+[„“"»])[^„“”"»«]+(?=[”“"«])`, 'giu'), ([title]) => title],
];

/** Where the names are in a text: [[start, end, how it is written in the translation]]. */
export function namesIn(text, { titles = [], institutions = [] }) {
  const found = [];
  const add = (start, end, name) => { if (!found.some(([from, to]) => start < to && end > from)) found.push([start, end, name]); };

  for (const title of [...titles].sort((a, b) => b.length - a.length)) {
    for (let at = text.indexOf(title); at >= 0; at = text.indexOf(title, at + 1)) {
      const end = at + title.length;
      // A short title can also be ordinary words: there it has to be in quotation marks or in a list of papers
      const alone = /[„“"»(]\s*$/.test(text.slice(0, at)) || /^\s*(?:[”“"«)]|[—–-]\s|$)/.test(text.slice(end));
      if (title.split(' ').length > 2 || alone) add(at, end, title);
    }
  }
  // "Filozofski fakultet Sveučilišta u Zagrebu" is often only "Filozofski fakultet"
  const all = [...institutions, ...institutions.map((name) => name.replace(/ Sveučilišta u \p{Lu}\p{L}+$/u, '')), ...INSTITUTIONS];
  const rules = [...new Set(all)].sort((a, b) => b.length - a.length).map((name) => [inAnyCase(name), () => name]);
  for (const [pattern, nameOf] of [...rules, ...RULES]) for (const match of text.matchAll(pattern)) add(match.index, match.index + match[0].length, nameOf(match));
  return found.sort((a, b) => a[0] - b[0]);
}
