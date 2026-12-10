// Prueba de reglas con la ficha de ejemplo. Uso: node tools/test.js
const assert = require('assert');
require('../rules.js');
const R = Rules;
const ch = R.normalize(require('./vergil.json').character);
const skill = n => R.compute(ch).skills[ch.skills.findIndex(s => s.name === n)];

let sh = R.compute(ch);
assert.strictEqual(ch.implants.length, 0, 'los implantes del sistema viejo (6 tiers) se quitan');
assert.strictEqual(sh.attrs.per.total, 40);
const exp = {Investigación: [28, 28, 2], Pericia: [32, 32, 3], Conocimiento: [30, 40, 4], Social: [35, 45, 4],
  Atletismo: [32, 50, 5], Sigilo: [30, 38, 3], Pelea: [32, 100, 10], Puntería: [30, 80, 8], Tecnología: [28, 28, 2], Estilo: [40, 90, 9]};
for (const [n, [base, total, crit]] of Object.entries(exp)) assert.deepStrictEqual([skill(n).base, skill(n).total, skill(n).crit], [base, total, crit], n);
assert.ok(!ch.skills.some(x => x.name === 'Informática'), 'Tecnología reemplaza a Informática');
assert.deepStrictEqual([sh.def.evasion.total, sh.def.reflejos.total, sh.def.fortaleza.total, sh.def.voluntad.total], [20, 30, 30, 35]);
const s = k => sh.sec[k].total;
assert.deepStrictEqual([s('pa'), s('vitalidad'), s('potencia'), s('rango'), s('iniciativa'), s('curacion'), s('resolucion'), s('ph')],
  [11, 70, 5, 20, 13, 2, 7, 15]);
assert.deepStrictEqual([sh.points.ini.spent, sh.points.ini.avail, sh.points.attr.avail, sh.points.skill.avail, sh.points.skill.spent], [325, 320, 15, 100, 100]);
assert.deepStrictEqual([sh.load.implants, sh.humanity.max, sh.humanity.current], [0, 108, 108], 'humanidad = CON/2 + DET + NV×2');

