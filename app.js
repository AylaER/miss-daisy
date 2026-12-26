import * as L from './logic.js';

const KEY = 'paseo.v1';
let state = { people: [], walk: null, place: '' };
try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* datos ilegibles: se empieza de cero */ }
let view = 'paseo', draft = null, editing = null;

const $ = (id) => document.getElementById(id);
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter((x) => x != null && x !== false));
  return e;
}
const btn = (text, onclick, cls = '', extra = {}) => h('button', { type: 'button', class: cls, onclick, ...extra }, text);
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
  catch { toast('No se ha podido guardar en este móvil.'); return false; }
}
let timer;
function toast(msg, undo) {
  clearTimeout(timer);
  $('toast').replaceChildren(msg, ...(undo ? [btn('Deshacer', () => { $('toast').replaceChildren(); undo(); })] : []));
  timer = setTimeout(() => $('toast').replaceChildren(), undo ? 15000 : 6000);
}
const go = (v) => { view = v; draft = editing = null; render(true); };
const openWA = (text, phone) => { location.href = L.waLink(text, phone); };
const active = () => state.people.filter((p) => p.on);

function home() {
  if (state.walk) return walkView();
  const hint = h('p', { class: 'hint', role: 'alert' });
  const place = h('input', { value: state.place, autocomplete: 'off', enterkeyhint: 'done', placeholder: 'En mi portal',
    oninput: (e) => { state.place = e.target.value; hint.textContent = ''; save(); },
    onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } });
  const start = (when) => {
    if (state.place.trim()) return startDraft(when);
    hint.textContent = 'Escribe primero dónde te recogen.';
    place.focus(); place.scrollIntoView({ block: 'center' });
  };
  return [
    h('h1', { class: 'title' }, 'Heidi pasea a ', h('span', {}, 'Clara')),
    h('img', { class: 'scene', src: 'escena.svg', width: 680, height: 260, alt: '' }),
    h('label', { class: 'place' }, '¿Dónde me recoges?', place), hint,
    h('h2', { class: 'ask' }, '¿Cuándo te apetece pasearme?'),
    ...L.quickOptions(new Date()).map((o, i) => btn(
      [o.label, o.when !== 'ahora' && h('small', {}, 'a las ' + o.when.slice(11).replace(/^0/, ''))],
      () => start(o.when), i === 0 ? 'sun' : '')),
    btn('Elegir día y hora', () => start(L.toLocal(L.at(new Date(), 2, 17)))),
  ];
}
function startDraft(when) { draft = { when, place: state.place }; render(true); }

function draftView() {
  const bubble = h('div', { class: 'bubble' }), time = h('div', { class: 'time', 'aria-live': 'polite' });
  const n = active().length, now = draft.when === 'ahora';
  const date = !now && h('input', { type: 'date', min: L.toLocal(new Date()).slice(0, 10), oninput: (e) => { if (e.target.value) { draft.when = e.target.value + draft.when.slice(10); sync(); } } });
  const clock = !now && h('input', { type: 'time', oninput: (e) => { if (e.target.value) { draft.when = draft.when.slice(0, 11) + e.target.value; sync(); } } });
  const shift = (m) => { const d = L.fromLocal(draft.when); d.setMinutes(d.getMinutes() + m); draft.when = L.toLocal(d); sync(); };
  function sync() {
    const t = L.describeWhen(draft.when, new Date());
    time.textContent = t[0].toUpperCase() + t.slice(1);
    bubble.textContent = L.inviteText(draft, new Date());
    if (!now) { date.value = draft.when.slice(0, 10); clock.value = draft.when.slice(11); }
  }
  const begin = (mode) => {
    if (!now && L.fromLocal(draft.when) <= new Date()) return toast('Esa hora ya ha pasado. Elige otra.');
    state.walk = { ...draft, mode, created: Date.now(), queue: mode === 'uno' ? active().map((p) => p.id) : [], done: [], yes: [], note: 'invite' };
    if (!save()) return;
    draft = null; render(true);
    if (mode === 'lista') openWA(L.inviteText(state.walk, new Date()));
  };
  const out = [
    h('h1', {}, 'Tu aviso'), time,
    !now && h('div', { class: 'row' }, btn('30 min antes', () => shift(-30), 'mid'), btn('30 min después', () => shift(30), 'mid')),
    !now && h('div', { class: 'row when' }, h('label', {}, 'Día', date), h('label', {}, 'Hora', clock)),
    h('h2', {}, 'Les llegará esto'), bubble,
    btn('Enviar a mi lista de WhatsApp', () => begin('lista'), 'go'),
    h('p', { class: 'soft' }, 'Un solo envío. Se abre WhatsApp y eliges tu lista de difusión.'),
    n ? btn(n === 1 ? 'Enviar a 1 persona' : `Enviar uno a uno a ${n} personas`, () => begin('uno'), 'mid')
      : btn('Añadir personas para enviar uno a uno', () => go('gente'), 'mid'),
    btn('Volver', () => { draft = null; render(true); }, 'mid'),
  ];
  sync();
  return out;
}

