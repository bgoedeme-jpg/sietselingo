const app = document.getElementById('app');
const STORE = 'sietselingo';
const LABEL = { spreken: 'Zeg het in het Frans', typen: 'Typ het in het Frans', schrijven: 'Schrijf het in schrijfletters' };
const HELP = {
  spreken: 'Lees het kaartje en zeg het in het Frans, met het lidwoord erbij (le, la, un, une). De app luistert of het klopt.',
  typen: 'Let op het lidwoord, de accenten en de streepjes. Hoofdletters en leestekens tellen niet mee.',
  schrijven: 'Schrijf met je vinger of een pen. Let op: de app kan jouw tekst niet lezen. Straks kijk je zelf na of het juist is.'
};
const ACCENTS = ['é', 'è', 'ê', 'ë', 'à', 'â', 'ç', 'î', 'ï', 'ô', 'û', 'ù', 'œ', "'"];

let modules = [], session = null, cleanup = null;
let store = { progress: {}, stars: 0, streak: 0, lastDay: '', freezes: 0, days: {}, off: [], length: 15 };
try { store = Object.assign(store, JSON.parse(localStorage.getItem(STORE))); } catch { /* begin opnieuw */ }
const save = () => localStorage.setItem(STORE, JSON.stringify(store));

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && !['form', 'autocorrect'].includes(k)) el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter(x => x != null && x !== false));
  return el;
}
function show(...els) {
  if (cleanup) { cleanup(); cleanup = null; }
  app.replaceChildren(...els);
  scrollTo(0, 0);
}

/* ---------- Streak ---------- */
const days = n => n === 1 ? '1 dag' : `${n} dagen`;
function flame(lit) {
  const el = h('span', { className: 'flame' + (lit ? ' lit' : ''), 'aria-hidden': 'true' });
  el.innerHTML = '<svg viewBox="0 0 64 80"><path class="out" d="M34 2c3 13-4 19-11 27-3-3-4-7-4-11C10 27 4 37 4 49c0 17 12 29 28 29s28-12 28-29C60 29 46 19 34 2Z"/><path class="in" d="M33 38c1 8-13 12-13 24 0 7 5 12 12 12s12-5 12-12c0-10-8-14-11-24Z"/></svg>';
  return el;
}
const weekRow = () => h('ol', { className: 'week' }, Logic.week(store, new Date()).map(d =>
  h('li', { className: d.state + (d.today ? ' today' : '') }, d.name,
    h('span', { role: 'img', 'aria-label': { ok: 'geoefend', freeze: 'streak freeze gebruikt' }[d.state] || 'niet geoefend' },
      { ok: '✓', freeze: '❄\uFE0E' }[d.state] || ''))));
function streakPanel() {
  const now = new Date();
  Logic.settleStreak(store, now); save();
  const done = store.streak > 0 && store.lastDay === Logic.dayStr(now);
  const saved = store.days[Logic.dayStr(Logic.addDays(now, -1))] === 'freeze';
  const text = done ? 'Vandaag geoefend. Tot morgen!'
    : !store.streak ? 'Werk een oefening af en start je streak!'
    : saved ? 'Je streak freeze heeft je reeks gered! Oefen vandaag om ze te houden.'
    : 'Werk vandaag een oefening af om je streak te houden.';
  return h('div', { className: 'streak' }, flame(done),
    h('div', {}, h('p', { className: 'count' }, h('b', {}, String(store.streak)), store.streak === 1 ? ' dag op rij' : ' dagen op rij'), h('p', {}, text)),
    weekRow(),
    h('p', { className: 'freezes' }, store.freezes
      ? `❄\uFE0E ${store.freezes} streak freeze${store.freezes > 1 ? 's' : ''} klaar voor als je een dag mist`
      : '❄\uFE0E Per 7 dagen op rij verdien je een streak freeze'));
}
function celebrate({ streak, earned, milestone }, then) {
  const colors = ['#1f3fd1', '#ffcb3d', '#f2622e', '#0b6b46'];
  const confetti = milestone ? h('div', { className: 'confetti', 'aria-hidden': 'true' }, Array.from({ length: 40 }, (_, i) =>
    h('i', { style: `left:${Math.random() * 100}%;background:${colors[i % 4]};animation-delay:${Math.random() * 1.5}s` }))) : null;
  const go = h('button', { className: 'btn big', onclick: then }, 'Verder');
  show(h('section', { className: 'party' }, confetti, flame(true),
    h('h1', {}, h('b', {}, String(streak)), streak === 1 ? 'dag op rij!' : 'dagen op rij!'),
    milestone ? h('p', { className: 'score' }, h('b', {}, 'Mijlpaal gehaald!')) : null,
    weekRow(),
    earned ? h('p', {}, '❄\uFE0E Je hebt een streak freeze verdiend. Die redt je reeks als je een dag mist.') : null,
    h('p', {}, `Nog ${days(Logic.nextMilestone(streak) - streak)} tot de mijlpaal van ${Logic.nextMilestone(streak)} dagen.`),
    go));
  go.focus({ preventScroll: true });
}
// De app blijft vaak open staan: 's morgens moet het vlammetje weer grijs zijn.
document.addEventListener('visibilitychange', () => { if (!document.hidden && !session && modules.length) home(); });