// Implantes del Excel v9: 3 tiers, costo de humanidad total al tier, los efectos de cada tier se suman.
require('../catalog.js');
const cat = (name, tier) => ({...JSON.parse(JSON.stringify(CATALOG.implants.find(i => i.name === name))), tier, on: 0, cdLeft: 0});
// Las fichas nuevas arrancan con 0 en todo; las pruebas usan 50 en cada característica.
const blank50 = () => { const c = R.blankCharacter(); for (const k in c.attrs) c.attrs[k].ini = 50; return c; };
assert.ok(Object.values(R.blankCharacter().attrs).every(a => a.ini === 0 && a.lvl === 0), 'ficha nueva: características en 0');
ch.implants = [cat('Kiroshi Clarividente', 3), cat('Kerenzikov', 3), cat('Newton Module', 3), cat('Chrome Compressor', 1), cat('Netwatch Netdriver', 1)];
ch.strain = 5;
sh = R.compute(ch);
assert.strictEqual(sh.def.evasion.total, 60, 'Clarividente T3: +10 y +30 Evasión se suman');
assert.deepStrictEqual([sh.load.implants, sh.humanity.current, sh.humanity.psychosis], [21, 103, 0], '(12+6+12+6+6) −50% Chrome Compressor; perder humanidad no cambia la carga');
// Cyberpsicosis: la carga de implantes supera la humanidad actual por 1–10 (nivel 1), 11–20 (2), 21+ (3, máximo).
const psy = lost => { const c2 = {...ch, strain: lost}; return R.compute(c2).humanity; };
assert.deepStrictEqual([87, 88, 97, 98, 108, 200].map(l => psy(l).psychosis), [0, 1, 1, 2, 3, 3], 'niveles de cyberpsicosis');
assert.deepStrictEqual([psy(88).over, psy(200).current], [1, 0], 'la humanidad no baja de 0');
assert.deepStrictEqual([s('ram'), s('ramregen')], [10, 2], 'RAM 5+INT/10; RAM Regen base 1 + implante');
const ker = ch.implants.findIndex(i => i.name === 'Kerenzikov');
assert.deepStrictEqual([sh.imps[ker].dur, sh.imps[ker].cdEff, sh.cdr], [1, 3, 50], 'Newton T3 −10−15−25 = −50%: CD 6 → 3');
assert.deepStrictEqual([s('pa'), skill('Puntería').crit], [11, 8], 'Kerenzikov inactivo no suma');
assert.ok(R.activate(ch, ker));
sh = R.compute(ch);
assert.deepStrictEqual([s('pa'), skill('Puntería').crit], [15, 11], 'Kerenzikov activo: +4 PA, +3 Crítico Puntería');
assert.ok(!R.activate(ch, ker), 'activo no se reactiva');
ch.paUsed = 4;
R.nextTurn(ch);
assert.deepStrictEqual([ch.implants[ker].on, ch.implants[ker].cdLeft, ch.paUsed], [0, 3, 0], 'el turno nuevo recupera los PA');
assert.ok(!R.activate(ch, ker), 'en enfriamiento no se activa sin forzar');
const strain0 = ch.strain;
assert.ok(R.activate(ch, ker, true));
assert.deepStrictEqual([ch.implants[ker].on, ch.implants[ker].cdLeft, ch.strain - strain0], [1, 0, 5], 'forzar: se activa y pierde 5 de humanidad');
assert.ok(R.undoActivate(ch, ker), 'deshacer en el mismo turno');
assert.deepStrictEqual([ch.implants[ker].on, ch.implants[ker].cdLeft, ch.strain - strain0], [0, 3, 0], 'deshacer un forzado devuelve el enfriamiento y la humanidad');
ch.implants[ker].cdLeft = 0; R.activate(ch, ker); R.nextTurn(ch); ch.implants[ker].on = 1;
assert.ok(!R.undoActivate(ch, ker), 'en otro turno no se puede deshacer');
ch.implants[ker].on = 0; ch.implants[ker].cdLeft = 0; ch.strain = strain0;
ch.implants.push(cat('Kerenzikov Boost System', 3));
assert.strictEqual(R.compute(ch).def.reflejos.total, 30, 'Boost System no suma sin Kerenzikov activo');
ch.implants[ker].cdLeft = 0; R.activate(ch, ker);
assert.deepStrictEqual([R.compute(ch).def.reflejos.total, R.compute(ch).sec.iniciativa.total], [60, 16], 'con Kerenzikov activo: +30 Reflejos, +3 Iniciativa');
ch.implants.pop(); ch.implants[ker].on = 0;
const n2 = R.normalize(blank50());
n2.implants = [cat('Brazos Moore Tech', 2), cat('Mantis Arasaka', 2), cat('Mamba Negra', 3), cat('Armadura Subdermal', 1), cat('Editor De Dolor', 1)];
const s2 = R.compute(n2);
assert.deepStrictEqual([s2.attrs.fue.total, s2.def.fortaleza.total, s2.rd.normal.total, s2.rd.quimica.total, s2.rd.termal.total], [70, 34, 20, 100, 5],
  'los negativos no se aplican solos; RD General suma a todas; Mamba Negra T3 = 15+30+50');