function walkView() {
  const w = state.walk, now = new Date();
  const person = (id) => state.people.find((p) => p.id === id);
  const queue = w.queue.filter(person), next = person(queue[0]);
  const text = w.note === 'invite' ? L.inviteText(w, now) : L.coveredText(w, now);
  const t = L.describeWhen(w.when, now);
  const out = [h('h1', {}, w.when === 'ahora' ? 'Paseo ahora' : 'Paseo ' + t)];
  if (next) {
    out.push(
      h('p', { class: 'soft' }, queue.length === 1 ? 'Queda 1 persona. ' : `Quedan ${queue.length} personas. `, 'Toca el botón, envía en WhatsApp y vuelve aquí.'),
      btn(`Enviar a ${next.name}`, () => {
        w.queue = queue.slice(1);
        if (w.note === 'invite') w.done.push(next.id);
        save(); render(); openWA(text, next.phone);
      }, 'go'),
      btn(`Saltar a ${next.name}`, () => { w.queue = queue.slice(1); save(); render(); }, 'mid'));
  } else {
    out.push(h('p', {}, w.yes.length ? '¡Ya tienes compañía!' : 'Las respuestas te llegan a tu WhatsApp. Quien no pueda no tiene que contestar.'),
      btn('Abrir WhatsApp', () => { location.href = 'whatsapp://'; }, 'go'));
  }
  const asked = w.done.map(person).filter(Boolean);
  if (asked.length) out.push(h('h2', {}, '¿Quién ha dicho que sí?'), asked.map((p) => {
    const yes = w.yes.includes(p.id);
    return btn([h('span', { class: 'mark', 'aria-hidden': 'true' }, yes ? '✓' : ''), p.name], () => {
      w.yes = yes ? w.yes.filter((x) => x !== p.id) : [...w.yes, p.id]; save(); render();
    }, 'person', { 'aria-pressed': String(yes) });
  }));
  for (const p of w.yes.map(person).filter(Boolean)) out.push(btn(`Confirmar a ${p.name}`, () => openWA(L.confirmText(w, new Date()), p.phone), 'mid'));
  const rest = asked.filter((p) => !w.yes.includes(p.id));
  if (w.mode === 'lista') out.push(
    btn('Volver a enviar el aviso', () => openWA(L.inviteText(w, new Date())), 'mid'),
    btn('Decir que ya tengo quien me lleve', () => openWA(L.coveredText(w, new Date())), 'mid'));
  else if (w.yes.length && rest.length && w.note === 'invite') out.push(
    btn('Decir al resto que ya tengo quien me lleve', () => { w.note = 'covered'; w.queue = rest.map((p) => p.id); save(); render(true); }, 'mid'));
  out.push(btn('Terminar este paseo', () => {
    state.walk = null; save(); render(true); toast('Paseo terminado.', () => { state.walk = w; save(); render(true); });
  }, 'mid'));
  return out;
}

const uid = () => crypto.getRandomValues(new Uint32Array(2)).join('');
function addPeople(list) {
  let n = 0;
  for (const p of list) if (!state.people.some((q) => q.phone === p.phone)) { state.people.push({ on: true, ...p, id: uid() }); n++; }
  state.people.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  return save() ? n : 0;
}

function people() {
  if (editing) return personForm();
  return [
    h('h1', {}, 'Mis Heidis'),
    h('p', { class: 'soft' }, state.people.length ? 'Quienes pueden pasearte. Con ✓ reciben el próximo aviso; toca un nombre para ponerlo o quitarlo.' : 'Añade a las personas que pueden pasearte. Se guardan solo en este móvil.'),
    btn('Añadir una Heidi', () => { editing = {}; render(true); }, 'go'),
    state.people.map((p) => h('div', {},
      btn([h('span', { class: 'mark', 'aria-hidden': 'true' }, p.on ? '✓' : ''), h('span', {}, p.name, h('small', {}, L.showPhone(p.phone)))],
        () => { p.on = !p.on; save(); render(); }, 'person', { role: 'checkbox', 'aria-checked': String(p.on) }),
      btn(`Cambiar o borrar a ${p.name}`, () => { editing = p; render(true); }, 'mid'))),
    h('h2', {}, 'Añadir varias a la vez'), bulk(),
  ];
}
function bulk() {
  const t = h('textarea', { placeholder: 'Ana 600 123 456\nLuis 611 222 333', autocomplete: 'off' });
  return [h('label', {}, 'Una persona por línea: nombre y teléfono', t), btn('Añadir a todas', () => {
    const { ok, bad } = L.parsePeople(t.value);
    if (!ok.length && !bad.length) return toast('Escribe al menos una persona.');
    const n = addPeople(ok); render();
    if (bad.length) { document.querySelector('textarea').value = bad.join('\n'); toast(`Añadidas: ${n}. Revisa las líneas que quedan.`); }
    else toast(`Personas añadidas: ${n}.`);
  }, 'mid')];
}
function personForm() {
  const p = editing, isNew = !p.id;
  const name = h('input', { value: p.name || '', autocomplete: 'off', autocapitalize: 'words' });
  const phone = h('input', { value: p.phone ? L.showPhone(p.phone) : '', type: 'tel', autocomplete: 'off' });
  return [h('h1', {}, isNew ? 'Nueva Heidi' : p.name),
    h('form', { onsubmit: (e) => {
      e.preventDefault();
      const num = L.normalizePhone(phone.value), nm = name.value.trim();
      if (!nm) return toast('Falta el nombre.');
      if (!num) return toast('Revisa el teléfono. Si no es de España, empieza por + y el prefijo.');
      if (state.people.some((q) => q !== p && q.phone === num)) return toast('Ese teléfono ya está en tu lista.');
      if (isNew) addPeople([{ name: nm, phone: num }]); else { p.name = nm; p.phone = num; save(); }
      editing = null; render(true); toast('Guardado.');
    } }, h('label', {}, 'Nombre', name), h('label', {}, 'Teléfono', phone), h('button', { class: 'go' }, 'Guardar')),
    btn('Volver', () => go('gente'), 'mid'),
    !isNew && btn('Borrar', () => {
      const before = state.people; state.people = before.filter((q) => q !== p); save(); go('gente');
      toast(`Has borrado a ${p.name}.`, () => { state.people = before; save(); render(); });
    }, 'bad')];
}