/* ---------- Franse stem ---------- */
function say(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'fr-FR';
  const v = speechSynthesis.getVoices().find(v => /^fr/i.test(v.lang));
  if (v) u.voice = v;
  u.rate = 0.85;
  speechSynthesis.speak(u);
}
if ('speechSynthesis' in window) speechSynthesis.getVoices();

/* ---------- Startscherm ---------- */
const helpPanel = () => h('details', { className: 'help' }, h('summary', {}, 'Hoe werkt het?'),
  h('p', {}, 'Je ziet een kaartje in het Nederlands en geeft het Franse antwoord. Dat doe je op drie manieren, door elkaar:'),
  h('ul', {},
    h('li', {}, h('b', {}, 'Spreken: '), 'de app luistert naar wat je zegt. Vraagt de tablet of de app de microfoon mag gebruiken? Kies dan “Toestaan”. Hoort de app je verkeerd, tik dan op “Ik had het juist”.'),
    h('li', {}, h('b', {}, 'Typen: '), 'de app kijkt je antwoord na, ook het lidwoord en de accenten.'),
    h('li', {}, h('b', {}, 'Schrijven: '), 'de app kan jouw tekst niet lezen. Je vergelijkt zelf met het voorbeeld en zegt eerlijk of het juist was.')),
  h('p', {}, 'Een fout is niet erg: dat woordje komt later in de oefening terug. Een woordje is gekend als je het bij elke manier twee keer juist had.'),
  h('p', {}, 'Je sterren en je streak worden enkel op dit toestel bewaard.'));

const activeWords = () => modules.filter(m => !store.off.includes(m.id)).flatMap(m => m.woorden);

function home() {
  session = null;
  const start = h('button', { className: 'btn big', onclick: () => begin() }, 'Start met oefenen');
  const refresh = () => { start.disabled = !activeWords().length; };
  const mods = modules.map(m => {
    const pct = Logic.mastery(m.woorden, store.progress);
    const box = h('input', {
      type: 'checkbox', checked: !store.off.includes(m.id),
      onchange: e => {
        store.off = store.off.filter(x => x !== m.id);
        if (!e.target.checked) store.off.push(m.id);
        save(); refresh();
      }
    });
    return h('label', { className: 'module' }, box,
      h('span', { className: 'm-name' }, m.naam),
      h('span', { className: 'm-info' }, `${m.woorden.length} woordjes, ${pct}% gekend`),
      h('span', { className: 'bar' }, h('i', { style: `width:${pct}%` })));
  });
  const lengths = [[9, 'Kort'], [15, 'Gewoon'], [24, 'Lang']].map(([n, name]) =>
    h('label', { className: 'pick' },
      h('input', { type: 'radio', name: 'len', checked: store.length === n, onchange: () => { store.length = n; save(); } }),
      h('span', {}, name, h('small', {}, `${n} vragen`))));
  refresh();
  show(h('section', { className: 'home' },
    h('header', {},
      h('h1', {}, 'Casse-coulingo L5'),
      h('div', { className: 'stats' },
        h('span', {}, h('b', {}, String(store.stars)), store.stars === 1 ? ' ster' : ' sterren'))),
    streakPanel(),
    helpPanel(),
    h('h2', {}, 'Welke woordjes?'),
    mods.length ? h('div', { className: 'modules' }, mods)
      : h('p', {}, 'De woordjes konden niet geladen worden. Controleer de wifi en open de app opnieuw.'),
    h('h2', {}, 'Hoe lang?'),
    h('div', { className: 'lengths' }, lengths),
    start));
}