const n3 = R.normalize(blank50()); n3.implants = [cat('Editor De Dolor', 3)];
assert.strictEqual(R.compute(n3).sec.humanidad.total, R.compute(R.normalize(blank50())).sec.humanidad.total + 15, '+30 Constitución sube la humanidad en 15');
assert.ok(R.slotFull(n2, 'Brazos') && !R.slotFull(n2, 'Otros'));
const n4 = R.normalize(blank50());
n4.implants = [cat('Brazos Arasaka', 2), cat('Brazos Arasaka', 3), cat('Porter', 1)];
assert.strictEqual(R.compute(n4).load.implants, 16 + 2, 'par de brazos iguales: cuenta una vez el costo del tier más alto');
assert.deepStrictEqual([R.compute(n4).attrs.fue.total, R.compute(n4).skills.find((_, i) => n4.skills[i].name === 'Pelea').total], [60, 52], 'y sus efectos una vez: +10 Fuerza, +20 Pelea');
n4.implants = [cat('Brazos Arasaka', 1), cat('Brazos Moore Tech', 1)];
assert.deepStrictEqual([R.compute(n4).attrs.fue.total, R.compute(n4).load.implants], [80, 12], 'brazos distintos: suman efectos y costo');
n4.implants = [cat('S.A. Rostovik Rakater', 1)];
assert.ok(R.cantInstall(n4, cat('S.A. Rostovik Rakater', 1)) && !R.cantInstall(n4, cat('Brazos Arasaka', 1)), 'Rakater en un solo brazo');
assert.deepStrictEqual(R.parseEffect('-10% Enfriamiento | -50% Carga de implantes').cdr, 10);
assert.strictEqual(R.parseEffect('+20 Fuerza, +1 a los PA cuando tus PGs bajen').mods.length, 0);
assert.deepStrictEqual(R.unmetReqs('DES 70, Pelea: Agarres 40, Hab. 50', ch, R.compute(ch)), ['DES 70']);
const old = blank50(); old.skills = old.skills.filter(x => x.name !== 'Estilo');
assert.deepStrictEqual(R.normalize(old).skills.at(-1), {name: 'Estilo', a: 'det', b: 'det', mod: 0, spec: false, custom: false}, 'fichas viejas reciben Estilo');
assert.strictEqual(ch.skills.find(x => x.name === 'Estilo').custom, false, 'el Estilo personalizado pasa a ser el estándar');
const item = n => CATALOG.items.find(i => i.name === n);
const burya = item('RT-46 Burya');
assert.deepStrictEqual([burya.base, burya.dados, burya.variants.length, burya.variants[2].price, burya.variants[2].precision], ['12/28', '3d8/d8', 3, '18280', '5'],
  'armas: daño por modo; cada calidad cambia rango, puntería, PA y precio');
assert.deepStrictEqual(['Ping I', 'Ping III', 'Control III'].map(n => item(n)?.attrs.RAM), ['2', '3', '6'], 'quickhacks: un objeto por tier');
assert.strictEqual(CATALOG.merits.length, new Set(CATALOG.merits.map(m => m.name)).size, 'méritos sin repetir');
const chimera = CATALOG.implants.find(i => i.name === 'Arasaka Chimera');
assert.deepStrictEqual([chimera.unique, chimera.costs[0], R.implantInfo({...chimera, tier: 1}).dur], [true, 34, 2], 'implante único (tier U), activable');
assert.deepStrictEqual(R.parseEffect('+20 Pelea, Puntería, Tecnología').mods.map(m => [m.v, m.target]), [[20, 'pelea'], [20, 'punteria'], [20, 'tecnologia']], 'un número para varios objetivos');
const katana = CATALOG.items.find(i => i.name === 'Katana (2 Manos)');
assert.deepStrictEqual([katana.cat, katana.skill, katana.variants.length, katana.variants[2].base, katana.variants[2].dados, katana.variants[2].crit, katana.variants[2].pa],
  ['Cuerpo a cuerpo · Armas grandes', 'Pelea', 3, 'POTx1.5+5', '3D8', 5, '6'], 'cuerpo a cuerpo: 3 calidades con daño, crítico y PA propios');

