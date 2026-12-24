// The words of the editor. They are written in the code in Croatian, inside tr('…'); while the site
// is set to English (the flags), the editor is in English too. A new word needs its English here.
// After | is what a word is about, when the same one has two translations; it is never shown.

export const ENGLISH = {
  // The menu
  'Naslovnica': 'Home', 'O projektu': 'About', 'Vijesti': 'News', 'Stranica': 'Page',
  'Nova vijest': 'New article', 'Nastavi „{name}”': 'Continue “{name}”', 'Nastavi vijest bez naslova': 'Continue the untitled article',
  'Izmjene': 'Changes', 'Boje': 'Colours', 'Svi tekstovi': 'All texts',
  'Poništi (Ctrl + Z)': 'Undo (Ctrl + Z)', 'Ponovi (Ctrl + Y)': 'Redo (Ctrl + Y)', 'Računalo': 'Computer', 'Mobitel': 'Phone',
  'Učitaj': 'Load', 'Završi': 'Finish', 'Nastavite rad s drugog računala': 'Continue work from another computer',
  'Spremljeno u ovom pregledniku u {time}': 'Saved in this browser at {time}',
  'Izbornik Editora': 'Editor menu', 'Izbornik (možete ga pomaknuti)': 'Menu (you can move it)',

  // On the page
  'Dodaj': 'Add', 'Uredi': 'Edit', 'Uredi vijest': 'Edit article', 'Zamijeni sliku': 'Replace image', 'Uređivanje': 'Editing',
  'Natrag': 'Back', 'Zatvori': 'Close', 'Ukloni': 'Remove', 'Dodaj sliku': 'Add image',
  'Odaberi sliku': 'Choose an image', 'S računala': 'From computer', 'S mobitela': 'From phone', 'Te slike više nema na stranici.': 'That image is no longer on the site.',
  'Pomakni naprijed': 'Move forward', 'Pomakni natrag': 'Move back', 'Pomakni gore': 'Move up', 'Pomakni dolje': 'Move down',
  'Izgled': 'Layout', 'Promijeni izgled': 'Change layout', 'Novi odjeljak': 'New section',

  // Languages and the translation
  'hrvatski': 'Croatian', 'engleski': 'English', 'Hrvatski': 'Croatian', 'Engleski': 'English',
  'Hrvatska verzija': 'Croatian version', 'Engleska verzija': 'English version', 'Hrvatski tekst': 'Croatian text', 'Engleski prijevod': 'English translation',
  'Prevedi': 'Translate', 'Prevedi automatski': 'Translate automatically',
  'Prevedi na engleski': 'Translate into English', 'Ponovno prevedi na engleski': 'Translate into English again', 'Prevedi na hrvatski': 'Translate into Croatian', 'Ponovno prevedi na hrvatski': 'Translate into Croatian again',
  'Prevodim…': 'Translating…', 'Prevedeno. Pročitajte prijevod i popravite što treba.': 'Translated. Read it and correct what needs correcting.',
  'Prevedeno. Ostalo je kako ste sami napisali: {what}.': 'Translated. What you wrote yourself was left as it is: {what}.', 'Prevedi i to': 'Translate that too',
  'Automatski prijevod trenutačno ne radi. Pokušajte poslije ili prevedite sami.': 'Automatic translation is not working right now. Try again later, or translate it yourself.',

  // Messages
  'Vrati': 'Undo', 'Uklonjeno.': 'Removed.', 'Fotografija je uklonjena.': 'The photo was removed.', 'Odbačeno.': 'Discarded.', 'Učitano.': 'Loaded.',
  'Još ništa niste promijenili.': 'You have not changed anything yet.',
  '„{name}” nije fotografija.': '“{name}” is not a photo.', '„{name}” je prevelik: najviše 25 MB.': '“{name}” is too big: 25 MB at most.',
  'Fotografiju „{name}” nije moguće otvoriti. Spremite je kao JPG ili PNG pa pokušajte ponovno.': 'The photo “{name}” cannot be opened. Save it as JPG or PNG and try again.',
  'U toj datoteci nema izmjena. Odaberite onu koju ste preuzeli iz Editora.': 'There are no changes in that file. Choose the one you downloaded from the Editor.',
  'Vijest u toj datoteci nije ispravna: {what}': 'The article in that file is not valid: {what}',
  'Datoteka nije ispravan ZIP.': 'The file is not a valid ZIP.',
  'Ovaj ZIP nije moguće otvoriti u pregledniku. Raspakirajte ga i učitajte mapu.': 'This ZIP cannot be opened in the browser. Unpack it and load the files.',

  // The list of changes, and the end
  'Vijest „{name}”': 'Article “{name}”', 'bez naslova': 'untitled', ' „{name}”': ' “{name}”', 'prazno': 'empty', 'novo': 'new', 'briše se': 'to be deleted', 'Vijest': 'Article', 'Nema izmjena.': 'No changes.',
  '„{name}” je sada na {to}. mjestu (prije na {from}.)': '“{name}” is now in place {to} (before: {from})', 'Sada je na {to}. mjestu (prije na {from}.)': 'Now in place {to} (before: {from})', 'Pokaži na stranici': 'Show on the page', 'Odbaci': 'Discard', 'Uzmi objavljeno': 'Take the published one', 'Zadrži moje': 'Keep mine',
  'Isto je u međuvremenu promijenjeno i na stranici.': 'The same was changed on the site in the meantime.', 'Promijenjeno je samo oblikovanje.': 'Only the formatting has changed.',
  'Još nedostaje': 'Still missing', 'nedostaje {what}': '{what} is missing', 'prazan tekst': 'empty text',
  'U mapi „Preuzimanja” je datoteka {name}. Pošaljite je osobi koja održava stranicu: izmjene će se vidjeti kad ih objavi.': 'The file {name} is in your Downloads folder. Send it to the person who maintains the site: the changes will be visible once they are published.',
  'Preuzeto. Izmjene su ostale i ovdje jer ih preglednik nije mogao spremiti u povijest.': 'Downloaded. The changes have also stayed here, because the browser could not save them in the history.',
  'Povijest izmjena': 'Past changes', 'Ovo ste završili u ovom pregledniku. Ako ste izgubili datoteku, preuzmite je ponovno.': 'This is what you finished in this browser. If you have lost the file, download it again.', 'Preuzmi': 'Download',
  'Spremljeno u ovom pregledniku.': 'Saved in this browser.',

  // Which part of a picture is seen
  'Odaberi dio slike': 'Choose the part of the picture', 'Povucite kut za manju ili veću fotografiju': 'Drag the corner for a smaller or larger photo', 'Dio slike': 'Part of the picture', 'Dio fotografije': 'Part of the photo', 'Za manji ili veći okvir povucite njegov kut.': 'Drag a corner to make the frame smaller or larger.',
  'Povucite okvir na dio slike koji se vidi u bloku vijesti.': 'Drag the frame to the part of the picture that is shown in the news block.',
  'Povucite okvir na dio fotografije koji se vidi.': 'Drag the frame to the part of the photo that is shown.',

  // A longer text
  'Oblikovanje teksta': 'Text formatting', 'Podebljano (Ctrl + B)': 'Bold (Ctrl + B)', 'Kurziv (Ctrl + I)': 'Italic (Ctrl + I)', 'Poveznica': 'Link', 'Podnaslov': 'Heading', 'Popis': 'List',
  'YouTube video': 'YouTube video', 'Adresa YouTube videa': 'Address of the YouTube video', 'U redu': 'OK',

  // Fields: an issue and its timeline
  'Objavi novi broj': 'Publish a new issue', 'Novi broj': 'New issue', 'Broj časopisa': 'Number of the issue', 'Školska godina': 'School year',
  'Faza': 'Phase', 'Dodaj fazu': 'Add phase', 'Naziv faze': 'Phase name', 'Opis': 'Description', 'Početak': 'Start', 'Kraj': 'End', 'još traje': 'still going on', 'mjesec': 'month', 'godina': 'year',
  'Poveznica za čitanje': 'Link for reading', 'Naslovnica|broj': 'Cover', 'Kad je izašao': 'When it was published', 'Broj stranica': 'Number of pages', 'Naklada': 'Print run',
  'Rad': 'Paper', 'Dodaj rad': 'Add paper', 'Naslov rada': 'Title of the paper', 'Autor': 'Author', 'Ime i prezime': 'Full name', 'Područje': 'Field',
  'S – Znanost': 'S – Science', 'T – Tehnologija': 'T – Technology', 'E – Inženjerstvo': 'E – Engineering', 'A – Umjetnost': 'A – Arts', 'M – Matematika': 'M – Mathematics',
  'Ilustracija': 'Illustration', 'Ilustracije i fotografije': 'Illustrations and photos', 'Dodaj slike': 'Add pictures', 'Dodaj osobu bez slike': 'Add a person without a picture', 'Vrsta': 'Kind', 'Slika': 'Image', 'Razred': 'Class', 'Upišite autora': 'Enter the author',
  'Citat': 'Quote', 'Dodaj citat': 'Add quote', 'Tko je to rekao': 'Who said it', 'Gdje je objavljen': 'Where it was published',

  // Goals, partners, contact, colours
  'Ciljevi': 'Goals', 'Cilj': 'Goal', 'Dodaj cilj': 'Add goal', 'Naslov': 'Title', 'Tekst': 'Text',
  'Partneri': 'Partners', 'Partner': 'Partner', 'Dodaj partnera': 'Add partner', 'Naziv': 'Name', 'Logotip': 'Logo', 'Svaka osoba u svoj red.': 'Each person on a separate line.', 'dr. sc. Ime Prezime': 'dr. sc. Name Surname',
  'Boje i kontakt': 'Colours and contact', 'Glavna boja': 'Main colour', 'Gumbi, poveznice, grafovi i svijetla brda.': 'Buttons, links, charts and light hills.', 'Tamna boja': 'Dark colour', 'Podnožje i tamna brda.': 'Footer and dark hills.',
  'Tirkizna': 'Turquoise', 'Ružičasta': 'Pink', 'oznaka': 'code',
  'Kontakt': 'Contact', 'E-mail adrese': 'E-mail addresses', 'Svaka u svoj red.': 'Each on a separate line.', 'Naziv škole': 'Name of the school', 'Adresa': 'Address', 'Mrežna stranica': 'Website',
  'Mreža': 'Network', 'Društvene mreže': 'Social networks', 'Dodaj mrežu': 'Add network',

  // Fields: a news
  'Naslov vijesti': 'Title of the article', 'Sažetak: jedna do dvije rečenice': 'Summary: one or two sentences', 'Datum': 'Date',
  'Kategorije': 'Categories', 'Kategorija': 'Category', 'Nova kategorija': 'New category', 'Uredi kategoriju': 'Edit category',
  'Boja': 'Colour', 'Druga boja': 'Another colour', 'Ta kategorija već postoji.': 'That category already exists.',
  'Faza časopisa': 'Phase of the journal', 'bez faze': 'no phase', 'Ime autora': 'Name of the author',
  'Naslovna fotografija': 'Cover photo', 'Naslovna fotografija vidi se samo u bloku vijesti.': 'The cover photo is shown only in the news block.', 'Opis fotografije': 'Photo description', 'Fotogalerija': 'Gallery', 'Fotografija': 'Photo', 'Dodaj fotografije': 'Add photos',
  'Dokumenti': 'Documents', 'Dokument': 'Document', 'Dodaj dokument': 'Add document', 'Naziv dokumenta': 'Name of the document',

  // Fields: the sections of "O projektu"
  'Odjeljak': 'Section', 'Dodaj odjeljak': 'Add section', 'Kartica': 'Card', 'Dodaj karticu': 'Add card', 'Korak': 'Step', 'Dodaj korak': 'Add step', 'Naziv koraka': 'Name of the step',
  'Osoba': 'Person', 'Dodaj osobu': 'Add person', 'Uloga': 'Role', 'O osobi': 'About the person', 'Brojka': 'Number', 'Dodaj brojku': 'Add number', 'Broj': 'Number', 'Broj|časopis': 'Issue', 'Što taj broj znači': 'What the number means',
  'Tekst i fotografija': 'Text and photo', 'Fotografija i tekst': 'Photo and text', 'Kartice': 'Cards', 'Osobe': 'People', 'Koraci': 'Steps', 'Brojke': 'Numbers', 'Fotografije': 'Photos',

  // "Svi tekstovi"
  'Naslovi i gumbi': 'Titles and buttons', 'Traži tekst': 'Search the texts', 'Traži tekst…': 'Search the texts…', 'Tekst između ** je podebljan.': 'Text between ** is bold.', '{marks} ostavite: ondje dođe broj.': 'Leave {marks}: a number goes there.',
  'Izbornik': 'Navigation', 'Ukratko o projektu': 'The project in brief', 'Stranica jedne vijesti': 'Page of an article', 'Kategorije vijesti': 'News categories', 'Časopis': 'Journal', 'Tijek': 'Timeline',
  'STEAM područja': 'STEAM fields', 'Citati': 'Quotes', 'Podnožje': 'Footer', 'QR kod': 'QR code', 'Opis za tražilice': 'Description for search engines',
};

