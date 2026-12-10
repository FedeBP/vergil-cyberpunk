'use strict';
// Reglas del juego: fórmulas, lectura de efectos y cálculo de la ficha. Sin DOM, se prueba con tools/test.js.
(() => {
const F = Math.floor;
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const sum = list => (list || []).reduce((t, x) => t + x.v, 0);
const hasMerit = (ch, name) => ch.merits.some(m => norm(m.name) === norm(name));

const ATTRS = [['fue', 'Fuerza', 'FUE'], ['des', 'Destreza', 'DES'], ['per', 'Percepción', 'PER'],
  ['int', 'Inteligencia', 'INT'], ['det', 'Determinación', 'DET'], ['con', 'Constitución', 'CON']];
const DEFAULT_SKILLS = [['Investigación', 'per', 'int'], ['Pericia', 'des', 'int'], ['Conocimiento', 'int', 'int'],
  ['Social', 'det', 'int'], ['Atletismo', 'con', 'des'], ['Sigilo', 'des', 'per'], ['Pelea', 'fue', 'des'],
  ['Puntería', 'des', 'per'], ['Tecnología', 'int', 'des'], ['Estilo', 'det', 'det']];
const DEFENSES = [
  ['evasion', 'Evasión', '(DES+PER)/10', a => (a.des + a.per) / 10],
  ['reflejos', 'Reflejos', '(DES+PER)/5+10', a => (a.des + a.per) / 5 + 10],
  ['fortaleza', 'Fortaleza', '(CON+FUE)/5+10', a => (a.con + a.fue) / 5 + 10],
  ['voluntad', 'Voluntad', '(DET+INT)/5+10', a => (a.det + a.int) / 5 + 10]];
const SECONDARY = [
  ['pa', 'Puntos de acción', 'DES/10+5', a => a.des / 10 + 5],
  ['vitalidad', 'Vitalidad', 'CON/2+DET/5+30', a => a.con / 2 + a.det / 5 + 30],
  ['potencia', 'Potencia', 'FUE/5−5', a => a.fue / 5 - 5],
  ['rango', 'Rango', 'PER/2', a => a.per / 2],
  ['iniciativa', 'Iniciativa', '(DES+PER)/10', a => (a.des + a.per) / 10],
  ['curacion', 'Vel. de curación', 'CON/10−3', a => a.con / 10 - 3],
  ['resolucion', 'Resolución', 'DET/10', a => a.det / 10],
  ['suerte', 'Suerte', '50', () => 50],
  // Solo la INT base (inicial + por nivel): implantes y méritos que suben INT no cambian los PH.
  ['ph', 'PH × NV', 'INT base/5+5', (a, ch) => ((+ch.attrs.int.ini || 0) + (+ch.attrs.int.lvl || 0)) / 5 + 5],
  ['carga', 'Carga máx. (kg)', '(FUE+CON)/2+20', a => (a.fue + a.con) / 2 + 20],
  ['humanidad', 'Humanidad', 'CON/2+DET+NV×2', (a, ch) => a.con / 2 + a.det + 2 * ch.level],
  ['ram', 'RAM', 'Sistema operativo', () => 0],
  ['ramregen', 'RAM Regen', '1 + implantes', () => 1],
  ['icewall', 'ICE', 'Implantes', () => 0]];
const INITIAL_POINTS = 320, LEVEL_POINTS = 5; // características: al crear el personaje y por cada nivel subido
// Las claves guardadas en las fichas no se renombran (termal, vitality, luck, strain…) para no romper fichas existentes.
// strain = humanidad perdida (forzar implantes, implantes experimentales, situaciones extremas).
const RD = [['normal', 'Normal'], ['termal', 'Termal'], ['electrica', 'Eléctrica'], ['quimica', 'Química'], ['hack', 'vs Quickhacks']];
// Ranura -> cantidad máxima de implantes (casilleros de la planilla v9.0; "Otros" es una lista libre).
const SLOT_LIMITS = {'Sistema operativo': 1, 'Ojos': 1, 'Corteza frontal': 2, 'Sistema nervioso': 2, 'Sistema circulatorio': 2,
  'Sistema integumentario': 2, 'Esqueleto': 2, 'Brazos': 2, 'Manos': 2, 'Piernas': 1, 'Otros': Infinity};
const SLOTS = Object.keys(SLOT_LIMITS);
const PAIRED = ['Brazos', 'Manos', 'Piernas'];
const COMBAT_SKILLS = ['pelea', 'punteria'];
const SINGLE = ['s.a. rostovik rakater']; // dispara cohetes: solo en un brazo
const TARGETS = {fuerza: 'fue', destreza: 'des', percepcion: 'per', inteligencia: 'int', determinacion: 'det', constitucion: 'con',
  fue: 'fue', des: 'des', per: 'per', int: 'int', det: 'det', con: 'con', 'vitalidad maxima': 'vitalidad',
  evasion: 'evasion', reflejos: 'reflejos', fortaleza: 'fortaleza', voluntad: 'voluntad',
  pa: 'pa', 'puntos de accion': 'pa', vitalidad: 'vitalidad', potencia: 'potencia', rango: 'rango', iniciativa: 'iniciativa',
  'velocidad de curacion': 'curacion', resolucion: 'resolucion', suerte: 'suerte', phxnv: 'ph',
  'limite de implantes': 'humanidad', humanidad: 'humanidad', ram: 'ram', 'ram regen': 'ramregen', icewall: 'icewall', ice: 'icewall',
  'rd general': 'rd.all', 'rd vs quickhacks': 'rd.hack', 'critico general': 'crit',
  rd: 'rd.normal', 'rd normal': 'rd.normal', 'rd termal': 'rd.termal', 'rd electrica': 'rd.electrica', 'rd quimica': 'rd.quimica', // "+N RD" sin tipo es RD normal
  'resultado de critico': 'crit', 'margen de estilo': 'estilo', caracteristica: 'pts', 'turno de duracion': 'dur',
  // Costos de acciones ("-1 PA Pelea", "+1 Turno Lock"): se aplican a armas y quickhacks; aquí el signo negativo es propio.
  'pa pelea': 'cost.pelea', 'pa punteria': 'cost.punteria', 'pa tecnologia': 'cost.tecnologia', 'pa recarga': 'cost.recarga',
  'pa lock': 'cost.lock', 'pa carga tech': 'cost.cargatech', 'turno lock': 'cost.lockturns', 'turnos lock': 'cost.lockturns',
  'duracion de quickhacks': 'cost.hackdur', 'ram quickhacks': 'cost.hackram'};

// Lee un texto de efecto ("+4 PA, D 3T, CD 6T, +10 Reflejos") y devuelve modificadores numéricos.
// Solo cuenta frases exactas "+N Objetivo"; lo condicional ("+10 Puntería con armas SMART") queda como texto.
function parseEffect(text) {
  const out = {mods: [], dur: null, cd: null, trigger: null, cdr: 0, loadPct: 0};
  // "(se activa cuando…)" solo describe cuándo activarlo; se activa a mano desde Combate.
  for (const seg of norm(text).replace(/\(se activa[^)]*\)/g, '').split(/\.(?!\d)|\|/)) {
    let s = seg.replace(/mientras (este|esta) activo/, ''), m;
    if ((m = s.match(/se activa al terminar (.+)/))) { out.trigger = m[1].trim(); continue; }
    if ((m = s.match(/ al finalizar el efecto de (\S+)/))) { out.trigger = m[1]; s = s.replace(m[0], ''); }
    if ((m = s.match(/enfriamiento.*?(\d+)\s*%/) || s.match(/(\d+)\s*% enfriamiento/))) { out.cdr += +m[1]; continue; }
    if ((m = s.match(/(\d+)\s*% carga de implantes/))) { out.loadPct += +m[1]; continue; }
    if (/\b(cuando|si|grupo)\b/.test(s)) continue;
    let prev = null; // "+20 Pelea, Puntería, Tecnología": el número vale para cada objetivo de la lista
    for (let ph of s.split(/,| y /)) {
      ph = ph.trim();
      // "-1 PA Pelea, Puntería": el resto de la lista hereda el "PA" del primero.
      if (prev && /^[a-z ]+$/.test(ph)) { out.mods.push({...prev, target: prev.target.startsWith('pa ') ? 'pa ' + ph : ph}); continue; }
      prev = null;
      if ((m = ph.match(/^d (\d+)t$/))) { out.dur = +m[1]; continue; }
      if ((m = ph.match(/^cd (\d+)t$/))) { out.cd = +m[1]; continue; }
      if ((m = ph.match(/^ram (\d+)\s*\+\s*int\/10$/))) { out.mods.push({v: +m[1], set: true, target: 'ram', int10: true, when: null}); continue; }
      m = ph.match(/^([+-])?\s*(\d+)\s+(?:a (?:los |las |la )?)?(.+?)(?: al usar (.+))?$/);
      if (!m) continue;
      prev = {v: (m[1] === '-' ? -1 : 1) * m[2], set: !m[1], target: m[3], when: m[4] || null};
      // "crítico en combate" (Afilado) es el crítico de las habilidades de combate.
      if (prev.target === 'critico en combate') out.mods.push(...COMBAT_SKILLS.map(sk => ({...prev, target: 'critico ' + sk})));
      else out.mods.push(prev);
    }
  }
  return out;
}

function resolveTarget(raw, skills) {
  if (TARGETS[raw]) return TARGETS[raw];
  if (raw.startsWith('critico ')) { const sk = skills.find(s => norm(s.name) === raw.slice(8)); return sk ? 'crit:' + norm(sk.name) : null; }
  const sk = skills.find(s => norm(s.name) === raw);
  return sk ? 'skill:' + norm(sk.name) : null;
}

// Efectos hasta el tier instalado; se acumulan (Mamba Negra T3 = +15 +30 +50 RD Química).
// Implantes cuyos efectos solo valen con otro implante activo (el Excel no lo dice).
const WHEN_ACTIVE = {'kerenzikov boost system': 'Kerenzikov'};
function implantInfo(im) {
  const eff = im.tiers.slice(0, im.tier).map(parseEffect);
  const last = k => eff.reduce((v, e) => e[k] ?? v, null), total = k => eff.reduce((t, e) => t + e[k], 0);
  return {mods: eff.flatMap(e => e.mods), when: WHEN_ACTIVE[norm(im.name)] || null, dur: last('dur'), cd: last('cd'), trigger: last('trigger'), cdr: total('cdr'), loadPct: total('loadPct')};
}

function compute(ch) {
  const mods = {}, sets = {}, durBonus = {};
  const add = (t, v, src) => (mods[t] ??= []).push({v, src});
  const active = name => ch.implants.some(i => norm(i.name) === norm(name) && i.on > 0);
  let cdr = 0, loadPct = 0;
  // Par de implantes iguales (ambos brazos, manos o piernas): sus efectos cuentan una vez, los del de tier más alto.
  const pairOf = (im, k) => PAIRED.includes(im.slot) ? im.slot + '|' + norm(im.name) : k, best = {};
  ch.implants.forEach((im, k) => { const key = pairOf(im, k); if (best[key] == null || im.tier > ch.implants[best[key]].tier) best[key] = k; });
  const imps = ch.implants.map((im, k) => {
    const x = implantInfo(im);
    if (best[pairOf(im, k)] !== k) return x;
    cdr += x.cdr; loadPct += x.loadPct;
    if (im.oc) add('cost.tecnologia', -1, im.name + ' (Overclock)');
    for (const m of x.mods) {
      const t = resolveTarget(m.target, ch.skills);
      if (!t) continue;
      if (t === 'dur') { if (m.when) durBonus[norm(m.when)] = (durBonus[norm(m.when)] || 0) + m.v; continue; }
      // Un número sin signo solo fija RAM/Icewall del sistema operativo ("5 PA" en armas es el coste del ataque).
      if (m.set) { if (['ram', 'icewall'].includes(t) && (!sets[t] || m.v > sets[t].v)) sets[t] = {v: m.v, int10: m.int10, src: im.name}; continue; }
      // En implantes los negativos son para el enemigo ("-15 RD" perforación), salvo los costos propios ("-1 PA Pelea").
      if (m.v < 0 && !t.startsWith('cost.')) continue;
      const when = m.when || x.when;
      if (when ? active(when) : (!x.dur || im.on > 0)) add(t, m.v, im.name);
    }
    return x;
  });
  for (const me of ch.merits) for (const m of parseEffect(me.desc).mods) {
    const t = resolveTarget(m.target, ch.skills);
    if (t && t !== 'dur' && !m.set) add(t, m.v * (me.ranks || 1), me.name);
  }
  cdr = Math.min(100, cdr);
  imps.forEach((x, i) => { x.dur = x.dur == null ? null : x.dur + (durBonus[norm(ch.implants[i].name)] || 0);
    x.cdEff = x.cd == null ? null : Math.ceil(x.cd * (1 - cdr / 100)); });

  const raw = {}, tot = {}, attrs = {};
  for (const [k] of ATTRS) {
    raw[k] = (+ch.attrs[k].ini || 0) + (+ch.attrs[k].lvl || 0);
    attrs[k] = {base: raw[k], mod: sum(mods[k]), src: mods[k] || []};
    attrs[k].total = tot[k] = raw[k] + attrs[k].mod;
  }
  for (const k in sets) if (sets[k].int10) sets[k].v += F(tot.int / 10); // "RAM 5+INT/10" del cyberdeck
  // Base: fórmula con características sin modificar. +/-: diferencia por características modificadas + bonos directos.
  const part = (fn, key, extra = []) => {
    const base = F(fn(raw, ch)) + (sets[key]?.v || 0), delta = F(fn(tot, ch)) - F(fn(raw, ch));
    const src = [...(sets[key] ? [{v: sets[key].v, src: sets[key].src + ' (base)'}] : []),
      ...(delta ? [{v: delta, src: 'Características modificadas'}] : []), ...(mods[key] || []), ...extra];
    const mod = delta + sum(mods[key]) + sum(extra);
    return {base, mod, total: base + mod, src};
  };
  const def = Object.fromEntries(DEFENSES.map(([k, , , fn]) => [k, part(fn, k)]));
  const sec = Object.fromEntries(SECONDARY.map(([k, , , fn]) => [k, part(fn, k)]));
  if (hasMerit(ch, 'fuerza de voluntad')) { // duplica la Resolución máxima
    const r = sec.resolucion, v = r.total;
    r.mod += v; r.total += v; r.src.push({v, src: 'Fuerza de voluntad (×2)'});
  }
  const rd = Object.fromEntries(RD.map(([k]) => [k, part(() => +ch.armor[k] || 0, 'rd.' + k, mods['rd.all'])]));
  const professional = hasMerit(ch, 'el profesional'); // duplica el crítico
  const skills = ch.skills.map(s => {
    const p = part(a => (a[s.a] + a[s.b]) / 5 + 10, 'skill:' + norm(s.name));
    const own = (F(+s.mod) || 0) * (s.spec ? 2 : 1);
    if (s.spec) p.src.push({v: 20, src: 'Especialidad'});
    if (own) p.src.push({v: own, src: s.spec ? 'Puntos ×2 (especialidad)' : 'Puntos asignados'});
    p.mod += own + (s.spec ? 20 : 0);
    p.total = p.base + p.mod;
    p.crit = (F(p.total / 10) + sum(mods.crit) + sum(mods['crit:' + norm(s.name)])) * (professional ? 2 : 1);
    return p;
  });
  // Carga de implantes = su costo al tier instalado, con reducciones tipo Chrome Compressor. No depende de la humanidad.
  // El mismo implante en ambos brazos, manos o piernas es un par: su costo cuenta una vez (el del tier más alto).
  const cost = Object.values(best).reduce((t, k) => t + (+ch.implants[k].costs?.[ch.implants[k].tier - 1] || 0), 0);
  const load = {implants: F(cost * Math.max(0, 1 - loadPct / 100)), pct: loadPct};
  const lost = +ch.strain || 0, current = Math.max(0, sec.humanidad.total - lost), over = load.implants - current;
  return {
    raw, attrs, def, sec, rd, skills, imps, cdr,
    // Usar Estilo en lugar de otra habilidad: se tira con la menor de las dos más este bono (Viviendo al límite).
    styleBonus: sum(mods.estilo),
    // Cambios en el costo de acciones: PA por habilidad, recarga, Lock, Carga Tech; turnos de Lock y duración/RAM de quickhacks.
    costs: Object.fromEntries(['pelea', 'punteria', 'tecnologia', 'recarga', 'lock', 'cargatech', 'lockturns', 'hackdur', 'hackram']
      .map(k => [k, {v: sum(mods['cost.' + k]), src: mods['cost.' + k] || []}])),
    halfReload: hasMerit(ch, 'recarga tactica'), drawCut: hasMerit(ch, 'siempre listo') ? 2 : 0,
    points: {
      ini: {avail: INITIAL_POINTS, spent: ATTRS.reduce((t, [k]) => t + (+ch.attrs[k].ini || 0), 0)},
      attr: {avail: LEVEL_POINTS * (ch.level - 1) + sum(mods.pts), spent: ATTRS.reduce((t, [k]) => t + (+ch.attrs[k].lvl || 0), 0)},
      // Iniciales INT/2+30 al crear, más PH × NV por cada nivel subido.
      skill: {avail: F(raw.int / 2 + 30) + sec.ph.total * (ch.level - 1), spent: ch.skills.reduce((t, s) => t + (F(+s.mod) || 0), 0)},
    },
    merits: {count: ch.merits.reduce((t, m) => t + (m.ranks || 1), 0), max: Math.min(ch.level, 10)},
    load,
    // Humanidad actual = máxima − perdida. Si la carga de implantes la supera: cyberpsicosis nivel 1 (1–10), 2 (11–20), 3 (21 o más).
    humanity: {max: sec.humanidad.total, lost, current, over: Math.max(0, over), psychosis: over > 0 ? Math.min(3, Math.ceil(over / 10)) : 0},
  };
}

// Devuelve los requisitos que no se cumplen ("DES 60", "Pelea: Agarres 40"); lo desconocido se ignora.
function unmetReqs(req, ch, sh) {
  return String(req || '').split(',').filter(part => {
    const m = part.trim().match(/^(.+?)\s+(\d+)$/);
    if (!m) return false;
    const key = norm(m[1]).split(':')[0].trim();
    const at = ATTRS.find(a => norm(a[2]) === key || norm(a[1]) === key);
    const si = ch.skills.findIndex(s => norm(s.name) === key);
    const de = DEFENSES.find(d => norm(d[1]) === key);
    const val = at ? sh.attrs[at[0]].total : si >= 0 ? sh.skills[si].total : de ? sh.def[de[0]].total : null;
    return val != null && val < +m[2];
  }).map(s => s.trim());
}

// Activar en enfriamiento ("forzar") se puede, a cambio de perder 5 de humanidad (3 con CHOOH2).
const forceCost = ch => hasMerit(ch, 'chooh2') ? 3 : 5;
// Implantes experimentales (ej. Chimera, "-3 Humanidad") cuestan humanidad en cada activación.
const humCost = im => +(String(im.desc || '').match(/-(\d+)\s*humanidad/i)?.[1] || 0);
function activate(ch, i, force = false) {
  const im = ch.implants[i], x = compute(ch).imps[i];
  if (!x.dur || im.on > 0 || (im.cdLeft > 0 && !force)) return false;
  const cost = humCost(im) + (im.cdLeft > 0 ? forceCost(ch) : 0);
  im.undo = {round: ch.round, cdLeft: im.cdLeft, cost}; // para deshacer una activación accidental en el mismo turno
  ch.strain = (+ch.strain || 0) + cost; im.cdLeft = 0;
  im.on = x.dur;
  return true;
}

// Deshacer una activación accidental: solo en el mismo turno; vuelve todo como estaba (enfriamiento y la carga que sumó).
// En el juego no se puede cancelar un implante a voluntad.
const canUndo = (ch, im) => im.on > 0 && im.undo?.round === ch.round;
function undoActivate(ch, i) {
  const im = ch.implants[i];
  if (!canUndo(ch, im)) return false;
  ch.strain = Math.max(0, (+ch.strain || 0) - (im.undo.cost || 0));
  im.on = 0; im.cdLeft = im.undo.cdLeft; im.undo = null;
  return true;
}

// Avanza un turno: baja cooldowns, termina efectos (que pasan a cooldown) y dispara "Se activa al terminar X".
// Overclock de un cyberdeck: se prende y apaga a mano. Activo da −1 PA Tecnología y cuesta 3 de humanidad por turno
// (al activarlo y en cada turno nuevo). Apagarlo en el mismo turno en que se prendió devuelve esos 3.
const OVERCLOCK_COST = 3;
const isOverclock = im => /cyberdeck overclock/i.test(im.desc || '');
function toggleOverclock(ch, i) {
  const im = ch.implants[i];
  if (!isOverclock(im)) return false;
  if (!im.oc) { im.oc = ch.round; ch.strain = (+ch.strain || 0) + OVERCLOCK_COST; return true; }
  if (im.oc === ch.round) ch.strain = Math.max(0, (+ch.strain || 0) - OVERCLOCK_COST);
  im.oc = 0;
  return true;
}

function nextTurn(ch) {
  const sh = compute(ch), ended = [];
  for (const im of ch.implants) if (im.oc) ch.strain = (+ch.strain || 0) + OVERCLOCK_COST;
  ch.implants.forEach((im, i) => {
    if (im.on > 0) {
      if (--im.on === 0) { im.cdLeft = sh.imps[i].cdEff || 0; ended.push(norm(im.name)); }
    } else if (im.cdLeft > 0) im.cdLeft--;
  });
  ch.implants.forEach((im, i) => {
    const t = sh.imps[i].trigger;
    if (t && ended.includes(t) && !im.on && !im.cdLeft) im.on = sh.imps[i].dur || 1;
  });
  ch.round = (ch.round || 1) + 1;
  ch.paUsed = 0; // los PA se recuperan cada turno
}

const slotUse = (ch, slot) => ch.implants.filter(i => i.slot === slot).length;
const slotFull = (ch, slot) => slotUse(ch, slot) >= (SLOT_LIMITS[slot] ?? Infinity);
// Motivo por el que no se puede instalar (o null): espacio lleno o implante que va en un solo miembro.
const cantInstall = (ch, im) => slotFull(ch, im.slot) ? `${im.slot}: ya tenés el máximo (${SLOT_LIMITS[im.slot]})`
  : SINGLE.includes(norm(im.name)) && ch.implants.some(i => norm(i.name) === norm(im.name)) ? `${im.name} solo se puede tener en un miembro` : null;

// ---------- Inventario ----------
// Desplegable de Equipo al que va cada objeto (armas, consumibles, accesorios, quickhacks u otros).
const groupOf = it => it.kind === 'weapon' ? 'weapons' : /^consumible/i.test(it.cat) ? 'consum' : /^mejoras/i.test(it.cat) ? 'mods' : /^quickhack/i.test(it.cat) ? 'hacks' : 'other';
// "+N Crítico" de las mejoras montadas; el "Crítico Auto" de los estabilizadores es solo para fuego automático.
const modCrit = w => (w.mods || []).reduce((n, m) => n + (+String(m.attrs?.Efecto || m.notes || '').match(/\+(\d+)\s*cr[ií]tico(?!\s*auto)/i)?.[1] || 0), 0);
// "18/30" + "3d6/d6" -> "18+3d6 / 30+d6" (un valor por modo de disparo), más los dados elementales.
function damage(w) {
  const dice = String(w.dados || '').split('/');
  const modes = String(w.base || '').split('/').map((b, i) => [b.trim(), (dice[i] || '').trim()].filter(Boolean).join('+')).filter(Boolean);
  return [modes.join(' / ') || '—', ...(w.elem || []).filter(e => e.dados).map(e => `${e.dados} ${e.tipo.toLowerCase()}`)].join(' + ');
}

// PA de un arma con los costos aplicados. Formato del Excel: S6 (disparo), A4 (auto), R7x3 (ráfaga), C2 (Carga Tech),
// L4x2T (Lock: 4 PA, dura 2 turnos); en cuerpo a cuerpo un número solo. Ningún costo baja de 1 PA.
const atLeast1 = n => Math.max(1, n);
function weaponCosts(w, sh) {
  const c = sh.costs, skill = c[norm(w.skill)]?.v || 0;
  const pa = String(w.pa ?? '').replace(/([SARCL]?)(\d+)(?:x(\d+)(T?))?/g, (all, kind, n, times, turns) => {
    const cut = kind === 'L' ? c.lock.v : kind === 'C' ? c.cargatech.v : skill;
    return kind + atLeast1(+n + cut) + (times ? 'x' + (turns ? +times + c.lockturns.v : times) + turns : '');
  });
  const rec = String(w.rec ?? '').replace(/^\d+/, n => { const r = atLeast1(+n + c.recarga.v); return atLeast1(sh.halfReload ? F(r / 2) : r); });
  const draw = String(w.desenfundar ?? '').replace(/^\d+$/, n => atLeast1(n - sh.drawCut));
  return {pa, rec, desenfundar: draw};
}
// PA, RAM y duración de un quickhack con los costos aplicados ("3T" + turnos extra).
function hackCosts(attrs, sh) {
  const c = sh.costs, out = {...attrs};
  if (/^\d+$/.test(attrs.PA)) out.PA = String(atLeast1(+attrs.PA + c.tecnologia.v));
  if (/^\d+$/.test(attrs.RAM)) out.RAM = String(atLeast1(+attrs.RAM + c.hackram.v));
  if (/^\d+T$/.test(attrs['Duración'])) out['Duración'] = parseInt(attrs['Duración']) + c.hackdur.v + 'T';
  return out;
}

function blankCharacter() {
  return {v: 3, name: 'Nuevo personaje', player: '', role: '', roleDesc: '', level: 1, exp: 0,
    age: '', height: '', weight: '', profession: '', appearance: '', look: '',
    attrs: Object.fromEntries(ATTRS.map(([k]) => [k, {ini: 0, lvl: 0}])), // el jugador reparte los 320 puntos
    skills: DEFAULT_SKILLS.map(([name, a, b]) => ({name, a, b, mod: 0, spec: false, custom: false})),
    traits: [], merits: [], implants: [], strain: 0, armor: {normal: 0, termal: 0, electrica: 0, quimica: 0, hack: 0},
    items: [], eddies: 0, stats: {vehiculo: 0, equipamiento: 0, economia: 0, cyberware: 0, contactos: 0}, paUsed: 0, initRoll: 0, vitality: 0, luck: 50, resolution: 0, round: 1, inventory: '', roleDetails: '', notes: ''};
}

// Completa campos faltantes (personajes importados o de versiones viejas) sin pisar lo existente.
function normalize(ch) {
  const b = blankCharacter(), out = {...b, ...ch};
  out.attrs = Object.fromEntries(ATTRS.map(([k]) => [k, {...b.attrs[k], ...(ch.attrs?.[k] || {})}]));
  out.armor = {...b.armor, ...(ch.armor || {})};
  out.stats = {...b.stats, ...(ch.stats || {})};
  for (const k of ['skills', 'traits', 'merits', 'implants', 'items']) if (!Array.isArray(out[k])) out[k] = b[k];
  // Los números se fuerzan a número: un JSON importado con texto en su lugar no debe poder meter HTML en la página.
  const num = v => Math.floor(+v) || 0;
  for (const k of ['level', 'exp', 'round', 'paUsed', 'initRoll', 'vitality', 'luck', 'resolution', 'strain', 'eddies']) out[k] = num(out[k]);
  out.level = Math.max(1, out.level); out.round = Math.max(1, out.round);
  for (const k in out.stats) out.stats[k] = num(out.stats[k]);
  out.merits.forEach(m => { m.lvl = num(m.lvl) || 1; m.max = num(m.max) || 1; m.ranks = num(m.ranks) || 1; });
  out.items.forEach(it => { it.qty = num(it.qty); if (it.quality != null) it.quality = num(it.quality); it.quick = !!it.quick; if (it.kind === 'weapon') it.ammo = {normal: 0, termica: 0, electrica: 0, quimica: 0, ...it.ammo}; });
  // Fichas viejas: agrega las habilidades por defecto que falten (ej. Estilo) y convierte la versión personalizada en la estándar.
  for (const s of out.skills) if (norm(s.name) === 'informatica') s.name = 'Tecnología'; // Tecnología reemplaza a Informática
  for (const t of out.traits) if (norm(t.skill) === 'informatica') t.skill = 'Tecnología';
  for (const [name, a, bb] of DEFAULT_SKILLS) {
    const s = out.skills.find(x => norm(x.name) === norm(name));
    if (s) Object.assign(s, {name, a, b: bb, custom: false});
    else out.skills.push({name, a, b: bb, mod: 0, spec: false, custom: false});
  }
  // Implantes del sistema anterior (6 tiers) se quitan: cada jugador reinstala desde el catálogo nuevo.
  out.implants = out.implants.filter(im => im.v === 2);
  out.implants.forEach(im => { im.on = num(im.on); im.cdLeft = num(im.cdLeft); im.oc = num(im.oc); im.tiers = Array.from({length: 3}, (_, i) => im.tiers?.[i] ?? null);
    im.costs = Array.from({length: 3}, (_, i) => num(im.costs?.[i])); im.tier = Math.min(3, Math.max(im.minTier || 1, +im.tier || 1)); });
  return out;
}

globalThis.Rules = {norm, LEVEL_POINTS, TARGETS, SLOT_LIMITS, slotUse, slotFull, cantInstall, ATTRS, DEFENSES, SECONDARY, RD, SLOTS, parseEffect, implantInfo,
  compute, unmetReqs, activate, canUndo, undoActivate, isOverclock, toggleOverclock, OVERCLOCK_COST, forceCost, hasMerit, humCost, nextTurn, weaponCosts, hackCosts, groupOf, modCrit, damage, blankCharacter, normalize};
})();