/* ---------- Oefening ---------- */
function begin(words = activeWords(), n = store.length) {
  const queue = Logic.build(words, store.progress, n);
  if (!queue.length) return;
  session = { queue, total: queue.length, done: 0, firstOk: 0, wrong: new Map(), noSpeech: false };
  if (!history.state?.oefening) history.pushState({ oefening: true }, '');
  next();
}
const stop = () => history.state?.oefening ? history.back() : home();
addEventListener('popstate', () => { if (window.speechSynthesis) speechSynthesis.cancel(); home(); });

function next() {
  if (!session.queue.length) {
    const day = Logic.completeDay(store, new Date());
    save();
    return day ? celebrate(day, finish) : finish();
  }
  const q = session.queue.shift();
  if (q.type === 'spreken' && session.noSpeech) q.type = 'typen';
  const front = h('div', { className: 'face front' }, h('p', { lang: 'nl' }, q.word.nl));
  const back = h('div', { className: 'face back' });
  const card = h('div', { className: 'card' }, front, back);
  const work = h('div', { className: 'work' });
  const foot = h('div', { className: 'foot', 'aria-live': 'polite' });
  show(h('section', { className: 'quiz ' + q.type },
    h('div', { className: 'top' },
      h('button', { className: 'close', 'aria-label': 'Stoppen', onclick: stop }, '✕'),
      h('div', { className: 'bar' }, h('i', { style: `width:${100 * session.done / session.total}%` }))),
    h('div', { className: 'task' }, h('h2', {}, LABEL[q.type]), h('p', { className: 'hint' }, HELP[q.type]),
      q.word.fr.includes(', ') ? h('p', { className: 'hint' }, 'Geef hier twee vormen: eerst mannelijk, dan vrouwelijk.') : null),
    h('div', { className: 'scene' }, card), work, foot));

  // Draait het kaartje om, zoals het papieren kaartje van school.
  const reveal = () => {
    if (card.classList.contains('flipped')) return;
    back.append(h('small', { lang: 'nl' }, q.word.nl), h('p', { lang: 'fr', className: q.type === 'schrijven' ? 'cursive' : '' }, q.word.fr),
      h('button', { className: 'listen', onclick: () => say(q.word.fr) }, 'Luister'));
    card.classList.add('flipped');
    say(q.word.fr);
  };
  let settled = false;
  const settle = ok => {
    if (settled) return;
    settled = true;
    if (!q.retry) {
      Logic.record(store.progress, q.word, q.type, ok);
      if (ok) { session.firstOk++; store.stars++; }
      else session.wrong.set(Logic.key(q.word), q.word);
    }
    if (ok) session.done++;
    else session.queue.splice(Math.min(3, session.queue.length), 0, { ...q, retry: true });
    save();
  };
  const result = (ok, title, detail, override) => {
    reveal();
    const go = h('button', { className: 'btn', onclick: () => { settle(ok); next(); } }, 'Verder');
    foot.className = 'foot ' + (ok ? 'good' : 'bad');
    foot.replaceChildren(h('div', {}, h('strong', {}, title), detail ? h('p', {}, detail) : null),
      h('div', { className: 'row' },
        override ? h('button', { className: 'btn ghost', onclick: () => { settle(true); next(); } }, 'Ik had het juist') : null, go));
    go.focus({ preventScroll: true });
    foot.scrollIntoView({ block: 'end' });
  };
  const judge = () => { // hij beoordeelt zichzelf
    reveal();
    foot.className = 'foot';
    foot.replaceChildren(h('div', {},
      h('strong', {}, q.type === 'schrijven' ? 'Kijk zelf na: klopt elke letter?' : 'Had je het juist?'),
      h('p', {}, q.type === 'schrijven'
        ? 'De app kan jouw tekst niet lezen. Vergelijk met het voorbeeld, ook de accenten, en antwoord eerlijk. Was het nog niet juist? Dan mag je het straks opnieuw proberen.'
        : 'De app heeft je niet gehoord. Luister naar het voorbeeld en antwoord eerlijk.')),
      h('div', { className: 'row' },
        h('button', { className: 'btn ghost', onclick: () => { settle(false); next(); } }, 'Nog niet'),
        h('button', { className: 'btn', onclick: () => { settle(true); next(); } }, 'Ja, juist')));
    foot.scrollIntoView({ block: 'end' });
  };
  ({ spreken: speak, typen: type, schrijven: write })[q.type](q, { work, foot, result, judge });
}

