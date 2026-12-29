// Pure logica: antwoorden vergelijken en een oefening samenstellen (geen scherm-code).
const Logic = (() => {
  const TYPES = ['spreken', 'typen', 'schrijven'];
  const MAX = 2; // zo vaak juist per type = gekend

  const norm = s => s.normalize('NFC').toLowerCase()
    .replace(/[’‘`´]/g, "'").replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .replace(/\s*'\s*/g, "'").replace(/[.!?,;:…]/g, ' ').replace(/\s+/g, ' ').trim();
  const plain = s => norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // Spraakherkenning geeft getallen vaak als cijfers terug.
  const NUM = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze',
    'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf', 'vingt'];
  const spoken = s => plain(s.replace(/\d+/g, d => NUM[+d] || d)).replace(/-/g, ' ');

  const answers = w => [w.fr, ...(w.alt || [])];
  const ART = /^(l'|(le|la|les|un|une|des|du) )/;

  // -> 'juist' | 'accent' | 'lidwoord' | 'fout'
  function checkTyped(word, input) {
    const all = answers(word);
    if (all.some(a => norm(a) === norm(input))) return 'juist';
    if (all.some(a => plain(a) === plain(input))) return 'accent';
    if (all.some(a => ART.test(plain(a)) && plain(a).replace(ART, '') === plain(input).replace(ART, ''))) return 'lidwoord';
    return 'fout';
  }

  // 'klank' = woorden die hetzelfde klinken; die tellen enkel mee bij spreken.
  const checkSpoken = (word, heard) =>
    heard.some(h => [...answers(word), ...(word.klank || [])].some(a => spoken(a) === spoken(h)));

  // Markeert welke getypte tekens niet in het juiste antwoord passen.
  function diff(input, target) {
    const a = [...input], b = [...target];
    const same = (x, y) => x.toLowerCase().replace('’', "'") === y.toLowerCase().replace('’', "'");
    const L = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
      L[i][j] = same(a[i], b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = []; let i = 0, j = 0;
    while (i < a.length) {
      if (j < b.length && same(a[i], b[j])) { out.push([a[i++], true]); j++; }
      else if (j < b.length && L[i][j + 1] >= L[i + 1][j]) j++;
      else out.push([a[i++], false]);
    }
    return out;
  }

  const key = w => w.nl + '|' + w.fr;
  const level = (p, w, t) => (p[key(w)] || {})[t] || 0;

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Types gemengd per drie; woorden die hij minder goed kent komen vaker aan bod.
  function build(words, progress, n) {
    const out = []; let types = [], pool = [];
    while (out.length < n && words.length) {
      if (!types.length) types = shuffle([...TYPES]);
      if (!pool.length) pool = [...words];
      const type = types.pop();
      const last = out.length ? out[out.length - 1].word : null;
      const weight = w => w === last && pool.length > 1 ? 0 : 1 + 3 * (MAX - level(progress, w, type));
      let r = Math.random() * pool.reduce((s, w) => s + weight(w), 0);
      let i = pool.findIndex(w => (r -= weight(w)) < 0);
      if (i < 0) i = 0;
      out.push({ word: pool.splice(i, 1)[0], type });
    }
    return out;
  }

  function record(progress, w, type, ok) {
    const e = progress[key(w)] || (progress[key(w)] = {});
    e[type] = Math.max(0, Math.min(MAX, (e[type] || 0) + (ok ? 1 : -1)));
  }

  const mastery = (words, p) => !words.length ? 0 : Math.floor(100 *
    words.reduce((s, w) => s + TYPES.reduce((x, t) => x + level(p, w, t), 0), 0) / (words.length * TYPES.length * MAX));

  return { TYPES, checkTyped, checkSpoken, diff, build, record, mastery, key };
})();
if (typeof module !== 'undefined') module.exports = Logic;
