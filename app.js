'use strict';
const R = Rules, C = CATALOG, STORE = 'ficha-cyberpunk-v3', OLD = 'vergil-cyberpunk-v2';
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const sg = v => (v >= 0 ? '+' : '') + v;
const $ = id => document.getElementById(id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const clone = x => JSON.parse(JSON.stringify(x));
const ui = {tab: 'combate', edit: -1, editItem: -1, open: {}, pick: {}, slotPick: null};
let db;

// ---------- Datos ----------
const catMerit = name => C.merits.find(m => R.norm(m.name) === R.norm(name));
const ch = () => db.chars[db.current];
const hasMerit = (name, c = ch()) => c.merits.some(m => R.norm(m.name) === R.norm(name));

function fillResources(c) {
  const sh = R.compute(c);
  c.vitality = sh.sec.vitalidad.total; c.resolution = sh.sec.resolucion.total; c.luck = sh.sec.suerte.total;
  return c;
}
// Los méritos del catálogo toman siempre la versión vigente (ej. si el DM cambia un efecto); los personalizados no se tocan.
function refreshMerits(c) { c.merits = c.merits.map(m => (!m.custom && catMerit(m.name)) ? {...catMerit(m.name), ranks: Math.min(m.ranks || 1, catMerit(m.name).max)} : m); return c; }
// Lo mismo con los implantes del catálogo, salvo los editados a mano; se conserva tier y estado de combate.
function refreshImplants(c) {
  c.implants = c.implants.map(im => {
    const cat = !im.custom && C.implants.find(x => x.name === im.name && x.slot === im.slot);
    return cat ? {...clone(cat), tier: Math.min(im.tier, cat.unique ? 1 : 3), on: im.on, cdLeft: im.cdLeft, undo: im.undo} : im;
  });
  return c;
}
const refresh = c => refreshImplants(refreshMerits(c));
function addChar(c) { const id = uid(); db.chars[id] = refresh(R.normalize(c)); db.current = id; }

// Convierte el guardado de la versión anterior (ficha fija de Vergil) al formato genérico.
function fromV2(o) {
  const c = R.blankCharacter();
  Object.assign(c, {name: o.name, player: o.player, role: o.role, roleDesc: o.roleDesc, level: o.level, exp: o.exp,
    vitality: o.vitality, luck: o.luck, resolution: o.resolution, notes: o.notes || ''});
  for (const [k] of R.ATTRS) c.attrs[k].ini = +o.attrs?.[k] || 0;
  for (const s of c.skills) { const id = R.norm(s.name); s.mod = +o.skillMods?.[id] || 0; s.spec = !!o.specialties?.[id]; }
  c.traits = (o.traits || []).map(([text, skill]) => ({text, skill: String(skill).split(' / ')[0]}));
  c.merits = (o.merits || []).map(m => ({...(catMerit(m.name) || {name: m.name, lvl: 1, req: '-', max: 1, desc: m.effect || ''}), ranks: 1}));
  const a = o.armors || {};
  c.armor = {normal: a.normal || 0, termal: a.thermal || 0, electrica: a.electric || 0, quimica: a.chemical || 0};
  return c;
}

function load() {
  try { db = JSON.parse(localStorage.getItem(STORE)); } catch (e) { db = null; }
  if (!db?.chars || !Object.keys(db.chars).length) {
    db = {chars: {}};
    let old = null;
    try { old = JSON.parse(localStorage.getItem(OLD)); } catch (e) { /* sin guardado viejo */ }
    addChar(old?.attrs ? fromV2(old) : fillResources(R.blankCharacter()));
  }
  for (const id in db.chars) clampResources(db.chars[id] = refresh(R.normalize(db.chars[id])));
  if (!db.chars[db.current]) db.current = Object.keys(db.chars)[0];
}
function save() { try { localStorage.setItem(STORE, JSON.stringify(db)); } catch (e) { toast('No se pudo guardar; exportá un respaldo'); } }
function toast(msg, ms = 2600) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), ms); }

// ---------- Helpers de vista ----------
const LABELS = Object.fromEntries([...R.ATTRS.map(a => [a[0], a[1]]), ...R.DEFENSES.map(d => [d[0], d[1]]),
  ...R.SECONDARY.map(s => [s[0], s[1]]), ...R.RD.map(r => ['rd.' + r[0], 'RD ' + r[1]]), ['rd.all', 'RD general'], ['crit', 'Crítico'], ['pts', 'Puntos de característica']]);
const heading = (num, title, sub = '') => `<div class="heading"><div><div class="section-number">${num} // NIGHT CITY</div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div></div>`;
const why = p => esc(p.src.map(s => `${s.src} ${sg(s.v)}`).join('\n'));
const tile = (label, p, extra = '') => `<div class="tile ${p.mod ? 'emph' : ''}" data-a="why" data-why="${why(p)}" title="${why(p)}"><div class="topline">${label}</div><strong class="big mono">${p.total}</strong><div class="below">base ${p.base} · ${sg(p.mod)}${extra}</div></div>`;
const plain = (label, value, sub = '', cls = '') => `<div class="tile ${cls}"><div class="topline">${label}</div><strong class="big mono">${value}</strong><div class="below">${sub}</div></div>`;
const inp = (path, val, type = 'number', more = '') => `<input data-f="${path}" type="${type}" value="${esc(val)}" ${type === 'number' ? 'inputmode="numeric" step="1"' : ''} ${more}>`;
const field = (label, path, val, type = 'text', more = '') => `<div class="field"><label>${label}</label>${inp(path, val, type, more)}</div>`;
const area = (label, path, val, ph = '') => `<div class="field span"><label>${label}</label><textarea data-f="${path}" placeholder="${ph}">${esc(val)}</textarea></div>`;
const attrSelect = (path, val) => `<select data-f="${path}">${R.ATTRS.map(([k, , ab]) => `<option value="${k}" ${k === val ? 'selected' : ''}>${ab}</option>`).join('')}</select>`;
// Valores fijos ("RAM 5+INT/10"): solo cuenta el del tier más alto; el resto se acumula.
const autoChips = (texts, c) => {
  const mods = texts.flatMap(t => R.parseEffect(t).mods);
  return mods.filter((m, i) => !m.set || !mods.slice(i + 1).some(o => o.set && o.target === m.target)).map(m => {
    const label = labelFor(m.target, c);
    return label && m.v > 0 && `${m.set ? m.v + (m.int10 ? '+INT/10' : '') : sg(m.v)} ${label}${m.when ? ' (con ' + m.when + ')' : ''}`;
  }).filter(Boolean);
};
function labelFor(raw, c) {
  const key = R.TARGETS[raw];
  if (key) return key === 'dur' ? 'turno de duración' : LABELS[key];
  const crit = raw.startsWith('critico ') && c.skills.find(x => R.norm(x.name) === raw.slice(8));
  if (crit) return 'Crítico ' + crit.name;
  const s = c.skills.find(x => R.norm(x.name) === raw);
  return s ? s.name : null;
}

// ---------- Pestañas ----------
function renderBrand(c) {
  $('brandName').textContent = (c.name || 'Sin nombre').toUpperCase();
  document.title = `${c.name || 'Ficha'} // NC2099`;
}
const heroCard = c => `<div class="hero" data-mark="// NC2099"><div class="hero-main"><div class="eyebrow">NIGHT CITY</div><h2>${esc(c.name || 'Sin nombre')}</h2><p class="subtitle">${esc([c.player && 'Jugador: ' + c.player, c.role, c.roleDesc].filter(Boolean).join(' · '))}</p>
  <div class="tag-row"><span class="tag lime">NV ${String(c.level).padStart(2, '0')}</span><span class="tag">${c.exp} EXP</span><span class="tag">CYBERWARE // ${String(c.implants.length).padStart(2, '0')}</span></div></div></div>`;

