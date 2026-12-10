"""Genera catalog.js a partir del Excel de campaña.

Uso: python tools/build_catalog.py ruta/al/Cyberpunk.xlsx > catalog.js
Hojas leídas: las de implantes (ver SHEETS), Méritos, Armas Puntería, Armas Cuerpo a Cuerpo, Consumibles, Mejoras y Quickhacks.
"""
import json
import re
import sys

import openpyxl

SHEETS = {  # hoja -> ranura en la planilla de implantes
    'Ojos': 'Ojos', 'Corteza Frontal': 'Corteza frontal', 'Sistema operativo': 'Sistema operativo',
    'Sistema Nervioso': 'Sistema nervioso', 'Sistema Circulatorio': 'Sistema circulatorio',
    'Sistema Tegumentario': 'Sistema integumentario', 'Esqueleto': 'Esqueleto', 'Manos': 'Manos', 'Brazos': 'Brazos',
    'Piernas': 'Piernas',
}

def num(v):
    return v if isinstance(v, (int, float)) else None


def implants(wb):
    """Cada implante: filas con TIER 1-3 (costo de humanidad total a ese tier, efecto, precio) y filas de
    continuación con más efectos. La última columna dice si es ACTIVABLE y su duración/enfriamiento."""
    out = []
    for sheet, slot in SHEETS.items():
        ws = wb[sheet]
        so = sheet == 'Sistema operativo'  # tiene una columna extra de tipo (Cyberdeck, Sandevistan...)
        typ_c, name_c, tier_c, cost_c, eff_c, price_c, extra_c = (1, 2, 3, 4, 5, 6, 7) if so else (None, 1, 2, 3, 4, 5, 6)
        blocks, last = [], 99
        for r in range(2, ws.max_row + 1):
            v = lambda c: ws.cell(r, c).value if c else None
            if so and v(typ_c) == 'OVERCLOCK' and not v(tier_c):
                continue  # fila que explica qué es el Overclock, no pertenece a ningún implante
            unique = str(v(tier_c)).strip().upper() == 'U'  # implante único: un solo nivel
            t = 1 if unique else v(tier_c) if isinstance(v(tier_c), int) else None
            if t and (t <= last or unique):
                blocks.append({'name': None, 'tiers': [None] * 3, 'costs': [None] * 3, 'prices': [None] * 3,
                               'desc': [], 'type': None, 'act': None, 'cur': t, 'unique': unique})
            if not blocks:
                continue
            b = blocks[-1]
            if t:
                b['cur'], last = t, t
                b['costs'][t - 1], b['prices'][t - 1] = num(v(cost_c)), num(v(price_c))
            b['name'] = b['name'] or v(name_c)
            b['type'] = b['type'] or v(typ_c)
            if v(eff_c):
                i = b['cur'] - 1
                b['tiers'][i] = ' | '.join(filter(None, [b['tiers'][i], re.sub(r'\s+', ' ', str(v(eff_c))).strip()]))
            x = re.sub(r'^ACTIVABLE,?\s*', '', str(v(extra_c) or '').strip())
            m = re.search(r'Duraci[oó]n (\d+) turnos?, Enfriamiento (\d+) turnos?', x)
            if m:
                b['act'] = f'D {m.group(1)}T, CD {m.group(2)}T'
                rest = x[m.end():].strip(' .')
                if rest:
                    b['desc'].append(rest)
            elif x and x != 'ACTIVABLE':
                b['desc'].append('Overclock:' if x == 'OVERCLOCK' else x)
        for b in blocks:
            if not b['name']:
                continue
            k = next(i for i, t in enumerate(b['tiers']) if t)
            if b['act']:  # el parser de la ficha reconoce "D 2T, CD 4T" como activable
                b['tiers'][k] += ' | ' + b['act']
            for i in range(1, 1 if b['unique'] else 3):  # tier sin costo propio: mantiene el anterior
                b['costs'][i] = b['costs'][i] if b['costs'][i] is not None else b['costs'][i - 1]
            typ = str(b['type'] or '').strip().capitalize()
            out.append({'v': 2, **({'unique': True} if b['unique'] else {}), 'name': title(b['name']), 'slot': 'Otros' if typ == 'Otros' else slot, 'minTier': k + 1,
                        'costs': [c or 0 for c in b['costs']], 'prices': b['prices'], 'tiers': b['tiers'],
                        'desc': ' '.join(filter(None, [typ if so and typ != 'Otros' else ''] + b['desc'])).replace('OVERLOCK', 'Overclock')})
    return out


WEAPON_COLS = ['calibre', 'rec', 'rango', 'precision', 'dano', 'efecto', 'pa', 'cap', 'price', 'marca', 'req', 'especial']


def split_damage(d):
    """'18+3d6/30+d6' -> ('18/30', '3d6/d6'): daño base y dados por modo de disparo."""
    parts = [re.match(r'\s*(\d+)\s*\+\s*(.+?)\s*$', m) for m in str(d).split('/')]
    if not all(parts):
        return str(d), ''
    return '/'.join(m.group(1) for m in parts), '/'.join(m.group(2) for m in parts)


def title(name):
    """'PING II' -> 'Ping II' (title() dejaría 'Ping Ii')."""
    return re.sub(r'\b[ivx]+\b', lambda m: m.group(0).upper(), str(name).strip().title(), flags=re.I)


def clean(v):
    return '' if v is None or str(v).strip() in ('-', '?') else str(v).strip()