// Méritos con reglas propias del Excel.
const withMerit = (name, c = blank50()) => { c.merits.push({...CATALOG.merits.find(m => m.name === name), ranks: 1}); return c; };
const det60 = () => { const c = blank50(); c.attrs.det.ini = 60; return c; };
assert.deepStrictEqual([R.compute(det60()).sec.resolucion.total, R.compute(withMerit('Fuerza de voluntad', det60())).sec.resolucion.total], [6, 12], 'Fuerza de voluntad duplica la Resolución');
const af = R.compute(withMerit('Afilado')), base0 = R.compute(blank50());
const critOf = (sh, n) => sh.skills[blank50().skills.findIndex(s => s.name === n)].crit;
assert.deepStrictEqual(['Pelea', 'Puntería', 'Tecnología'].map(n => critOf(af, n) - critOf(base0, n)), [5, 5, 0], 'Afilado: +5 crítico solo en habilidades de combate');
assert.deepStrictEqual([base0.styleBonus, R.compute(withMerit('Viviendo al límite')).styleBonus], [0, 20], 'Viviendo al límite: +20 al usar Estilo');
assert.deepStrictEqual([R.forceCost(blank50()), R.forceCost(withMerit('CHOOH2'))], [5, 3], 'CHOOH2: forzar cuesta 2 menos de humanidad');
assert.ok(!CATALOG.items.some(i => i.name === 'Sistema Operativo'), 'la tabla de Overclock no es un quickhack');
assert.deepStrictEqual(R.normalize({...blank50(), items: undefined}).items, [], 'fichas viejas reciben inventario vacío');
const cc = blank50(); cc.implants.push({...JSON.parse(JSON.stringify(chimera)), tier: 1, on: 0, cdLeft: 0});
R.activate(cc, 0); assert.strictEqual(cc.strain, 3, 'Chimera: -3 humanidad por activación');
R.undoActivate(cc, 0); assert.strictEqual(cc.strain, 0, 'deshacer devuelve la humanidad');
cc.implants[0].cdLeft = 2; R.activate(cc, 0, true); assert.strictEqual(cc.strain, 8, 'forzado + experimental');
const evil = R.normalize({...blank50(), exp: '<img src=x onerror=alert(1)>', level: '3<b>', merits: [{name: 'x', lvl: '<i>', ranks: 2, max: 3, custom: true}], items: [{kind: 'item', name: 'y', qty: '"><svg>'}]});
assert.deepStrictEqual([evil.exp, evil.level, evil.merits[0].lvl, evil.items[0].qty], [0, 1, 1, 0], 'números importados se fuerzan a número');
assert.deepStrictEqual(['RT-46 Burya', 'Bounce Back I', 'Kanetsugu', 'Ping I'].map(n => R.groupOf(item(n))).concat(R.groupOf({cat: 'Objeto'})),
  ['weapons', 'consum', 'mods', 'hacks', 'other'], 'cada objeto va a su desplegable');
assert.deepStrictEqual(['Kanetsugu', 'RC-7 Babaroga', 'RC-7 Strigoi', 'TSX Tocororo', 'Add-Vantage'].map(n => R.modCrit({mods: [item(n)]})), [5, 0, 0, 3, 0],
  'crítico de mejoras: suma "+N Crítico", ignora "Crítico Auto"');