function warnings(c, sh) {
  const warn = [];
  if (sh.points.ini.spent !== sh.points.ini.avail) warn.push(`Características iniciales: ${sh.points.ini.spent} asignados de ${sh.points.ini.avail}.`);
  if (sh.points.attr.spent > sh.points.attr.avail) warn.push(`Características: ${sh.points.attr.spent} puntos por nivel asignados de ${sh.points.attr.avail}.`);
  if (sh.points.skill.spent > sh.points.skill.avail) warn.push(`Habilidades: ${sh.points.skill.spent} PH asignados de ${sh.points.skill.avail}.`);
  if (sh.merits.count > sh.merits.max) warn.push(`Méritos: ${sh.merits.count} de ${sh.merits.max} permitidos.`);
  for (const slot of R.SLOTS) if (R.slotUse(c, slot) > R.SLOT_LIMITS[slot]) warn.push(`${slot}: ${R.slotUse(c, slot)} implantes, el máximo es ${R.SLOT_LIMITS[slot]}.`);
  if (sh.load.used > sh.load.max) warn.push(`Carga ${sh.load.used} supera la humanidad (${sh.load.max}): riesgo de cyberpsicosis.`);
  return warn.map(w => `<div class="hint-bubble warn">${esc(w)}</div>`).join('');
}
// Defensas, RD y secundarias.
const statsBlock = (c, sh) => `<div class="grid four">${R.DEFENSES.map(([k, l, f]) => tile(l, sh.def[k], `<br>${f}`)).join('')}</div>
  <div class="grid four" style="margin-top:10px">${R.RD.map(([k, l]) => tile('RD ' + l, sh.rd[k])).join('')}</div>
  <div class="grid three" style="margin-top:10px">${R.SECONDARY.filter(s => !['ram', 'ramregen', 'icewall'].includes(s[0]) || sh.sec[s[0]].total).map(([k, l, f]) => tile(l, sh.sec[k], `<br>${f}`)).join('')}</div>`;

// Hexágono de características como en la planilla: FUE arriba, DES/PER a la derecha, INT abajo, DET/CON a la izquierda.
const HEX_POS = {fue: [0, -1], des: [0.75, -0.5], per: [0.75, 0.5], int: [0, 1], det: [-0.75, 0.5], con: [-0.75, -0.5]};
function hexFlower(sh) {
  const left = sh.points.ini.avail - sh.points.ini.spent + sh.points.attr.avail - sh.points.attr.spent;
  const cell = ([x, y], inner, cls = '') => `<div class="hex ${cls}" style="--x:${x};--y:${y}"><div>${inner}</div></div>`;
  return `<div class="hexes">${R.ATTRS.map(([k, l, a]) => cell(HEX_POS[k], `<span title="${l}">${a}</span><b>${sh.attrs[k].total}</b><small>${sh.attrs[k].mod ? `${sh.attrs[k].base} ${sg(sh.attrs[k].mod)}` : '&nbsp;'}</small>`)).join('')}
    ${cell([0, 0], `<span>PUNTOS</span><b class="${left < 0 ? 'red' : ''}">${left}</b><small>${left < 0 ? 'te pasaste' : 'por asignar'}</small>`, 'center')}</div>`;
}

const ab = k => R.ATTRS.find(a => a[0] === k)[2];
const formula = s => (s.a === s.b ? `(${ab(s.a)}×2)` : `(${ab(s.a)}+${ab(s.b)})`) + '/5+10';
// Vistas desplegables; recuerdan si estaban abiertas entre redibujos.
const fold = (k, title, body, sub = '') => `<details class="fold" data-k="${k}" ${ui.open[k] ? 'open' : ''}><summary>${title}${sub ? `<span class="fold-sub">${sub}</span>` : ''}</summary><div class="fold-body">${body}</div></details>`;
const counter = (label, x, sub) => { const left = x.avail - x.spent; return plain(label, `${x.spent}/${x.avail}`, left ? (left < 0 ? `Te pasaste ${-left}` : `Quedan ${left}`) + ' · ' + sub : sub, left < 0 ? 'bad' : left ? 'emph' : ''); };