function privacy() {
  const pass = h('input', { type: 'password', autocomplete: 'new-password' });
  const file = h('input', { type: 'file', accept: '.json,application/json' });
  const open = h('input', { type: 'password', autocomplete: 'off' });
  let sure = false;
  return [
    h('h1', {}, 'Privacidad'),
    h('p', {}, 'Los nombres y teléfonos se guardan solo en este móvil. La app no tiene cuentas ni servidor, y tiene bloqueadas las conexiones para enviar datos por internet.'),
    h('p', {}, 'Cuando envías un aviso, pasa por WhatsApp igual que cualquier mensaje tuyo. Nadie ve el teléfono de los demás.'),
    h('p', {}, 'Antes de añadir a alguien, pregúntale si le parece bien. Si te pide salir, bórralo en «Heidis».'),
    h('h2', {}, 'Lista de difusión'),
    h('p', {}, 'Es la forma con menos toques. Créala una vez en WhatsApp, con «Nueva difusión». Solo reciben el mensaje quienes tienen tu número guardado en sus contactos.'),
    h('h2', {}, 'Copia de seguridad'),
    h('p', { class: 'soft' }, 'Un archivo cifrado, por si cambias de móvil. Sin la contraseña no se puede abrir.'),
    h('label', {}, 'Contraseña (12 caracteres o más)', pass),
    btn('Guardar copia', async () => {
      if (!state.people.length) return toast('Todavía no hay nadie en tu lista.');
      if (pass.value.length < 12) return toast('La contraseña necesita 12 caracteres o más.');
      const f = new File([await L.encryptBackup(state.people, pass.value)], 'paseo-copia.json', { type: 'application/json' });
      if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') toast('No se ha podido guardar. Toca otra vez.'); } return; }
      const url = URL.createObjectURL(f); h('a', { href: url, download: f.name }).click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    }, 'mid'),
    h('h2', {}, 'Recuperar una copia'),
    h('label', {}, 'Archivo', file), h('label', {}, 'Contraseña de la copia', open),
    btn('Recuperar', async () => {
      if (!file.files[0]) return toast('Elige primero el archivo.');
      try { const n = addPeople(await L.decryptBackup(await file.files[0].text(), open.value)); toast(`Personas recuperadas: ${n}.`); }
      catch { toast('No se ha podido abrir. Revisa el archivo y la contraseña.'); }
    }, 'mid'),
    h('h2', {}, 'Borrar todo'),
    btn('Borrar todos los datos', (e) => {
      if (!sure) { sure = true; e.target.textContent = 'Toca otra vez para borrar. No se puede deshacer.'; return; }
      state = { people: [], walk: null, place: '' }; localStorage.removeItem(KEY); go('paseo'); toast('Todo borrado.');
    }, 'bad'),
  ];
}

function render(top) {
  // Un paseo caduca 3 horas después de su hora.
  if (state.walk) {
    const t = state.walk.when === 'ahora' ? state.walk.created : +L.fromLocal(state.walk.when);
    if (Date.now() - t > 3 * 36e5) { state.walk = null; save(); }
  }
  const body = view === 'gente' ? people() : view === 'privacidad' ? privacy() : draft ? draftView() : home();
  $('main').replaceChildren(...body.flat(3).filter(Boolean));
  $('nav').replaceChildren(...[['paseo', 'Paseo'], ['gente', 'Heidis'], ['privacidad', 'Privacidad']].map(([v, l]) =>
    btn(l, () => go(v), '', { 'aria-current': view === v ? 'page' : null })));
  if (top) { $('toast').replaceChildren(); scrollTo(0, 0); $('main').focus({ preventScroll: true }); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && view === 'paseo' && !draft) render(); });
render();
navigator.storage?.persist?.();
navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' });
