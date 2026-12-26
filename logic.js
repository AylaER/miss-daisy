// Lógica pura: fechas, mensajes, teléfonos y copia cifrada. Sin red ni pantalla.
const pad = (n) => String(n).padStart(2, '0');
export const toLocal = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const fromLocal = (s) => new Date(s);

export function at(now, days, hour, min = 0) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, min);
}

export function quickOptions(now) {
  const list = [{ id: 'ahora', label: 'Ahora', when: 'ahora' }];
  const add = (id, label, d) => { if (d > now) list.push({ id, label, when: toLocal(d) }); };
  if (now.getHours() < 11) add('hoy-m', 'Esta mañana', at(now, 0, 11));
  add('hoy-t', 'Esta tarde', at(now, 0, 17));
  add('man-m', 'Mañana por la mañana', at(now, 1, 11));
  add('man-t', 'Mañana por la tarde', at(now, 1, 17));
  return list;
}

export function describeWhen(when, now) {
  if (when === 'ahora') return 'ahora';
  const d = fromLocal(when);
  const days = Math.round((at(d, 0, 0) - at(now, 0, 0)) / 864e5);
  const date = d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
  const hour = `a ${d.getHours() === 1 ? 'la' : 'las'} ${d.getHours()}:${pad(d.getMinutes())}`;
  if (days === 0) return `hoy ${hour}`;
  if (days === 1) return `mañana, ${date}, ${hour}`;
  return `el ${date} ${hour}`;
}

const placeOf = (walk) => walk.place.trim().replace(/\.+$/, '');

export function inviteText(walk, now) {
  const place = placeOf(walk) ? `\n\n📍 Lugar de recogida: ${placeOf(walk)}. Si traes cabra, que venga peinada. 🐐` : '';
  return '🏔️ ¡Atención, atención! 🏔️\n\nClara necesita una Heidi que la pasee. 👩‍🦽🌼\n\n' +
    `🕰️ ¿Cómo llevarías pasearla ${describeWhen(walk.when, now)}?${place}\n\n` +
    '🦽 Se ofrece: silla con ruedas de serie, aire puro y cero gasolina. ⛽🚫\n' +
    '💪 Se pide: dos brazos y buen humor. Las trenzas son opcionales; la barba, también.\n' +
    '🤫 A la señorita Rottenmeier, ni una palabra.\n\n' +
    '✅ Si te viene bien, contesta a este WhatsApp.\n' +
    '😌 Y si no, no hace falta que contestes: no te preocupes ni te sientas mal, que va a haber días (y cabras) para todos. 🐐😂';
}

export const coveredText = (walk, now) =>
  `📣 ¡Última hora desde los Alpes! Clara ya tiene Heidi para el paseo (${describeWhen(walk.when, now)}). 👩‍🦽🏔️\n\n` +
  'Puedes devolver la cabra al monte. 🐐 ¡Mil gracias igualmente, que va a haber días para todos! 🌼😘';

export const confirmText = (walk, now) =>
  `🎉 ¡Enhorabuena, el papel de Heidi es tuyo! 👩‍🦽🏔️\n\n🕰️ Clara te espera: ${describeWhen(walk.when, now)}.` +
  (placeOf(walk) ? `\n📍 Lugar de recogida: ${placeOf(walk)}.` : '') +
  '\n\nSueldo: cero euros, aire puro y muchas risas. 😂 La cabra corre de tu cuenta. 🐐 ¡Gracias! 🌼';

// Devuelve solo cifras con prefijo internacional, o null si no es válido.
export function normalizePhone(raw) {
  let s = String(raw).trim().replace(/[\s().\-\u00a0\u202a-\u202e]/g, '');
  const intl = /^(\+|00)/.test(s);
  s = s.replace(/^(\+|00)/, '');
  if (!/^\d+$/.test(s)) return null;
  if (!intl && /^[6789]\d{8}$/.test(s)) return '34' + s;
  if (!intl && !/^34[6789]\d{8}$/.test(s)) return null;
  if (s.startsWith('34') && !/^34[6789]\d{8}$/.test(s)) return null;
  return /^[1-9]\d{7,14}$/.test(s) ? s : null;
}

export const showPhone = (p) =>
  /^34\d{9}$/.test(p) ? `${p.slice(2, 5)} ${p.slice(5, 8)} ${p.slice(8)}` : `+${p}`;

// Una persona por línea: "Ana 600 123 456"
export function parsePeople(text) {
  const ok = [], bad = [];
  for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const m = line.match(/^(.*?)[\s,;:]*((?:\+|00)?\(?\d[\d\s().\-]*)$/);
    const phone = m && normalizePhone(m[2]);
    if (phone && m[1].trim()) ok.push({ name: m[1].trim(), phone });
    else bad.push(line);
  }
  return { ok, bad };
}

// Esquema propio de WhatsApp: abre la app directamente, sin pasar por ninguna web.
export const waLink = (text, phone) =>
  `whatsapp://send?${phone ? `phone=${phone}&` : ''}text=${encodeURIComponent(text)}`;

const b64 = (u) => btoa(Array.from(new Uint8Array(u), (c) => String.fromCharCode(c)).join(''));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function keyFrom(pass, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encryptBackup(people, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(pass, salt),
    new TextEncoder().encode(JSON.stringify(people)));
  return JSON.stringify({ app: 'paseo', v: 1, salt: b64(salt), iv: b64(iv), data: b64(data) });
}
export async function decryptBackup(file, pass) {
  const f = JSON.parse(file);
  if (f.app !== 'paseo') throw new Error('formato');
  const raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) }, await keyFrom(pass, unb64(f.salt)), unb64(f.data));
  return JSON.parse(new TextDecoder().decode(raw))
    .map((p) => ({ name: String(p.name), phone: normalizePhone('+' + p.phone), on: p.on !== false }))
    .filter((p) => p.name && p.phone);
}