assert.strictEqual(R.modCrit({mods: [item('Kanetsugu'), item('XC-10 Cetus')]}), 10, 'las mejoras se suman');
assert.strictEqual(R.damage({base: '18/30', dados: '3d6/d6', elem: [{dados: '2d6', tipo: 'Eléctrico'}]}), '18+3d6 / 30+d6 + 2d6 eléctrico', 'daño por modo + elemental');
assert.strictEqual(R.damage({base: '', dados: ''}), '—');
// Costos de acciones: implantes y méritos cambian el PA de armas y quickhacks.
const fresh = () => blank50();
const imp = (c, name, tier) => { c.implants.push({...JSON.parse(JSON.stringify(CATALOG.implants.find(i => i.name === name))), tier, on: 0, cdLeft: 0}); return c; };
const f1 = fresh(); Object.assign(f1.attrs, {det: {ini: 60, lvl: 0}, int: {ini: 40, lvl: 0}, fue: {ini: 90, lvl: 0}, con: {ini: 70, lvl: 0}});
const sf = R.compute(f1);
assert.deepStrictEqual([sf.def.voluntad.base, sf.sec.curacion.base, sf.sec.ramregen.total], [30, 4, 1], 'Voluntad (DET+INT)/5+10, Curación CON/10−3, RAM Regen 1');
const chim = R.compute(imp(fresh(), 'Arasaka Chimera', 1));
assert.deepStrictEqual(['pelea', 'punteria', 'tecnologia'].map(k => chim.costs[k].v), [0, 0, 0], 'el −1 PA del Chimera vale solo activo');
const tac = imp(fresh(), 'Tacticool Hands', 3), shT = R.compute(tac);
assert.deepStrictEqual([shT.costs.recarga.v, shT.costs.punteria.v], [-1, -1], 'Tacticool Hands: −1 PA recarga y −1 PA Puntería');
assert.deepStrictEqual(R.weaponCosts({skill: 'Puntería', pa: 'R7x3/R7x3 (L4x2T)', rec: '4'}, shT), {pa: 'R6x3/R6x3 (L4x2T)', rec: '3', desenfundar: ''}, 'PA de ráfaga y recarga ajustados; la ráfaga x3 no cambia');
const lock = R.compute(imp(fresh(), 'Enlace Inteligente', 3));
assert.strictEqual(R.weaponCosts({skill: 'Puntería', pa: 'A4/A4(L4x2T)'}, lock).pa, 'A4/A4(L2x3T)', 'Enlace Inteligente: Lock −2 PA y +1 turno');
const shadow = R.compute(imp(fresh(), 'Arasaka Shadow', 3));
assert.deepStrictEqual(R.hackCosts({PA: '4', RAM: '3', 'Duración': '3T'}, shadow), {PA: '3', RAM: '3', 'Duración': '5T'}, 'quickhack: −1 PA Tecnología y +2 turnos');
const rt = withMerit('Siempre listo', withMerit('Recarga táctica'));
assert.deepStrictEqual(R.weaponCosts({skill: 'Pelea', pa: '7', rec: '5', desenfundar: '4'}, R.compute(rt)), {pa: '7', rec: '2', desenfundar: '2'}, 'Recarga táctica (mitad) y Siempre listo (−2 desenvainar)');
assert.strictEqual(R.weaponCosts({skill: 'Pelea', pa: '1'}, R.compute(imp(fresh(), 'Microrotores', 3))).pa, '1', 'ningún costo baja de 1 PA');
// PH × NV usa solo la INT base: un implante que sube INT no da más PH.
const ph1 = blank50(); const ph0 = R.compute(ph1).sec.ph.total; imp(ph1, 'Ram Upgrade', 1);
ph1.implants[0].tiers = ['+20 Inteligencia', null, null];
assert.deepStrictEqual([R.compute(ph1).attrs.int.total, R.compute(ph1).sec.ph.total], [70, ph0], 'PH × NV ignora la INT modificada');
// Overclock de cyberdeck: −1 PA Tecnología activo; 3 de humanidad al activarlo y en cada turno; deshacer en el mismo turno.
const oc = imp(blank50(), 'Arasaka Shadow', 1); oc.round = 1;
assert.ok(R.toggleOverclock(oc, 0) && oc.strain === 3 && R.compute(oc).costs.tecnologia.v === -1, 'Overclock: activa, −3 humanidad, −1 PA Tecnología');
R.nextTurn(oc); R.nextTurn(oc);
assert.strictEqual(oc.strain, 9, 'Overclock: −3 por cada turno activo');
R.toggleOverclock(oc, 0); R.nextTurn(oc);
assert.deepStrictEqual([oc.strain, R.compute(oc).costs.tecnologia.v], [9, 0], 'apagado no cuesta ni descuenta');
R.toggleOverclock(oc, 0); R.toggleOverclock(oc, 0);
assert.strictEqual(oc.strain, 9, 'apagar en el mismo turno devuelve los 3');
assert.ok(!R.isOverclock(CATALOG.implants.find(i => i.name === 'Arasaka Chimera')) && !CATALOG.implants.some(i => /OVERLOCK/.test(i.desc)), 'Chimera no es cyberdeck; typo OVERLOCK corregido');
// Tecnología = (INT+PER)/5+10; una ficha guardada con otra fórmula se corrige al cargar.
const tec = blank50(); tec.skills.find(s => s.name === 'Tecnología').b = 'des'; Object.assign(tec.attrs, {per: {ini: 80, lvl: 0}, des: {ini: 10, lvl: 0}});
const tn = R.normalize(tec), ti = tn.skills.findIndex(s => s.name === 'Tecnología');
assert.deepStrictEqual([tn.skills[ti].a, tn.skills[ti].b, R.compute(tn).skills[ti].base], ['int', 'per', 36], 'Tecnología (INT+PER)/5+10');
console.log('OK');