def melee_quality(dmg, eff, pa, price):
    """Una calidad de arma cuerpo a cuerpo: 'POTx1.5+5+2D8' -> base 'POTx1.5+5' y dados '2D8'; '+5 crítico' del efecto."""
    m = re.match(r'(.*?)\+(\d*d\d+)$', dmg, re.I)
    c = re.search(r'\+(\d+) cr[ií]tico', eff, re.I)
    return {'base': m.group(1) if m else dmg, 'dados': m.group(2).upper() if m else '', 'crit': int(c.group(1)) if c else 0,
            'efecto': eff, 'pa': pa, 'price': price}


def items(wb):
    out = []
    # Armas de fuego: cada arma tiene hasta 4 filas seguidas (calidades) que solo cambian rango, puntería, PA y precio.
    ws, cat, typ = wb['Armas Puntería'], None, None
    for r in range(1, ws.max_row + 1):
        row = [ws.cell(r, c).value for c in range(1, 15)]
        if row[0] == 'TIPO':
            cat = str(row[1]).strip().capitalize()
            continue
        typ = clean(row[0]) or typ
        if not (row[1] and row[6]):
            continue  # notas de munición al pie
        w = dict(zip(WEAPON_COLS, (clean(v) for v in row[2:14])))
        variant = {k: w.pop(k) for k in ('rango', 'precision', 'pa', 'price')}
        if out and out[-1]['name'] == str(row[1]).strip() and out[-1]['cat'] == cat:
            out[-1]['variants'].append(variant)
            continue
        w['base'], w['dados'] = split_damage(w.pop('dano'))
        out.append({'kind': 'weapon', 'cat': cat, 'name': str(row[1]).strip(), 'tipo': typ, **w, **variant,
                    'quality': 1, 'variants': [variant]})
    # Cuerpo a cuerpo: categoría (solo en la primera fila del grupo), nombre, DES (PA para desenfundar), daño, efecto, PA y precio;
    # 3 filas seguidas por arma (calidades) que cambian daño, efecto, PA y precio.
    ws, cat = wb['Armas Cuerpo a Cuerpo'], None
    for r in range(2, ws.max_row + 1):
        group, name, des, dmg, eff, pa, price = (clean(ws.cell(r, c).value) for c in range(1, 8))
        cat = 'Cuerpo a cuerpo · ' + group.capitalize() if group else cat
        if not (name and dmg):
            continue
        variant = melee_quality(dmg, eff, pa, price)
        if out and out[-1]['name'] == title(name) and out[-1]['cat'] == cat:
            out[-1]['variants'].append(variant)
            continue
        out.append({'kind': 'weapon', 'cat': cat, 'name': title(name), 'skill': 'Pelea', 'tipo': cat.split(' · ')[1],
                    'desenfundar': des, **variant, 'quality': 1, 'variants': [variant]})
    ws = wb['Consumibles']
    for r in range(2, ws.max_row + 1):
        price, name, app, dur, desc, side = (ws.cell(r, c).value for c in range(1, 7))
        if name and name != 'MEDICAMENTOS':
            out.append({'kind': 'item', 'cat': 'Consumibles', 'name': title(name), 'attrs': {k: clean(v) for k, v in
                        [('Precio', price), ('Aplicación', app), ('Duración', dur), ('Efecto', desc), ('Efectos secundarios', side)] if clean(v)}})
    ws, cat = wb['Mejoras'], None
    for r in range(1, ws.max_row + 1):
        a, b, c, d = (ws.cell(r, k).value for k in range(1, 5))
        if b == 'EFECTO':
            cat = 'Mejoras · ' + str(a).strip().capitalize()
        elif a and b:
            out.append({'kind': 'item', 'cat': cat, 'name': str(a).strip(),
                        'attrs': {k: clean(v) for k, v in [('Efecto', b), ('Precio', c), ('Marca', d)] if clean(v)}})
    # Quickhacks: tipo, nombre, tier, PA, RAM, duración, descripción, precio. El nombre va solo en el primer tier;
    # cada tier es un objeto aparte ("Ping II"). Abajo hay una tabla de Turbocharge (sin tier) que no son quickhacks.
    ws, cat, name = wb['Quickhacks'], None, None
    for r in range(2, ws.max_row + 1):
        typ, nm, tier, pa, ram, dur, desc, price = (ws.cell(r, k).value for k in range(1, 9))
        if typ:
            cat = 'Quickhacks · ' + str(typ).strip().capitalize()
        name = nm or name
        if isinstance(tier, int):
            out.append({'kind': 'item', 'cat': cat, 'name': f"{title(name)} {'I' * tier if tier < 4 else tier}", 'attrs': {k: clean(v) for k, v in
                        [('Precio', price), ('RAM', ram), ('PA', pa), ('Duración', dur), ('Efecto', desc)] if clean(v)}})
    return out


def merits(wb):
    out, ws = [], wb['Méritos']
    for r in range(2, ws.max_row + 1):
        lvl, name, req, ranks, desc = (ws.cell(r, c).value for c in range(1, 6))
        if name:
            out.append({'lvl': int(lvl), 'name': str(name).strip(), 'req': str(req or '-').strip(),
                        'max': int(ranks or 1), 'desc': str(desc or '').strip()})
    return sorted(out, key=lambda m: m['lvl'])


if __name__ == '__main__':
    wb = openpyxl.load_workbook(sys.argv[1], data_only=True)  # precios calculados con fórmulas
    data = {'implants': implants(wb), 'merits': merits(wb), 'items': items(wb)}
    sys.stdout.reconfigure(encoding='utf-8')
    print('// Generado por tools/build_catalog.py; no editar a mano.')
    print('globalThis.CATALOG=' + json.dumps(data, ensure_ascii=False, indent=0) + ';')