// ---------- Personaje: características, habilidades, méritos, rasgos ----------
function attrsBody(c, sh) {
  const pa = sh.points.attr;
  return hexFlower(sh) + `<div class="grid two">${counter('Iniciales', sh.points.ini, 'al crear el personaje')}${counter('Por nivel', pa, `${R.LEVEL_POINTS} × ${c.level - 1} niveles${pa.avail !== R.LEVEL_POINTS * (c.level - 1) ? ' + méritos' : ''}`)}</div>
    <div class="card"><div class="attr-row head"><span>CARACT.</span><span>INICIAL</span><span>POR NIVEL</span><span>+/-</span><span>TOTAL</span></div>${R.ATTRS.map(([k, l, a]) => `<div class="attr-row"><strong title="${l}">${a}</strong>${inp(`attrs.${k}.ini`, c.attrs[k].ini, 'number', 'min="0"')}${inp(`attrs.${k}.lvl`, c.attrs[k].lvl, 'number', 'min="0"')}<span class="yellow mono" title="${why(sh.attrs[k])}">${sg(sh.attrs[k].mod)}</span><b class="mono">${sh.attrs[k].total}</b></div>`).join('')}</div>`;
}
function skillsBody(c, sh) {
  const pts = sh.points.skill;
  const rows = c.skills.map((s, i) => {
    const p = sh.skills[i];
    const head = s.custom
      ? `<div class="custom-skill">${inp(`skills.${i}.name`, s.name, 'text', 'aria-label="Nombre"')}<div class="pair">(${attrSelect(`skills.${i}.a`, s.a)}+${attrSelect(`skills.${i}.b`, s.b)})/5+10</div><div class="skill-formula">${formula(s)} · para ×2 elegí el mismo atributo dos veces</div></div>`
      : `<div class="skill-name">${esc(s.name)}${s.spec ? ' <span class="yellow">★</span>' : ''}</div><div class="skill-formula">${formula(s)}</div>`;
    return `<div class="skill-row"><div>${head}<div class="skill-note">base ${p.base} · ${p.src.map(x => `${esc(x.src)} ${sg(x.v)}`).join(' · ') || 'sin modificadores'}</div>
      <div class="row-tools"><label class="check-inline"><input type="checkbox" data-f="skills.${i}.spec" ${s.spec ? 'checked' : ''}> Especialidad</label>${s.custom ? `<button class="btn tiny ghost" data-a="delSkill" data-i="${i}">Quitar</button>` : ''}</div></div>
      ${inp(`skills.${i}.mod`, s.mod, 'number', `aria-label="Puntos en ${esc(s.name)}"`)}<div class="skill-score ${s.spec ? 'yellow' : ''}">${p.total}</div><div class="skill-score">${p.crit}</div></div>`;
  }).join('');
  return `<p class="help">La base sale de la fórmula. Vos asignás los puntos (+/-); especialidad suma +20 y duplica tus puntos.</p>
    <div class="grid three">${plain('PH por nivel', sh.sec.ph.total, 'INT/5+5')}${plain('PH disponibles', pts.avail, `INT/2+30 + PH × ${c.level - 1} niveles`)}${plain('PH asignados', pts.spent, pts.spent > pts.avail ? 'Te pasaste' : `Quedan ${pts.avail - pts.spent}`, pts.spent > pts.avail ? 'bad' : 'emph')}</div>
    <div class="card"><div class="skill-headers"><span style="text-align:left">HABILIDAD</span><span>PUNTOS</span><span>TOTAL</span><span>CRÍT.</span></div>${rows}
    <div class="actions" style="margin-top:12px"><button class="btn" data-a="addSkill">+ Agregar habilidad</button></div></div>`;
}
function meritsBody(c, sh) {
  const lvls = [...new Set(C.merits.map(m => m.lvl))];
  const merits = c.merits.map((m, i) => {
    const bad = [...R.unmetReqs(m.req, c, sh), ...(m.lvl > c.level ? [`nivel ${m.lvl}`] : [])];
    const chips = autoChips([m.desc], c);
    return `<div class="merit"><div class="row"><div><span class="pill">N${m.lvl}</span> <b>${esc(m.name)}</b>${m.req && m.req !== '-' ? ` <span class="muted small">req. ${esc(m.req)}</span>` : ''}</div><div class="actions">${m.max > 1 ? `<button class="btn tiny" data-a="rank" data-i="${i}" data-v="-1">−</button><span class="pill">${m.ranks}/${m.max}</span><button class="btn tiny" data-a="rank" data-i="${i}" data-v="1">+</button>` : ''}<button class="btn tiny ghost" data-a="delMerit" data-i="${i}" aria-label="Quitar mérito">✕</button></div></div>
      ${bad.length ? `<div class="red small">No cumple: ${esc(bad.join(', '))}</div>` : ''}
      ${m.custom ? `<div class="field-grid" style="margin-top:8px">${field('Nombre', `merits.${i}.name`, m.name)}${field('Efecto', `merits.${i}.desc`, m.desc)}</div>` : `<div class="help">${esc(m.desc)}</div>`}
      ${chips.length ? `<div class="chips">${chips.map(t => `<span class="pill on">${esc(t)}${m.ranks > 1 ? ' ×' + m.ranks : ''}</span>`).join('')}</div>` : ''}</div>`;
  }).join('');
  return `<div class="card">${merits || '<p class="empty">Sin méritos.</p>'}<label style="margin-top:12px">Agregar mérito</label><div class="select-roll"><select id="addMerit"><option value="">Elegí…</option>${lvls.map(l => `<optgroup label="Nivel ${l}">${C.merits.filter(m => m.lvl === l).map(m => opt('addMerit', m.name, m.name, l > c.level)).join('')}</optgroup>`).join('')}<option value="*">Personalizado…</option></select><button class="btn primary" data-a="addMerit">Agregar</button></div>${meritPreview(c, sh)}</div>`;
}
function traitsBody(c) {
  const skillOpts = sel => c.skills.map(s => `<option ${s.name === sel ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  return `<p class="help">Suman +20 a la tirada cuando aplican.</p><div class="card">${c.traits.map((t, i) => `<div class="trait-row">${inp(`traits.${i}.text`, t.text, 'text', 'placeholder="Ej: Especialidad en Pelea con armas grandes"')}<select data-f="traits.${i}.skill">${skillOpts(t.skill)}</select><button class="btn tiny ghost" data-a="delTrait" data-i="${i}" aria-label="Quitar rasgo">✕</button></div>`).join('') || '<p class="empty">Sin rasgos.</p>'}
    <div class="actions" style="margin-top:12px"><button class="btn" data-a="addTrait">+ Agregar rasgo</button></div></div>`;
}
function renderPersonaje(c, sh) {
  const pts = sh.points, attrLeft = pts.ini.avail - pts.ini.spent + pts.attr.avail - pts.attr.spent, skillLeft = pts.skill.avail - pts.skill.spent;
  return heading('01', 'Características y habilidades') + warnings(c, sh) +
    fold('attrs', 'Características', attrsBody(c, sh), attrLeft ? `${attrLeft} por asignar` : '') +
    fold('skills', 'Habilidades', skillsBody(c, sh), skillLeft ? `${skillLeft} PH por asignar` : '') +
    fold('merits', 'Méritos', meritsBody(c, sh), `${sh.merits.count}/${sh.merits.max}`) +
    fold('traits', 'Rasgos y especialidades', traitsBody(c), String(c.traits.length)) +
    fold('stats', 'Defensas y secundarias', statsBlock(c, sh));
}

// ---------- Combate ----------
function renderCombat(c, sh) {
  const active = sortedImplants(c).map(([im, i]) => [im, sh.imps[i], i]).filter(([, x]) => x.dur);
  const half = (merit, v) => hasMerit(merit) ? Math.ceil(v / 2) : v;
  const res = (id, label, max, btns, foot) => `<div class="resource-card"><h3>${label}</h3><div class="number">${c[id]} <span class="muted small">/ ${max}</span></div><div class="mini-bar"><div class="mini-fill" style="width:${Math.max(0, Math.min(100, c[id] / Math.max(1, max) * 100))}%"></div></div><div class="stat-footer">${foot}</div><div class="resource-buttons">${btns.map(([v, l]) => `<button class="btn tiny" data-a="res" data-id="${id}" data-v="${v}" ${v < 0 && c[id] < -v ? 'disabled' : ''}>${l || sg(v)}</button>`).join('')}</div></div>`;
  const pa = sh.sec.pa.total;
  return warnings(c, sh) +
    `<div class="combat-head"><div class="row wrap"><div><div class="eyebrow">ENCUENTRO ACTUAL</div><div class="round-number">TURNO <span class="yellow">${c.round}</span></div></div><div class="actions"><button class="btn primary" data-a="nextTurn">Siguiente turno →</button><button class="btn ghost" data-a="resetCombat">Reiniciar</button></div></div></div>` +
    `<div class="grid four"><div class="tile emph"><div class="topline">PA del turno</div><strong class="big mono">${pa - c.paUsed}<span class="muted small">/${pa}</span></strong><div class="below tile-buttons"><button class="btn tiny" data-a="pa" data-v="1" aria-label="Gastar 1 PA">−1</button><button class="btn tiny" data-a="pa" data-v="-1" aria-label="Devolver 1 PA">+1</button></div></div>${tile('Reflejos', sh.def.reflejos)}${tile('Evasión', sh.def.evasion)}<div class="tile emph"><div class="topline">Iniciativa</div><strong class="big mono">${sh.sec.iniciativa.total + (+c.initRoll || 0)}</strong><div class="below">${sh.sec.iniciativa.total} + d10 <select data-f="initRoll" aria-label="Resultado del d10 de iniciativa" style="width:auto;padding:4px 8px;display:inline-block">${['—', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((l, v) => `<option value="${v}" ${v === (+c.initRoll || 0) ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div></div>` +
    combatPreviews(c, sh) +
    heading('01', 'Implantes activables', sh.cdr ? `Reducción de cooldown: ${sh.cdr}%` : '') +
    `<div class="card">${active.map(([im, x, i]) => `<div class="combat-implant"><div><div class="title">${esc(im.name)}</div><div style="margin-top:7px">${im.on ? `<span class="pill on">ACTIVO · ${im.on}T</span>` : im.cdLeft ? `<span class="pill cool">CD · ${im.cdLeft}T</span>` : '<span class="pill ready">LISTO</span>'} <span class="pill">D ${x.dur}T / CD ${x.cdEff}T</span>${x.trigger ? ` <span class="pill">auto tras ${esc(x.trigger)}</span>` : ''}${R.humCost(im) ? ` <span class="pill cool">−${R.humCost(im)} humanidad por uso</span>` : ''}</div></div><div class="buttonish">${im.cdLeft && !im.on ? `<button class="btn tiny danger" data-a="activate" data-i="${i}" data-force="1">Forzar (+${R.FORCE_COST + R.humCost(im)} carga)</button>` : im.on ? (R.canUndo(c, im) ? `<button class="btn tiny ghost" data-a="undoActivate" data-i="${i}">Deshacer</button>` : `<button class="btn tiny" disabled>Activo</button>`) : `<button class="btn tiny primary" data-a="activate" data-i="${i}">Activar</button>`}</div></div>`).join('') || '<p class="empty">Ningún implante tiene duración (D) y enfriamiento (CD).</p>'}</div>` +
    heading('02', 'Recursos') + `<div class="grid two">
      ${res('vitality', 'Vitalidad', sh.sec.vitalidad.total, [[-10], [-1], [1], [10]], `Curación ${sh.sec.curacion.total} por turno`)}
      ${res('luck', 'Suerte', sh.sec.suerte.total, [[-half('Tocado por la fortuna', 5), `Retirar fallo −${half('Tocado por la fortuna', 5)}`], [-half('Tocado por la fortuna', 10), `Retirar pifia −${half('Tocado por la fortuna', 10)}`], [1], [5]], 'Se regenera aceptando pifias')}
      <div class="resource-card"><h3>Carga / Humanidad</h3><div class="number ${sh.load.used > sh.load.max ? 'red' : ''}">${sh.load.used} <span class="muted small">/ ${sh.load.max}</span></div><div class="mini-bar"><div class="mini-fill" style="width:${Math.min(100, sh.load.used / Math.max(1, sh.load.max) * 100)}%;${sh.load.used > sh.load.max ? 'background:var(--red)' : ''}"></div></div><div class="stat-footer">Implantes ${sh.load.implants} + situaciones ${sh.load.strain} · nunca baja de la carga de implantes</div><div class="resource-buttons"><button class="btn tiny" data-a="res" data-id="strain" data-v="-1" ${sh.load.strain ? '' : 'disabled'}>−1</button><button class="btn tiny" data-a="res" data-id="strain" data-v="1">+1</button><button class="btn tiny" data-a="res" data-id="strain" data-v="5">+5</button></div></div>
      ${res('resolution', 'Resolución', sh.sec.resolucion.total, [[-1, 'Éxito automático −1'], [-2, 'Pifia → éxito −2'], [1]], 'Se recupera cumpliendo el rol del personaje')}
      <div class="resource-card"><h3>Resistencias</h3>${R.RD.map(([k, l]) => `<div class="readonly-stat"><strong>${l}</strong><b>${sh.rd[k].total}</b></div>`).join('')}</div></div>`;
}

// Tiers con texto (un chip solo tiene T1); un implante personalizado vacío muestra los 6.
const tierList = im => { const l = [1, 2, 3].filter(t => im.tiers[t - 1]); return l.length ? l : [1, 2, 3]; };
const slotLabel = (c, slot) => R.SLOT_LIMITS[slot] === Infinity ? '' : ` (${R.slotUse(c, slot)}/${R.SLOT_LIMITS[slot]})`;
// Instalados en el mismo orden que la lista del catálogo (por ranura); los personalizados al final de su ranura.
const sortedImplants = c => c.implants.map((im, i) => [im, i]).sort(([a, i], [b, j]) => {
  const pos = im => [R.SLOTS.indexOf(im.slot), (k => k < 0 ? 1e9 : k)(C.implants.findIndex(x => x.name === im.name && x.slot === im.slot))];
  const [sa, ca] = pos(a), [sb, cb] = pos(b);
  return sa - sb || ca - cb || i - j;
});
// Vistas previas de lo elegido en una lista, antes de agregarlo.
const opt = (id, v, label, disabled) => `<option value="${esc(v)}" ${String(ui.pick[id]) === String(v) ? 'selected' : ''} ${disabled ? 'disabled' : ''}>${esc(label)}</option>`;
const preview = body => `<div class="preview">${body}</div>`;
function implantPreview(c) {
  const m = C.implants[ui.pick.addImplant];
  if (!m || ui.pick.addImplant === '' || ui.pick.addImplant === '*') return '';
  const why = R.cantInstall(c, m), when = R.implantInfo({...m, tier: 3}).when;
  return preview(`<div class="eyebrow" style="color:var(--muted);font-size:9px">${esc(m.slot).toUpperCase()}</div><b>${esc(m.name)}</b>${m.desc ? `<div class="help">${esc(m.desc)}</div>` : ''}
    ${why ? `<div class="red small">${esc(why)}</div>` : ''}${when ? `<div class="help">Sus efectos solo valen con ${esc(when)} activo.</div>` : ''}
    <ul class="effect-list">${m.tiers.map((t, k) => t ? `<li><strong>T${k + 1}</strong> · Humanidad ${m.costs[k]}${m.prices[k] ? ` · ${m.prices[k].toLocaleString('es-AR')} €$` : ''}<br>${esc(t)}</li>` : '').join('')}</ul>`);
}
function itemPreview(c, sh, id) {
  const x = C.items[ui.pick[id]];
  if (!x || ui.pick[id] === '' || ui.pick[id] == null) return '';
  const body = x.kind === 'weapon' ? weaponKv({...blankWeapon(), skill: 'Puntería', ...x}, c, sh) : kv(Object.entries(x.attrs || {}));
  return preview(`<div class="eyebrow" style="color:var(--muted);font-size:9px">${esc(x.cat).toUpperCase()}</div><b>${esc(x.name)}</b>${body}${x.notes ? `<div class="help">${esc(x.notes)}</div>` : ''}`);
}
function meritPreview(c, sh) {
  const m = ui.pick.addMerit && catMerit(ui.pick.addMerit);
  if (!m) return '';
  const bad = [...R.unmetReqs(m.req, c, sh), ...(m.lvl > c.level ? [`nivel ${m.lvl}`] : [])];
  return preview(`<span class="pill">N${m.lvl}</span> <b>${esc(m.name)}</b>${m.req && m.req !== '-' ? ` <span class="muted small">req. ${esc(m.req)}</span>` : ''}${m.max > 1 ? ` <span class="muted small">· hasta ${m.max} rangos</span>` : ''}
    <div class="help">${esc(m.desc)}</div>${bad.length ? `<div class="red small">No cumple: ${esc(bad.join(', '))}</div>` : ''}`);
}

function implantCard(c, sh, im, i) {
  const x = sh.imps[i], edit = ui.edit === i, chips = autoChips(im.tiers.slice(0, im.tier).filter(Boolean), c);
  const price = im.prices?.[im.tier] || 0;
  return `<div class="implant"><div class="implant-top"><div><h3>${esc(im.name)}</h3>${im.desc ? `<div class="help">${esc(im.desc)}</div>` : ''}<small>Tier ${im.unique ? 'U (único)' : im.tier} · Humanidad ${im.costs[im.tier - 1]}${x.dur ? ` · D ${x.dur}T / CD ${x.cdEff}T` : ''}</small></div><div class="actions"><button class="btn tiny" data-a="editImp" data-i="${i}">${edit ? 'Listo' : 'Editar'}</button><button class="btn tiny danger" data-a="delImp" data-i="${i}">Quitar</button></div></div>
        <div class="tier-wrap">${tierList(im).map(t => `<button class="tier-dot ${t === im.tier ? 'selected' : t < im.tier ? 'past' : ''}" data-a="tier" data-i="${i}" data-v="${t}" aria-label="Tier ${t}">${im.unique ? 'U' : t}</button>`).join('')}</div>
        ${chips.length ? `<div class="chips">${chips.map(t => `<span class="pill on">${esc(t)}</span>`).join('')}${x.dur ? '<span class="pill">solo activo</span>' : ''}${x.when ? `<span class="pill">solo con ${esc(x.when)} activo</span>` : ''}</div>` : ''}
        ${edit ? `<div class="field-grid" style="margin-top:12px">${field('Nombre', `implants.${i}.name`, im.name)}<div class="field"><label>Ranura</label><select data-f="implants.${i}.slot">${R.SLOTS.map(s => `<option ${s === im.slot ? 'selected' : R.slotFull(c, s) ? 'disabled' : ''}>${s}${slotLabel(c, s)}</option>`).join('')}</select></div>${im.costs.map((v, k) => field(`Humanidad T${k + 1}`, `implants.${i}.costs.${k}`, v, 'number')).join('')}
          ${im.tiers.map((t, k) => area(`Tier ${k + 1}`, `implants.${i}.tiers.${k}`, t || '', 'Ej: +10 Reflejos, D 2T, CD 6T')).join('')}</div>
          <p class="help">Se aplica solo lo escrito como “+N Objetivo” (Percepción, Reflejos, PA, RD, Pelea…). “D 2T, CD 6T” lo vuelve activable: sus bonos valen solo activo. “+N X al usar Kerenzikov” vale con ese implante activo. “RAM N+INT/10” fija la RAM base. Los efectos de cada tier se suman.</p>`
        : `<ul class="effect-list">${im.tiers.map((t, k) => k < im.tier && t ? `<li><strong>T${k + 1}:</strong> ${esc(t)}</li>` : '').join('')}</ul>${im.tier < 3 && im.tiers[im.tier] ? `<div class="next-tier"><b>Tier ${im.tier + 1}:</b> ${esc(im.tiers[im.tier])}${price ? ` · <span class="yellow">${price.toLocaleString('es-AR')} €$</span>` : ''}</div>` : ''}`}</div>`;
}
// Cada ubicación muestra sus casilleros: los ocupados con su implante y los libres vacíos (tocar uno abre la lista de esa ubicación).
function slotPicker(c, slot) {
  const l = C.implants.filter(i => i.slot === slot);
  return `<div class="slot-pick"><div class="select-roll"><select id="addImplant"><option value="">Elegí implante de ${esc(slot)}…</option>${l.map(i => opt('addImplant', C.implants.indexOf(i), i.name, R.cantInstall(c, i))).join('')}<option value="*">Personalizado…</option></select><button class="btn primary" data-a="addImplant">Instalar</button></div>
    ${implantPreview(c)}<div class="actions" style="margin-top:8px"><button class="btn tiny ghost" data-a="pickSlot">Cancelar</button></div></div>`;
}
function implantsBody(c, sh) {
  const byName = sortedImplants(c);
  return `<p class="help">Los efectos “+N Algo” se aplican solos al +/- que corresponda. Lo condicional queda como texto.</p>` +
    `<div class="grid four">${plain('Carga / Humanidad', `${sh.load.used}/${sh.load.max}`, `implantes ${sh.load.implants}${sh.load.pct ? ` (−${sh.load.pct}%)` : ''} + situaciones ${sh.load.strain}`, sh.load.used > sh.load.max ? 'bad' : 'emph')}${plain('Enfriamiento', `−${sh.cdr}%`, 'cooldowns')}${tile('RAM', sh.sec.ram)}${tile('ICE', sh.sec.icewall)}</div>
    <div class="mini-bar" style="height:8px;margin:13px 0"><div class="mini-fill" style="width:${Math.min(100, sh.load.used / Math.max(1, sh.load.max) * 100)}%;background:${sh.load.used > sh.load.max ? 'var(--red)' : 'var(--yellow)'}"></div></div>` +
    R.SLOTS.map(slot => {
      const mine = byName.filter(([im]) => im.slot === slot), lim = R.SLOT_LIMITS[slot];
      const free = Math.max(0, (lim === Infinity ? mine.length + 1 : lim) - mine.length);
      const ghosts = Array.from({length: free}, (_, k) => ui.slotPick === slot && k === 0 ? slotPicker(c, slot)
        : `<button class="slot-empty" data-a="pickSlot" data-slot="${esc(slot)}"><span class="sk-line"></span><span class="sk-line short"></span><span class="sk-label">+ Espacio libre</span></button>`).join('');
      return `<div class="slot-group"><div class="slot-head"><span>${esc(slot)}</span><span class="muted">${lim === Infinity ? mine.length : `${mine.length}/${lim}`}</span></div>${mine.map(([im, i]) => implantCard(c, sh, im, i)).join('')}${ghosts}</div>`;
    }).join('');
}

const STATS = [['vehiculo', 'Vehículo'], ['equipamiento', 'Equipamiento'], ['economia', 'Economía'], ['cyberware', 'Cyberware'], ['contactos', 'Contactos']];
const STAT_POINTS = 10;
function statsCard(c) {
  const left = STAT_POINTS - STATS.reduce((n, [k]) => n + (+c.stats[k] || 0), 0);
  return `<div class="card"><div class="row"><span class="muted small">Puntos por repartir</span><b class="mono ${left < 0 ? 'red' : left ? 'yellow' : ''}">${left}/${STAT_POINTS}</b></div>
    ${STATS.map(([k, l]) => `<div class="ammo-row"><b>${l}</b><div class="actions"><button class="btn tiny" data-a="stat" data-k="${k}" data-v="-1" aria-label="Restar ${l}" ${c.stats[k] ? '' : 'disabled'}>−</button><span class="pill">${c.stats[k]}</span><button class="btn tiny" data-a="stat" data-k="${k}" data-v="1" aria-label="Sumar ${l}" ${left > 0 ? '' : 'disabled'}>+</button></div></div>`).join('')}</div>`;
}
function renderPerfil(c, sh) {
  return heroCard(c) +
    heading('01', 'Personajes', 'Todo se guarda en este dispositivo. Exportá para pasarlo a otro.') +
    `<div class="card"><div class="select-roll"><select data-a-change="switch">${Object.entries(db.chars).map(([id, x]) => `<option value="${id}" ${id === db.current ? 'selected' : ''}>${esc(x.name || 'Sin nombre')}${x.player ? ' — ' + esc(x.player) : ''}</option>`).join('')}</select><button class="btn primary" data-a="newChar">Nuevo</button></div>
      <div class="actions" style="margin-top:10px"><button class="btn" data-a="dupChar">Duplicar</button><button class="btn" data-a="export">Exportar JSON</button><button class="btn" data-a="import">Importar JSON</button><button class="btn danger" data-a="delChar">Borrar</button><input type="file" id="importFile" accept=".json,application/json" hidden></div></div>` +
    heading('02', 'Stats', 'Afinidad del personaje con cada área.') + statsCard(c) +
    heading('03', 'Identidad') +
    `<div class="card"><div class="field-grid">${field('Personaje', 'name', c.name)}${field('Jugador', 'player', c.player)}${field('Nivel', 'level', c.level, 'number', 'min="1"')}${field('Experiencia', 'exp', c.exp, 'number', 'min="0"')}${field('Edad', 'age', c.age)}${field('Estatura', 'height', c.height)}${field('Peso', 'weight', c.weight)}${field('Aspecto', 'look', c.look)}${area('Apariencia', 'appearance', c.appearance)}</div></div>` +
    heading('04', 'Rol') +
    `<div class="card"><div class="field-grid">${field('Rol', 'role', c.role)}${field('Profesión', 'profession', c.profession)}${area('Descripción del rol', 'roleDesc', c.roleDesc)}${area('Detalles de rol', 'roleDetails', c.roleDetails)}${area('Notas', 'notes', c.notes)}</div></div>`;
}

// ---------- Inventario ----------
const ELEMENTS = ['Eléctrico', 'Térmico', 'Químico'];
const WEAPON_FIELDS = [['pa', 'PA por golpe'], ['efecto', 'Efecto al golpear'], ['precision', 'Precisión'], ['rango', 'Rango'],
  ['cap', 'Capacidad'], ['modo', 'Modo'], ['tipo', 'Tipo'], ['calibre', 'Calibre'], ['rec', 'Rec.'], ['req', 'Req. FUE'], ['especial', 'Especial'],
  ['marca', 'Marca'], ['price', 'Precio']];
const blankWeapon = () => ({kind: 'weapon', cat: 'Arma personalizada', name: 'Arma nueva', qty: 1, quick: false, skill: 'Pelea', base: '', dados: '', elem: [],
  crit: 0, ammo: {normal: 0, termica: 0, electrica: 0, quimica: 0}, ...Object.fromEntries(WEAPON_FIELDS.map(([k]) => [k, ''])), notes: ''});
// "18/30" + "3d6/d6" -> "18+3d6 / 30+d6" (un valor por modo de disparo), más los dados elementales.
function damage(w) {
  const dice = String(w.dados || '').split('/');
  const modes = String(w.base || '').split('/').map((b, i) => [b.trim(), (dice[i] || '').trim()].filter(Boolean).join('+')).filter(Boolean);
  return [modes.join(' / ') || '—', ...(w.elem || []).filter(e => e.dados).map(e => `${e.dados} ${e.tipo.toLowerCase()}`)].join(' + ');
}
function weaponCrit(w, c, sh) {
  const i = c.skills.findIndex(s => s.name === w.skill);
  return i < 0 ? null : {skill: c.skills[i].name, total: sh.skills[i].total, crit: sh.skills[i].crit + (Math.floor(+w.crit) || 0) + modCrit(w)};
}
const kv = pairs => `<div class="kv">${pairs.filter(([, v]) => v !== '' && v != null).map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
const weaponKv = (w, c, sh) => { const r = weaponCrit(w, c, sh);
  return kv([['Daño', damage(w)], ...(r ? [[r.skill, r.total], ['Crítico', `${r.crit}${+w.crit ? ` (${sg(+w.crit)} arma)` : ''}${modCrit(w) ? ` (${sg(modCrit(w))} mejoras)` : ''}`]] : []), ...WEAPON_FIELDS.map(([k, l]) => [l, w[k]])]); };
const qtyBtns = (i, it) => `<button class="btn tiny" data-a="qty" data-i="${i}" data-v="-1" aria-label="Restar uno">−</button><span class="pill">×${it.qty}</span><button class="btn tiny" data-a="qty" data-i="${i}" data-v="1" aria-label="Sumar uno">+</button>`;

// Grupos del inventario; cada uno con su propia lista del catálogo.
const GROUPS = [['weapons', 'Armas', 'Sin armas.'], ['consum', 'Consumibles', 'Sin consumibles.'], ['mods', 'Accesorios (mejoras)', 'Sin accesorios.'],
  ['hacks', 'Quickhacks', 'Sin quickhacks.'], ['other', 'Otros objetos', 'Sin objetos.']];
const groupOf = it => it.kind === 'weapon' ? 'weapons' : /^consumible/i.test(it.cat) ? 'consum' : /^mejoras/i.test(it.cat) ? 'mods' : /^quickhack/i.test(it.cat) ? 'hacks' : 'other';
const CUSTOM_CAT = {consum: 'Consumibles', mods: 'Mejoras · Personalizada', hacks: 'Quickhacks · Personalizado', other: 'Objeto'};

// Munición: sin límite; se carga de a una bala o de a un cargador completo.
const AMMO = [['normal', 'Normal', ''], ['termica', 'Térmica', '50% del daño es térmico · Sangrado: daño térmico ×2T · −20 RD'],
  ['electrica', 'Eléctrica', '50% del daño es eléctrico · Sangrado: −PA · +50% de daño a electrónicos (bots, drones)'],
  ['quimica', 'Química', '50% del daño es químico · Sangrado: daño químico ×3T · −20 Fortaleza al objetivo por impacto']];
const capOf = w => parseInt(w.cap) || 0;
const ammoTotal = w => AMMO.reduce((n, [k]) => n + (+w.ammo?.[k] || 0), 0);
const ammoBlock = (w, i) => !capOf(w) ? '' : `<div class="ammo"><div class="row"><span class="eyebrow" style="font-size:9px">MUNICIÓN</span><span class="mono small ${ammoTotal(w) ? '' : 'muted'}">${ammoTotal(w)} balas · cargador ${capOf(w)}</span></div>
  ${AMMO.map(([k, l, d]) => { const n = +w.ammo?.[k] || 0, cap = capOf(w), btn = (v, t) => `<button class="btn tiny" data-a="ammo" data-i="${i}" data-t="${k}" data-v="${v}" aria-label="${v > 0 ? 'Sumar' : 'Restar'} ${Math.abs(v)} ${l}" ${v < 0 && !n ? 'disabled' : ''}>${t}</button>`;
    return `<div class="ammo-row"><b>${l}</b><div class="actions">${cap > 1 ? btn(-cap, `−${cap}`) : ''}${btn(-1, '−')}${inp(`items.${i}.ammo.${k}`, n, 'number', `min="0" class="ammo-n" aria-label="Balas ${l}"`)}${btn(1, '+')}${cap > 1 ? btn(cap, `+${cap}`) : ''}</div>${d ? `<div class="help">${d}</div>` : ''}</div>`; }).join('')}</div>`;

// Mejoras montadas en un arma: una por tipo (mira, supresor, estabilizador). "+N Crítico" suma al crítico del arma.
const modKind = m => (m.cat.split('·')[1] || m.name).trim().split(' ')[0].toLowerCase();
const modCrit = w => (w.mods || []).reduce((n, m) => n + (+String(m.attrs?.Efecto || m.notes || '').match(/\+(\d+)\s*cr[ií]tico(?!\s*auto)/i)?.[1] || 0), 0);
function modsBlock(w, i, c) {
  const free = c.items.map((it, k) => [it, k]).filter(([it]) => groupOf(it) === 'mods' && !(w.mods || []).some(m => modKind(m) === modKind(it)));
  return `<div class="mods">${(w.mods || []).map((m, k) => `<div class="mini-item row"><span><b>${esc(m.name)}</b> <span class="muted small">${esc(m.attrs?.Efecto || m.notes || '')}</span></span><button class="btn tiny ghost" data-a="detachMod" data-i="${i}" data-k="${k}">Desmontar</button></div>`).join('')}
    ${free.length ? `<div class="select-roll"><select id="mod-${i}" aria-label="Mejora a montar"><option value="">Montar mejora del inventario…</option>${free.map(([it, k]) => `<option value="${k}">${esc(it.name)} · ${esc(it.cat.replace(/^Mejoras · /, ''))}</option>`).join('')}</select><button class="btn" data-a="attachMod" data-i="${i}">Montar</button></div>` : ''}</div>`;
}

function itemCard(it, i, c, sh) {
  const edit = ui.editItem === i, w = it.kind === 'weapon';
  const head = `<div class="implant-top"><div><div class="eyebrow" style="color:var(--muted);font-size:9px">${esc(it.cat).toUpperCase()}</div><h3>${esc(it.name)}</h3></div>
    <div class="actions">${qtyBtns(i, it)}<button class="btn tiny" data-a="editItem" data-i="${i}">${edit ? 'Listo' : 'Editar'}</button><button class="btn tiny danger" data-a="delItem" data-i="${i}">Quitar</button></div></div>
    <div class="row-tools"><label class="check-inline"><input type="checkbox" data-f="items.${i}.quick" ${it.quick ? 'checked' : ''}> Acceso rápido</label>
    ${it.variants?.length > 1 ? `<span class="muted small">Calidad</span><span class="tier-wrap" style="margin:0">${it.variants.map((_, k) => `<button class="tier-dot ${k + 1 === it.quality ? 'selected' : ''}" data-a="quality" data-i="${i}" data-v="${k + 1}" aria-label="Calidad ${k + 1}">${k + 1}</button>`).join('')}</span>` : ''}</div>`;
  if (!edit) return `<div class="implant">${head}${w ? weaponKv(it, c, sh) + ammoBlock(it, i) + modsBlock(it, i, c) : kv(Object.entries(it.attrs || {}))}${it.notes ? `<div class="help" style="margin-top:8px">${esc(it.notes)}</div>` : ''}</div>`;
  const f = (label, k, type = 'text', more = '') => field(label, `items.${i}.${k}`, it[k], type, more);
  const body = w ? `${f('Nombre', 'name')}<div class="field"><label>Habilidad</label><select data-f="items.${i}.skill">${c.skills.map(s => `<option ${s.name === it.skill ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
      ${f('Daño base', 'base', 'text', 'placeholder="Ej: 12 (o 18/30 si tiene dos modos)"')}${f('Dados de daño', 'dados', 'text', 'placeholder="Ej: 3d6"')}
      ${f('Crítico +/-', 'crit', 'number')}${WEAPON_FIELDS.map(([k, l]) => f(l, k, 'text', k === 'efecto' ? 'placeholder="Ej: -4PA,-10RD"' : '')).join('')}
      <div class="field span"><label>Daño elemental</label>${it.elem.map((e, k) => `<div class="trait-row">${inp(`items.${i}.elem.${k}.dados`, e.dados, 'text', 'placeholder="Ej: 2d6" aria-label="Dados elementales"')}<select data-f="items.${i}.elem.${k}.tipo">${ELEMENTS.map(t => `<option ${t === e.tipo ? 'selected' : ''}>${t}</option>`).join('')}</select><button class="btn tiny ghost" data-a="delElem" data-i="${i}" data-k="${k}" aria-label="Quitar daño elemental">✕</button></div>`).join('')}
        <button class="btn tiny" data-a="addElem" data-i="${i}">+ Daño elemental</button></div>`
    : `${f('Nombre', 'name')}${f('Categoría', 'cat')}${it.attrs && Object.keys(it.attrs).length ? `<div class="field span">${kv(Object.entries(it.attrs))}</div>` : ''}`;
  return `<div class="implant">${head}<div class="field-grid" style="margin-top:12px">${body}${area('Notas', `items.${i}.notes`, it.notes, w ? 'Ej: efecto especial al golpear' : 'Descripción')}</div></div>`;
}

// ---------- Equipo: eurodólares, armas, consumibles, implantes y equipo ----------
function renderEquipo(c, sh) {
  const mine = g => c.items.map((it, i) => [it, i]).filter(([it]) => groupOf(it) === g);
  const adder = g => { const id = 'add-' + g, cat = C.items.filter(x => groupOf(x) === g), cats = [...new Set(cat.map(x => x.cat))];
    return `<div class="card"><div class="select-roll"><select id="${id}" aria-label="Agregar del catálogo"><option value="">Agregar del catálogo…</option>${cats.map(k => `<optgroup label="${esc(k.replace(/^(Mejoras|Quickhacks) · /, ''))}">${cat.filter(x => x.cat === k).map(x => opt(id, C.items.indexOf(x), x.name)).join('')}</optgroup>`).join('')}</select><button class="btn primary" data-a="addItem" data-g="${g}">Agregar</button></div>${itemPreview(c, sh, id)}
      <div class="actions" style="margin-top:10px"><button class="btn" data-a="addCustom" data-g="${g}">+ ${g === 'weapons' ? 'Arma' : 'Objeto'} personalizado</button></div></div>`; };
  return heading('01', 'Equipo', 'Marcá “Acceso rápido” en lo que quieras tener a mano en Combate.') +
    `<div class="card eddies"><label for="eddies">Eurodólares (€$)</label>${inp('eddies', c.eddies, 'number', 'id="eddies" min="0"')}</div>` +
    GROUPS.map(([g, title, none]) => fold(g, title, (mine(g).map(([it, i]) => itemCard(it, i, c, sh)).join('') || `<p class="empty">${none}</p>`) + (g === 'other' && !C.items.some(x => groupOf(x) === g) ? `<div class="actions"><button class="btn" data-a="addCustom" data-g="other">+ Objeto personalizado</button></div>` : adder(g)), String(mine(g).length))).join('') +
    fold('implants', 'Implantes', implantsBody(c, sh), `${sh.load.used}/${sh.load.max}`) +
    fold('gear', 'Equipo y notas', `<div class="card"><div class="field-grid">${R.RD.map(([k, l]) => field('RD equipo · ' + l, `armor.${k}`, c.armor[k], 'number')).join('')}${area(`Otros objetos y notas · carga máx. ${sh.sec.carga.total} kg`, 'inventory', c.inventory)}</div></div>`);
}

// Combate: solo lo marcado como acceso rápido, más un resumen de atributos y habilidades.
function combatPreviews(c, sh) {
  const order = it => GROUPS.findIndex(([g]) => g === groupOf(it)); // armas, consumibles, accesorios, quickhacks, otros
  const quick = c.items.map((it, i) => [it, i]).filter(([it]) => it.quick).sort(([a], [b]) => order(a) - order(b));
  const inv = quick.map(([it, i]) => it.kind === 'weapon' ? `<div class="mini-item"><b>${esc(it.name)}</b>${weaponKv(it, c, sh)}${ammoBlock(it, i)}</div>`
    : `<div class="mini-item row"><span><b>${esc(it.name)}</b> <span class="muted small">${esc(it.attrs?.Efecto || it.notes || '')}</span></span><span class="actions">${qtyBtns(i, it)}</span></div>`).join('');
  const stats = kv(R.ATTRS.map(([k, l]) => [l, sh.attrs[k].total])) + '<hr>' +
    kv(c.skills.map((s, i) => [s.name + (s.spec ? ' ★' : ''), `${sh.skills[i].total} · crít. ${sh.skills[i].crit}`])) + '<hr>' +
    kv([...R.DEFENSES.map(([k, l]) => [l, sh.def[k].total]), ['Potencia', sh.sec.potencia.total], ['Rango', sh.sec.rango.total]]) +
    (c.traits.length ? '<hr>' + c.traits.map(t => `<div class="help">+20 ${esc(t.skill)}: ${esc(t.text)}</div>`).join('') : '');
  return fold('quick', 'Acceso rápido', inv || '<p class="empty">Nada marcado. En Equipo, tildá “Acceso rápido” en armas u objetos.</p>', String(quick.length)) + fold('cstats', 'Atributos y habilidades', stats);
}

const TABS = {combate: renderCombat, personaje: renderPersonaje, equipo: renderEquipo, perfil: renderPerfil};
function render() {
  const c = ch(), sh = R.compute(c);
  renderBrand(c);
  $('tab-' + ui.tab).innerHTML = TABS[ui.tab](c, sh);
}
function setTab(tab) {
  ui.tab = tab;
  document.querySelectorAll('.panel').forEach(el => el.classList.toggle('active', el.id === 'tab-' + tab));
  document.querySelectorAll('.tab-button').forEach(el => el.classList.toggle('active', el.dataset.tab === tab));
  render(); window.scrollTo({top: 0});
}

// ---------- Edición ----------
function setPath(path, el) {
  const parts = path.split('.'), key = parts.pop();
  let o = ch();
  for (const p of parts) { o = o?.[p]; if (o == null || typeof o !== 'object') return; }
  if (!(key in o)) return;
  if (parts[0] === 'implants') ch().implants[+parts[1]].custom = true;
  o[key] = parts.at(-1) === 'ammo' ? Math.max(0, Math.floor(+el.value) || 0) : el.type === 'checkbox' ? el.checked : el.type === 'number' || typeof o[key] === 'number' ? Math.floor(Number(el.value)) || 0 : el.value;
  const c = ch();
  c.level = Math.max(1, c.level);
  for (const [k] of R.ATTRS) { c.attrs[k].ini = Math.max(0, c.attrs[k].ini); c.attrs[k].lvl = Math.max(0, c.attrs[k].lvl); }
  clampResources();
}
function clampResources(c = ch()) {
  const sh = R.compute(c), lim = (v, max, min = 0) => Math.max(min, Math.min(max, Math.floor(+v) || 0));
  c.vitality = lim(c.vitality, sh.sec.vitalidad.total);
  c.strain = lim(c.strain, Infinity);
  c.luck = lim(c.luck, sh.sec.suerte.total, hasMerit('Trébol de 4 hojas', c) ? Math.min(5, sh.sec.suerte.total) : 0);
  c.resolution = lim(c.resolution, sh.sec.resolucion.total, hasMerit('Rendirse, jamás', c) ? Math.min(5, sh.sec.resolucion.total) : 0);
}

function download(name, obj) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], {type: 'application/json'}));
  const a = Object.assign(document.createElement('a'), {href: url, download: name});
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function importChar(obj) {
  const c = obj?.character || obj;
  if (!c || typeof c !== 'object' || !c.attrs || !Array.isArray(c.skills)) throw Error('Formato inválido');
  addChar(c);
}

const ACTIONS = {
  why(el) { if (el.dataset.why) toast(el.dataset.why, 4500); },
  addSkill() { ch().skills.push({name: 'Nueva habilidad', a: 'int', b: 'int', mod: 0, spec: false, custom: true}); },
  delSkill(el) { ch().skills.splice(+el.dataset.i, 1); },
  addTrait() { ch().traits.push({text: '', skill: ch().skills[0]?.name || ''}); },
  delTrait(el) { ch().traits.splice(+el.dataset.i, 1); },
  nextTurn() { R.nextTurn(ch()); },
  resetCombat() { if (!confirm('¿Reiniciar turno, efectos activos y cooldowns?')) return false; ch().round = 1; ch().paUsed = 0; ch().initRoll = 0; ch().implants.forEach(i => { i.on = 0; i.cdLeft = 0; }); },
  undoActivate(el) { if (R.undoActivate(ch(), +el.dataset.i)) toast('Activación deshecha'); },
  activate(el) { const c = ch(), was = +c.strain || 0; if (R.activate(c, +el.dataset.i, !!el.dataset.force) && c.strain > was) toast(`+${c.strain - was} de carga de humanidad`); },
  pa(el) { const c = ch(); c.paUsed = +el.dataset.v ? Math.max(0, Math.min(R.compute(c).sec.pa.total, c.paUsed + +el.dataset.v)) : 0; },
  res(el) { ch()[el.dataset.id] += +el.dataset.v; clampResources(); },
  addItem(el) {
    const id = 'add-' + el.dataset.g, v = $(id).value;
    if (!v) return false;
    const x = clone(C.items[+v]);
    ch().items.push(x.kind === 'weapon' ? {...blankWeapon(), skill: 'Puntería', ...x} : {...x, qty: 1, quick: false, notes: ''});
    ui.pick[id] = '';
    toast(x.name + ' agregado');
  },
  addCustom(el) {
    const g = el.dataset.g;
    ch().items.push(g === 'weapons' ? blankWeapon() : {kind: 'item', cat: CUSTOM_CAT[g], name: 'Objeto nuevo', qty: 1, quick: false, attrs: {}, notes: ''});
    ui.editItem = ch().items.length - 1;
  },
  stat(el) { const c = ch(); c.stats[el.dataset.k] = Math.max(0, (+c.stats[el.dataset.k] || 0) + +el.dataset.v); },
  ammo(el) {
    const w = ch().items[+el.dataset.i], t = el.dataset.t, v = +el.dataset.v;
    w.ammo ||= {};
    w.ammo[t] = Math.max(0, (+w.ammo[t] || 0) + v);
  },
  // Montar: la mejora sale del inventario (una unidad) y queda en el arma; desmontar la devuelve.
  attachMod(el) {
    const c = ch(), w = c.items[+el.dataset.i], k = $('mod-' + el.dataset.i).value;
    if (k === '') return false;
    const m = c.items[+k];
    (w.mods ||= []).push({...clone(m), qty: 1, quick: false});
    if (+m.qty > 1) m.qty--; else c.items.splice(+k, 1);
    ui.editItem = -1;
    toast(`${m.name} montada en ${w.name}`);
  },
  detachMod(el) {
    const c = ch(), w = c.items[+el.dataset.i], [m] = w.mods.splice(+el.dataset.k, 1);
    c.items.push(m);
  },
  delItem(el) { const it = ch().items[+el.dataset.i]; if (!confirm(`¿Quitar ${it.name}?`)) return false; ch().items.splice(+el.dataset.i, 1); ui.editItem = -1; },
  editItem(el) { ui.editItem = ui.editItem === +el.dataset.i ? -1 : +el.dataset.i; },
  // Calidad de un arma del catálogo: cambia rango, PA y precio.
  quality(el) { const it = ch().items[+el.dataset.i], v = +el.dataset.v; Object.assign(it, it.variants[v - 1], {quality: v}); },
  qty(el) { const it = ch().items[+el.dataset.i]; it.qty = Math.max(0, (+it.qty || 0) + +el.dataset.v); },
  addElem(el) { ch().items[+el.dataset.i].elem.push({dados: '', tipo: ELEMENTS[0]}); },
  delElem(el) { ch().items[+el.dataset.i].elem.splice(+el.dataset.k, 1); },
  addImplant() {
    const v = $('addImplant').value;
    if (!v) return false;
    const im = v === '*' ? {v: 2, name: 'Implante personalizado', slot: ui.slotPick || R.SLOTS.find(s => !R.slotFull(ch(), s)), minTier: 1, tier: 1, costs: [0, 0, 0], prices: [null, null, null], desc: '', tiers: [null, null, null], on: 0, cdLeft: 0}
      : {...clone(C.implants[+v]), tier: C.implants[+v].minTier, on: 0, cdLeft: 0};
    const why = R.cantInstall(ch(), im);
    if (why) { toast(why); return false; }
    ch().implants.push(im);
    if (v === '*') ui.edit = ch().implants.length - 1;
    ui.pick.addImplant = ''; ui.slotPick = null;
    toast(im.name + ' instalado');
  },
  pickSlot(el) { ui.slotPick = el.dataset.slot || null; ui.pick.addImplant = ''; },
  delImp(el) { const im = ch().implants[+el.dataset.i]; if (!confirm(`¿Quitar ${im.name}?`)) return false; ch().implants.splice(+el.dataset.i, 1); ui.edit = -1; clampResources(); },
  editImp(el) { ui.edit = ui.edit === +el.dataset.i ? -1 : +el.dataset.i; },
  tier(el) { ch().implants[+el.dataset.i].tier = +el.dataset.v; clampResources(); },
  addMerit() {
    const v = $('addMerit').value;
    if (!v) return false;
    ui.pick.addMerit = '';
    ch().merits.push(v === '*' ? {name: 'Mérito personalizado', lvl: 1, req: '-', max: 10, desc: '', ranks: 1, custom: true} : {...catMerit(v), ranks: 1});
    clampResources();
  },
  delMerit(el) { ch().merits.splice(+el.dataset.i, 1); clampResources(); },
  rank(el) { const m = ch().merits[+el.dataset.i]; m.ranks = Math.max(1, Math.min(m.max, m.ranks + +el.dataset.v)); clampResources(); },
  newChar() { addChar(fillResources(R.blankCharacter())); toast('Personaje nuevo creado'); },
  dupChar() { const c = clone(ch()); c.name += ' (copia)'; addChar(c); },
  delChar() {
    if (!confirm(`¿Borrar a ${ch().name} de este dispositivo? No se puede deshacer (exportalo antes si lo querés).`)) return false;
    delete db.chars[db.current];
    if (!Object.keys(db.chars).length) addChar(fillResources(R.blankCharacter()));
    db.current = Object.keys(db.chars)[0];
  },
  export() { download(`${(ch().name || 'personaje').replace(/[^\w-]+/g, '_')}.json`, {format: 'ficha-cyberpunk', exportedAt: new Date().toISOString(), character: ch()}); return false; },
  import() { $('importFile').click(); return false; },
};

document.addEventListener('click', e => {
  const tab = e.target.closest('[data-tab]');
  if (tab) return setTab(tab.dataset.tab);
  const act = e.target.closest('[data-a]');
  if (!act || !ACTIONS[act.dataset.a]) return;
  const r = ACTIONS[act.dataset.a](act);
  if (r === false || r instanceof Promise || act.dataset.a === 'why') return;
  save(); render();
});
document.addEventListener('toggle', e => { if (e.target.dataset?.k) ui.open[e.target.dataset.k] = e.target.open; }, true);
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'importFile') {
    const file = t.files?.[0];
    if (!file) return;
    try { importChar(JSON.parse(await file.text())); save(); render(); toast('Personaje importado'); } catch (err) { alert('No se pudo importar: el archivo no es una ficha válida.'); }
    t.value = '';
    return;
  }
  if (t.id === 'addImplant' || t.id === 'addMerit' || t.id?.startsWith('add-')) { ui.pick[t.id] = t.value; return render(); }
  if (t.dataset.aChange === 'switch') { db.current = t.value; ui.edit = ui.editItem = -1; save(); return render(); }
  if (t.dataset.f) { setPath(t.dataset.f, t); save(); renderAfterEdit(t); }
});
// Redibujar reemplaza los campos de la pestaña: si el jugador ya tocó otro campo, se lo borraríamos de abajo del dedo
// (se cierra el teclado). En ese caso se espera a que salga de todos los campos.
let renderWaiting = false;
function renderAfterEdit(changed) {
  setTimeout(() => {
    const now = document.activeElement;
    renderWaiting = now !== changed && !!now?.matches('input, select, textarea');
    if (!renderWaiting) render();
  });
}
document.addEventListener('focusout', e => { if (renderWaiting) renderAfterEdit(e.target); }, true);

load(); save(); render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(err => console.warn('Sin modo offline', err)));