let language = 'hr';
export const setLanguage = (code) => { language = code; };

/** For dates and times. */
export const locale = () => (language === 'en' ? 'en-GB' : 'hr-HR');

/** A word in the language of the page; `values` go in the place of {names}. */
export const tr = (text, values = {}) => ((language === 'en' && ENGLISH[text]) || text.split('|')[0]).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? `{${name}}`);

/** For the words that are written by the page itself (tell() in lib/edit.js). */
export const pageWords = () => (language === 'en' ? ENGLISH : {});

// The mistakes found by checkContent() are in Croatian, because the build uses them too
const THINGS = {
  cilj: 'goal', odjeljak: 'section', partner: 'partner', rad: 'paper', ilustracija: 'illustration', osoba: 'person', citat: 'quote', faza: 'phase', kategorija: 'category', broj: 'issue', tijek: 'timeline', 'društvena mreža': 'social network',
  naslov: 'the title', naziv: 'the name', slika: 'the image', fotografija: 'the photo', tekst: 'the text', 'sadržaj kartica': 'the content of the cards', 'sadržaj koraka': 'the content of the steps', 'sadržaj ciljeva': 'the content of the goals',
  osobe: 'people', 'ime osobe': 'the name of the person', brojke: 'numbers', 'broj (podatak)': 'the number', 'školska godina': 'the school year', fotografije: 'photos', 'hrvatski naziv': 'the Croatian name', 'engleski naziv': 'the English name', 'ime autora': 'the name of the author', ime: 'the name',
  naslovnica: 'the cover', 'poveznica za čitanje': 'the link for reading', 'broj časopisa': 'the number of the issue', 'broj stranica': 'the number of pages', naklada: 'the print run',
};
const where = (text) => (text.match(/(?:[^",:]|"[^"]*"(?![^,:]))+/g) ?? [text]).map((part) => part.trim()).map((part) => {
  const [, number, thing, name] = part.match(/^(?:(\d+)\. )?([\p{L} ]+?)(?: "(.*)")?$/u) ?? [];
  return THINGS[thing] ? `${THINGS[thing]}${number ? ` ${number}` : ''}${name ? ` “${name}”` : ''}` : part;
}).join(', ');
const MISTAKES = [
  [/^(.+): nedostaje (.+)\.$/, (_, at, what) => `${where(at)}: ${THINGS[what === 'broj' ? 'broj (podatak)' : what] ?? what} is missing.`],
  [/^"(.+)" nije ispravna e-mail adresa\.$/, (_, email) => `“${email}” is not a valid e-mail address.`],
  [/^(društvena mreža ".*"): treba naziv i adresa koja počinje s (\S+)$/, (_, at, start) => `${where(at)}: it needs a name and an address that starts with ${start}`],
  [/^(.+): poveznica za čitanje mora počinjati s (\S+)$/, (_, at, start) => `${where(at)}: the link for reading must start with ${start}`],
  [/^(.+): (.+) mora biti broj bez navodnika, npr\. (\d+)\.$/, (_, at, what, example) => `${where(at)}: ${THINGS[what] ?? what} must be a number, e.g. ${example}.`],
  [/^(.+) već postoji\.$/, (_, at) => `${where(at)} already exists.`],
  [/^(.+): kraj je prije početka\.$/, (_, at) => `${where(at)}: it ends before it starts.`],
  [/^(.+): datoteka (\S+) ne postoji\.$/, (_, at, file) => `${where(at)}: the file ${file} does not exist.`],
];
export function trMessage(message) {
  if (language !== 'en') return message;
  for (const [pattern, text] of MISTAKES) if (pattern.test(message)) return message.replace(pattern, text);
  return message;
}