/* ---------- 1. Spreken ---------- */
function speak(q, { work, foot, result, judge }) {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const status = h('p', { className: 'status', 'aria-live': 'polite' }, Rec ? 'Tik op de knop en spreek.' : 'Zeg het luidop en draai dan het kaartje om.');
  const skip = h('button', {
    className: 'link', onclick: () => { session.noSpeech = true; session.queue.unshift({ ...q, type: 'typen' }); next(); }
  }, 'Ik kan nu niet spreken');
  const flip = h('button', { className: 'btn ghost', onclick: () => { quit(); work.replaceChildren(); judge(); } }, 'Draai het kaartje om');
  let rec = null, over = false;
  const quit = () => { over = true; if (rec) rec.abort(); };
  cleanup = quit;
  if (!Rec) { work.append(status); foot.append(h('div', { className: 'row' }, skip, flip)); return; }

  const mic = h('button', { className: 'mic', onclick: listen }, 'Spreek');
  work.append(mic, status);
  foot.append(h('div', { className: 'row' }, skip, flip));

  function done(ok, heard) {
    if (over) return;
    quit(); work.replaceChildren();
    result(ok, ok ? 'Goed gezegd!' : 'Dat klonk anders', ok ? null : `Ik hoorde: “${heard}”. Zei je het toch goed? Tik dan op “Ik had het juist”.`, !ok);
  }
  function listen() {
    if (rec) { rec.stop(); return; }
    if (window.speechSynthesis) speechSynthesis.cancel();
    const heard = []; let error = '';
    const r = rec = new Rec();
    r.lang = 'fr-FR'; r.maxAlternatives = 5; r.interimResults = true;
    r.onstart = () => { mic.classList.add('on'); mic.textContent = 'Luistert…'; status.textContent = 'Ik luister.'; };
    r.onresult = e => {
      for (const res of e.results) for (const a of res) {
        const t = a.transcript.trim();
        if (t && !heard.includes(t)) heard.push(t);
      }
      if (Logic.checkSpoken(q.word, heard)) done(true);
      else status.textContent = heard[heard.length - 1] || '';
    };
    r.onerror = e => { error = e.error; };
    r.onend = () => {
      rec = null;
      if (over) return;
      mic.classList.remove('on'); mic.textContent = 'Spreek';
      if (heard.length) return done(false, heard[heard.length - 1]);
      status.textContent =
        error === 'not-allowed' || error === 'service-not-allowed' ? 'De microfoon is niet toegestaan. Zet ze aan bij de instellingen van de app, of draai het kaartje om.'
        : error === 'network' ? 'Luisteren lukt niet zonder internet. Zeg het luidop en draai het kaartje om.'
        : 'Ik hoorde niets. Probeer nog eens, wat luider.';
    };
    try { r.start(); } catch { rec = null; status.textContent = 'De microfoon start niet. Probeer nog eens.'; }
  }
}

/* ---------- 2. Typen ---------- */
function type(q, { work, foot, result }) {
  const input = h('input', {
    type: 'text', lang: 'fr', autocomplete: 'off', autocapitalize: 'none', spellcheck: false,
    autocorrect: 'off', enterkeyhint: 'done', 'aria-label': 'Franse vertaling'
  });
  const keys = ACCENTS.map(c => h('button', {
    type: 'button', onpointerdown: e => e.preventDefault(), // toetsenbord blijft open
    onclick: () => { input.setRangeText(c, input.selectionStart, input.selectionEnd, 'end'); input.focus(); }
  }, c));
  const form = h('form', {
    id: 'antwoord', onsubmit: e => {
      e.preventDefault();
      const val = input.value.trim();
      if (!val) return input.focus();
      const r = Logic.checkTyped(q.word, val);
      const title = { juist: 'Juist!', accent: 'Bijna! Let op de accenten', lidwoord: 'Bijna! Let op het lidwoord', fout: 'Nog niet juist' }[r];
      work.replaceChildren(h('p', { className: 'typed', lang: 'fr' },
        r === 'juist' ? val : Logic.diff(val, q.word.fr).map(([c, ok]) => ok ? c : h('mark', {}, c))));
      result(r === 'juist', title);
    }
  }, input, h('div', { className: 'accents' }, keys));
  work.append(form);
  foot.append(h('div', { className: 'row' }, h('button', { className: 'btn', type: 'submit', 'form': 'antwoord' }, 'Kijk na')));
  input.focus();
}

/* ---------- 3. Schrijven ---------- */
let penSeen = false; // zodra er een pen gebruikt is, telt de handpalm niet meer mee
function write(q, { work, foot, judge }) {
  const canvas = h('canvas', { 'aria-label': 'Schrijfvlak' });
  const wrap = h('div', { className: 'paper' + (q.word.fr.length > 14 ? ' two' : '') }, canvas);
  let strokes = [], cur = null, id = null, locked = false;
  const ctx = canvas.getContext('2d');
  const draw = () => {
    const w = canvas.clientWidth, hh = canvas.clientHeight, d = devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(hh * d)) {
      canvas.width = Math.round(w * d); canvas.height = Math.round(hh * d);
    }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, w, hh);
    ctx.lineWidth = 4; ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = ctx.fillStyle = '#17245c';
    for (const s of strokes) {
      ctx.beginPath();
      if (s.length === 1) { ctx.arc(s[0][0], s[0][1], 2.5, 0, 7); ctx.fill(); continue; }
      ctx.moveTo(...s[0]);
      for (let i = 1; i < s.length - 1; i++)
        ctx.quadraticCurveTo(...s[i], (s[i][0] + s[i + 1][0]) / 2, (s[i][1] + s[i + 1][1]) / 2);
      ctx.lineTo(...s[s.length - 1]); ctx.stroke();
    }
  };
  const pos = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointerdown', e => {
    if (locked) return;
    if (e.pointerType === 'pen') {
      if (id !== null && cur && !penSeen) strokes = strokes.filter(s => s !== cur); // palm raakte eerst
      penSeen = true;
    } else if (penSeen && e.pointerType === 'touch' || id !== null) return;
    e.preventDefault();
    id = e.pointerId; cur = [pos(e)]; strokes.push(cur);
    canvas.setPointerCapture(id); update(); draw();
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    const ev = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const x of ev.length ? ev : [e]) cur.push(pos(x));
    draw();
  });
  const up = e => { if (e.pointerId === id) { id = null; cur = null; } };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  const undo = h('button', { className: 'link', onclick: () => { strokes.pop(); update(); draw(); } }, 'Laatste streep weg');
  const clear = h('button', { className: 'link', onclick: () => { strokes = []; update(); draw(); } }, 'Wis alles');
  const check = h('button', {
    className: 'btn', onclick: () => {
      locked = true; id = null;
      tools.remove();
      const model = h('p', { className: 'cursive', lang: 'fr' }, q.word.fr);
      work.append(h('div', { className: 'paper model' }, model));
      const room = model.parentNode.clientWidth - 48;
      if (model.scrollWidth > room) model.style.fontSize = 56 * room / model.scrollWidth + 'px';
      judge();
    }
  }, 'Kijk na');
  const update = () => { undo.disabled = clear.disabled = check.disabled = !strokes.length; };
  const tools = h('div', { className: 'tools' }, undo, clear);
  work.append(wrap, tools);
  foot.append(h('div', { className: 'row' }, check));
  update(); draw();
  const ro = new ResizeObserver(draw); ro.observe(canvas);
  cleanup = () => ro.disconnect();
}

/* ---------- Einde ---------- */
function finish() {
  const { firstOk, total, wrong } = session;
  const words = [...wrong.values()];
  show(h('section', { className: 'end' },
    h('h1', {}, words.length ? 'Klaar, goed gewerkt!' : 'Alles juist!'),
    h('p', { className: 'score' }, h('b', {}, `${firstOk} van ${total}`), ' meteen juist'),
    words.length ? h('h2', {}, 'Deze woordjes nog eens bekijken') : null,
    words.length ? h('ul', {}, words.map(w => h('li', {}, h('span', {}, w.nl), h('b', { lang: 'fr' }, w.fr),
      h('button', { className: 'listen', onclick: () => say(w.fr) }, 'Luister')))) : null,
    h('div', { className: 'row' },
      h('button', { className: 'btn ghost', onclick: stop }, 'Terug naar start'),
      words.length ? h('button', { className: 'btn', onclick: () => begin(words, Math.max(3, words.length)) }, 'Oefen deze woordjes')
        : h('button', { className: 'btn', onclick: () => begin() }, 'Nog een ronde'))));
}

/* ---------- Opstarten ---------- */
(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  if (history.state?.oefening) history.replaceState(null, '');
  const get = async f => { const r = await fetch('modules/' + f); if (!r.ok) throw Error(f); return r.json(); };
  try {
    const res = await Promise.allSettled((await get('index.json')).map(get));
    modules = res.filter(r => r.status === 'fulfilled').map(r => r.value);
  } catch { /* startscherm toont de melding */ }
  home();
})();
