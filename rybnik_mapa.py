"""Robi mapę Rybnika do gry Hlyw City z danych OpenStreetMap (licencja ODbL, podpis jest w menu gry).

Użycie (potrzebne tylko do zmiany mapy, nie na serwerze):  pip install shapely;  python rybnik_mapa.py dane.json
dane.json = odpowiedź Overpass API na ZAPYTANIE. Wynik: app/static/js/miasto/rybnik.js
Układ gry: x = na zachód, z = na północ, metry od punktu LA/LO; w pliku liczby w decymetrach.
"""
import collections, json, math, os, random, sys

ZAPYTANIE = '''[out:json][timeout:60][bbox:50.0868,18.5300,50.1030,18.5525];
(way[highway];way[building];relation[building];way[waterway=river];way[natural~"^(water|wood)$"];way[leisure~"^(park|pitch|garden|playground|track)$"];
way[landuse~"^(forest|cemetery)$"];way[railway=rail];way[amenity=parking];node[highway~"^(crossing|traffic_signals)$"];node[place];way[place=square];node[natural=tree];node[amenity];node[tourism];node[historic];way[amenity][name];);
out geom;'''
if len(sys.argv) < 2:
    sys.exit(__doc__ + '\n' + ZAPYTANIE)

from shapely import STRtree
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import linemerge, polygonize, unary_union

LA, LO = 50.0955, 18.5425
KX, KY = 111320 * math.cos(math.radians(LA)), 111132
X0, X1, Z0, Z1 = -650, 750, -860, 750          # granice gry (x rośnie na zachód)
OBSZAR = box(X0, Z0, X1, Z1)
RZEKA_SZ, BLOK_MAX = 11, 42
rnd = random.Random(2027)

with open(sys.argv[1], encoding='utf-8') as f:
    EL = json.load(f)['elements']


def xy(p):
    return (-(p['lon'] - LO) * KX, (p['lat'] - LA) * KY)


def tag(e, k, d=None):
    return e.get('tags', {}).get(k, d)


def wielokat(e):
    if e['type'] == 'way':
        q = [xy(p) for p in e.get('geometry', [])]
        return Polygon(q).buffer(0) if len(q) > 3 and q[0] == q[-1] else None
    linie = [LineString([xy(p) for p in m['geometry']]) for m in e.get('members', []) if m.get('role') == 'outer' and len(m.get('geometry', [])) > 1]
    return unary_union(list(polygonize(unary_union(linie)))) if linie else None


def czesci(g, minimum=2.0):
    if g.is_empty:
        return []
    return [p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if isinstance(p, Polygon) and p.area > minimum]


# ---------- ulice ----------
GLOWNE = {'primary', 'secondary', 'tertiary', 'trunk'}
LACZNIKI = {'primary_link', 'secondary_link', 'tertiary_link'}
MALE = {'residential', 'unclassified', 'living_street'}
wezly, krawedzie, ulice, nr_ulicy = {}, {}, [], {}
boczne = []


def ulica(n):
    n = n or ''
    if n not in nr_ulicy:
        nr_ulicy[n] = len(ulice)
        ulice.append(n)
    return nr_ulicy[n]


def dodaj_krawedz(a, b, sz, fl, ul):
    if a != b:
        krawedzie[(a, b)] = (sz, fl, ul)


nowy = [-1]


def wezel(p):
    nowy[0] -= 1
    wezly[nowy[0]] = p
    return nowy[0]


for e in EL:
    h = tag(e, 'highway')
    if e['type'] != 'way' or not h or tag(e, 'area') == 'yes' or tag(e, 'tunnel') == 'yes':
        continue
    pkt = [xy(p) for p in e['geometry']]
    if h == 'service':
        if LineString(pkt).length > 22:
            boczne.append(LineString(pkt).buffer(2.1, cap_style='flat'))
        continue
    if h not in GLOWNE | LACZNIKI | MALE | {'pedestrian'}:
        continue
    jedno = tag(e, 'oneway') == 'yes' or tag(e, 'junction') == 'roundabout'
    try:
        pasy = int(tag(e, 'lanes', '0'))
    except ValueError:
        pasy = 0
    if h == 'pedestrian':
        sz = 6
    elif h in GLOWNE:
        sz = (7 if pasy >= 2 else 5.2) if jedno else max(8.6, min(13, pasy * 3.3))
    elif h in LACZNIKI:
        sz = 5
    else:
        sz = 5 if jedno else 5.6 if h == 'living_street' else 7
    fl = (1 if jedno else 0) | (2 if h == 'pedestrian' else 0) | (4 if h in GLOWNE else 0)
    ul = ulica(tag(e, 'name'))
    for (ida, a), (idb, b) in zip(zip(e['nodes'], pkt), zip(e['nodes'][1:], pkt[1:])):
        wa, wb = OBSZAR.covers(Point(a)), OBSZAR.covers(Point(b))
        if not wa and not wb:
            continue
        wezly.setdefault(ida, a)
        wezly.setdefault(idb, b)
        if not (wa and wb):
            c = LineString([a, b]).intersection(OBSZAR)
            k = min(c.coords, key=lambda q: math.dist(q, b if wa else a)) if not c.is_empty else (a if wa else b)
            n = wezel(tuple(k))
            if wa:
                idb, b = n, k
            else:
                ida, a = n, k
        dodaj_krawedz(ida, idb, sz, fl, ul)


def sasiedzi():
    s = collections.defaultdict(set)
    for a, b in krawedzie:
        s[a].add(b)
        s[b].add(a)
    return s


# usuwa zbędne punkty na prostych, potem dzieli za długie odcinki
zmiana = True
while zmiana:
    zmiana = False
    S = sasiedzi()
    for n, s in list(S.items()):
        if len(s) != 2 or S[n] is None:
            continue
        a, b = s
        if b in S[a]:
            continue
        w1 = krawedzie.get((a, n))
        w2 = krawedzie.get((n, b))
        if w1 is None and w2 is None:
            a, b = b, a
            w1, w2 = krawedzie.get((a, n)), krawedzie.get((n, b))
        if w1 is None or w1 != w2:
            continue
        L = LineString([wezly[a], wezly[b]])
        if L.length > BLOK_MAX or L.distance(Point(wezly[n])) > .35:
            continue
        del krawedzie[(a, n)], krawedzie[(n, b)]
        krawedzie[(a, b)] = w1
        S[a].discard(n); S[b].discard(n); S[a].add(b); S[b].add(a); S[n] = set()
        zmiana = True
for (a, b), w in list(krawedzie.items()):
    d = math.dist(wezly[a], wezly[b])
    k = math.ceil(d / BLOK_MAX)
    if k > 1:
        del krawedzie[(a, b)]
        A, B, o = wezly[a], wezly[b], a
        for i in range(1, k + 1):
            n = b if i == k else wezel((A[0] + (B[0] - A[0]) * i / k, A[1] + (B[1] - A[1]) * i / k))
            dodaj_krawedz(o, n, *w)
            o = n


def skladowe(graf):
    """Silnie spójne składowe (Kosaraju, bez rekurencji)."""
    odwr, V = collections.defaultdict(list), set(graf)
    for a in graf:
        for b in graf[a]:
            odwr[b].append(a)
            V.add(b)
    kol, byl = [], set()
    for v in V:
        if v in byl:
            continue
        st = [(v, iter(graf.get(v, ())))]
        byl.add(v)
        while st:
            u, it = st[-1]
            for w in it:
                if w not in byl:
                    byl.add(w)
                    st.append((w, iter(graf.get(w, ()))))
                    break
            else:
                kol.append(u)
                st.pop()
    byl, wyn = set(), []
    for v in reversed(kol):
        if v in byl:
            continue
        st, k = [v], set()
        byl.add(v)
        while st:
            u = st.pop()
            k.add(u)
            for w in odwr[u]:
                if w not in byl:
                    byl.add(w)
                    st.append(w)
        wyn.append(k)
    return max(wyn, key=len)


S = sasiedzi()
calosc = skladowe(S)
krawedzie = {k: v for k, v in krawedzie.items() if k[0] in calosc}
G = collections.defaultdict(list)
for (a, b), (sz, fl, ul) in krawedzie.items():
    if not fl & 2:
        G[a].append(b)
        if not fl & 1:
            G[b].append(a)
ruch = skladowe(G)
for (a, b), (sz, fl, ul) in list(krawedzie.items()):
    if not (a in ruch and b in ruch):
        krawedzie[(a, b)] = (sz, fl | 8, ul)
S = sasiedzi()
ident = {n: i for i, n in enumerate(sorted(S, key=str))}
odcinki = [(LineString([wezly[a], wezly[b]]), sz, fl, ul) for (a, b), (sz, fl, ul) in krawedzie.items()]
osie = STRtree([o[0] for o in odcinki])
jezdnia = unary_union([o[0].buffer(o[1] / 2, quad_segs=3) for o in odcinki if not o[2] & 2])
deptak = unary_union([o[0].buffer(o[1] / 2, quad_segs=3) for o in odcinki if o[2] & 2] + [wielokat(e) for e in EL if tag(e, 'place') == 'square' and e['type'] == 'way' and wielokat(e) is not None])

# ---------- rzeka ----------
rz = linemerge([LineString([xy(p) for p in e['geometry']]) for e in EL if tag(e, 'waterway') == 'river' and e['type'] == 'way'])
rz = max(rz.geoms, key=lambda g: g.length) if hasattr(rz, 'geoms') else rz
rz = rz.intersection(box(X0 - 700, Z0 - 120, X1 + 700, Z1 + 120))
rz = max(rz.geoms, key=lambda g: g.length) if hasattr(rz, 'geoms') else rz
rz = rz.simplify(1.2)
if rz.coords[0][1] > rz.coords[-1][1]:
    rz = LineString(list(rz.coords)[::-1])
koryto = rz.buffer(RZEKA_SZ / 2, cap_style='flat', join_style='mitre')
brzeg = [rz.offset_curve(s * RZEKA_SZ / 2, join_style='mitre') for s in (1, -1)]

# ---------- budynki ----------
RYNEK = Point(28, 35)
KAMIENICE = ['#d9b98a', '#c99a72', '#e2cfa8', '#c7ab8e', '#d2a58a', '#bcb09c', '#e6d8b8', '#b98a6a', '#cdbf9f', '#dcb6a0']
TYNKI = ['#efe6d2', '#e8cfae', '#d9e0d2', '#f0d9c9', '#e3d6bd', '#d6d9dd', '#e9dcae']
BLOKI = ['#e8d3a8', '#c9d8c0', '#e3b9a0', '#c3d0dd', '#e6dcc6', '#d8c1c9']
KOLORY = {'red': '#a4482f', 'yellow': '#e3c066', 'white': '#eeece4', 'gray': '#a3a7ab', 'grey': '#a3a7ab', 'brown': '#8a5f45', 'beige': '#e0d0ad', 'orange': '#d98a4a', 'green': '#8fae83', 'pink': '#dfaaa6', 'blue': '#8fabc6'}
blokada = jezdnia.buffer(.4)
domy = []
for e in EL:
    b = tag(e, 'building')
    if not b or b in ('roof', 'no') or tag(e, 'layer', '0').startswith('-'):
        continue
    g = wielokat(e)
    if g is None or g.is_empty or not OBSZAR.buffer(-3).contains(g):
        continue
    pole0 = g.area
    if g.intersects(blokada):
        g = g.difference(blokada)
    if g.intersects(koryto):
        g = g.difference(koryto.buffer(.6))
    nazwa = tag(e, 'name', '')
    for p in czesci(g.simplify(.45), 16):
        if p.area < pole0 * .2:
            continue
        p = Polygon(p.exterior)
        try:
            pietra = float(tag(e, 'building:levels', '0'))
        except ValueError:
            pietra = 0
        pole, odl = p.area, p.distance(RYNEK)
        if b in ('garage', 'garages', 'outbuilding', 'shed', 'hut') or pole < 45:
            st, h = 'garaz', 2.8
        elif b in ('church', 'chapel'):
            st, h = 'kosciol', 13 if b == 'church' else 7
        elif b in ('apartments',) and pietra >= 4 or b in ('residential', 'apartments') and pietra >= 4 and odl > 260:
            st, h = 'blok', pietra * 3
        elif b in ('retail', 'supermarket') or pole > 1700 and b == 'yes':
            st, h = 'sklep', max(6, pietra * 4)
        elif b in ('industrial', 'warehouse', 'roundhouse', 'hangar'):
            st, h = 'magazyn', max(7, pietra * 3.2)
        elif b in ('office', 'school', 'public', 'government', 'hospital', 'university', 'college', 'kindergarten', 'transportation'):
            st, h = 'biuro', (pietra or 3) * 3.4
        elif odl < 330 or b == 'commercial':
            st, h = 'kamienica', (pietra or (2 if pole < 110 else rnd.choice([2, 3, 3, 4]))) * 3.3
        elif pole < 260:
            st, h = 'dom', 5.6 if (pietra or 2) >= 2 else 3.6
        else:
            st, h = 'blok' if b in ('residential', 'apartments') else 'biuro', (pietra or 3) * 3.1
        kol = tag(e, 'building:colour', '')
        kol = KOLORY.get(kol, kol if len(kol) == 7 and kol[0] == '#' else None) or rnd.choice({'kamienica': KAMIENICE, 'dom': TYNKI, 'blok': BLOKI, 'garaz': ['#a7a29a', '#b3aa98', '#9a9f9c'], 'sklep': ['#d5d8dc', '#c9ccd2', '#dcd6cb'], 'magazyn': ['#7f8b92', '#8a6f5a', '#9a8f7a'], 'biuro': ['#c9ccd2', '#d8d2c4', '#b9c4cd', '#e2dccd'], 'kosciol': ['#d8d0c0']}[st])
        try:
            h = float(tag(e, 'height', h))
        except ValueError:
            pass
        domy.append({'p': p, 'h': h, 'st': st, 'k': kol, 'n': nazwa, 'c': p.representative_point()})


def znajdz(tekst):
    k = [d for d in domy if tekst in d['n']]
    return max(k, key=lambda d: d['p'].area) if k else None


def przy(e, n):
    q = Point(-e, n)
    return min(domy, key=lambda d: d['p'].distance(q))


WYJATKI = [('Bazylika', 24, 'kosciol', '#8f4a38', 'bazylika'), ('Wniebowzięcia', 12, 'kosciol', '#eeece4', 'wieza'), ('Matki Boskiej Bolesnej', 14, 'kosciol', '#e3c9a0', 'wieza'), ('Królowej Apostołów', 15, 'kosciol', '#9a5a40', 'wieza'), ('Świętego Józefa', 16, 'kosciol', '#8f4d38', 'wieza'), ('Piotra i Pawła', 13, 'kosciol', '#b0654a', 'wieza'),
           ('Focus Park', 20, 'sklep', '#979899', None), ('Rybnik Plaza', 13, 'sklep', '#c9b9a0', None), ('Okrąglak', 11, 'szklo', '#9fb6c4', None), ('Teatr Ziemi', 14, 'biuro', '#eeece4', None), ('Zamek w', 12, 'kamienica', '#e3c066', None), ('Dworzec kolejowy', 13, 'kamienica', '#eeece4', None), ('Hermes', 22, 'szklo', '#8d99a5', None), ('Juliusz', 13, 'kamienica', '#a4583f', None)]
for t, h, st, k, zn in WYJATKI:
    d = znajdz(t)
    if d:
        d.update(h=h, st=st, k=k, zn=zn)
    else:
        print('brak budynku', t)
przy(-68, 46).update(zn='ratusz', h=12, k='#e8d9b0', st='kamienica')          # stary ratusz przy Rynku (muzeum)
drzewko = STRtree([d['p'] for d in domy])
sciany = unary_union([d['p'] for d in domy])


def zajete(p, z=0.0):
    return len(drzewko.query(p.buffer(z) if z else p, predicate='intersects')) > 0


# ---------- warstwy ziemi ----------
def suma(war):
    return unary_union([g.buffer(0) for g in (wielokat(e) for e in EL if e['type'] == 'way' and war(e)) if g is not None and not g.is_empty])


parkingi = suma(lambda e: tag(e, 'amenity') == 'parking' and tag(e, 'parking', 'surface') == 'surface')
zielen = suma(lambda e: tag(e, 'leisure') in ('park', 'garden', 'playground') or tag(e, 'natural') == 'wood' or tag(e, 'landuse') in ('forest', 'cemetery'))
boiska = suma(lambda e: tag(e, 'leisure') in ('pitch', 'track'))
stawy = suma(lambda e: tag(e, 'natural') == 'water').difference(jezdnia.buffer(1))
stawy = unary_union([p for p in czesci(stawy, 25) if not p.intersects(koryto)])
asfalt = unary_union([jezdnia, unary_union(boczne).union(parkingi).difference(koryto)])
kraw = asfalt.buffer(-.3)          # chodnik zachodzi na skraj jezdni, żeby nie było szpar
chodnik = jezdnia.buffer(2.5, quad_segs=2).union(deptak).difference(kraw)
srodek = RYNEK.buffer(300).difference(koryto.buffer(3)).difference(zielen).difference(boiska)
chodnik = chodnik.union(srodek.difference(kraw))
OBSZAR2 = box(X0 - 60, Z0 - 60, X1 + 60, Z1 + 60)


def kafle(g, sim=.12, minimum=1.5):
    """Dzieli warstwę na kafle 200 m, żeby przeglądarka szybko pocięła ją na trójkąty."""
    wyn = []
    x = X0 - 60
    g = g.intersection(OBSZAR2).simplify(sim)
    while x < X1 + 60:
        z = Z0 - 60
        while z < Z1 + 60:
            for p in czesci(g.intersection(box(x, z, x + 200, z + 200)), minimum):
                wyn.append([ring(p.exterior)] + [ring(i) for i in p.interiors if Polygon(i).area > 1])
            z += 200
        x += 200
    return [w for w in wyn if len(w[0]) >= 6]


def dm(v):
    return int(round(v * 10))


def ring(r):
    o = []
    for x, z in list(r.coords)[:-1]:
        q = (dm(x), dm(z))
        if not o or q != tuple(o[-2:]):
            o += q
    return o


# ---------- drobiazgi przy ulicach ----------
zebry, swiatla = [], set()
skrzyz = [n for n in S if len(S[n]) > 2]
for e in EL:
    h = tag(e, 'highway')
    if e['type'] != 'node' or h not in ('crossing', 'traffic_signals'):
        continue
    p = Point(xy(e))
    if not OBSZAR.contains(p):
        continue
    i = min((int(q) for q in osie.query(p.buffer(6))), key=lambda q: odcinki[q][0].distance(p) + (50 if odcinki[q][2] & 2 else 0), default=None)
    if i is None or odcinki[i][2] & 2:
        continue
    if h == 'crossing':
        (a, b) = odcinki[i][0].coords
        zebry.append([dm(p.x), dm(p.y), round(math.atan2(b[0] - a[0], b[1] - a[1]) * 100), dm(odcinki[i][1])])
    if h == 'traffic_signals' or tag(e, 'crossing') == 'traffic_signals':
        n = min(skrzyz, key=lambda q: math.dist(wezly[q], (p.x, p.y)))
        if h == 'traffic_signals' and math.dist(wezly[n], (p.x, p.y)) < 35 and all(math.dist(wezly[n], wezly[m]) > 30 for m in swiatla):
            swiatla.add(n)

zakaz = unary_union([asfalt, koryto.buffer(1)])
lampy = []
for (a, b), (sz, fl, ul) in krawedzie.items():
    A, B = wezly[a], wezly[b]
    d = math.dist(A, B)
    dx, dz = (B[0] - A[0]) / d, (B[1] - A[1]) / d
    ile = 0 if d < 14 else 2 if d > 34 and fl & 4 else 1
    for i in range(ile):
        u, s = d * (i + .5) / ile, 1 if (i + ident[a]) % 2 else -1
        q = Point(A[0] + dx * u - dz * s * (sz / 2 + .8), A[1] + dz * u + dx * s * (sz / 2 + .8))
        if zajete(q, .5) or zakaz.contains(q) or any(math.dist(l[:2], (q.x, q.y)) < 17 for l in lampy):
            continue
        lampy.append((q.x, q.y, math.atan2(dz * s, -dx * s)))

wolne = unary_union([asfalt.buffer(.7), deptak.buffer(-1), koryto.buffer(1.2), stawy.buffer(.5), boiska]).union(sciany.buffer(1.4))
drzewa = []


def drzewo(x, z, od=3.0, rodz=0):
    q = Point(x, z)
    if wolne.contains(q) or any(abs(x - d[0]) < od and abs(z - d[1]) < od for d in drzewa):
        return
    drzewa.append((x, z, rodz))


from shapely.prepared import prep
wolne_g, wolne = wolne, prep(wolne)
for e in EL:
    if tag(e, 'natural') == 'tree':
        x, z = xy(e)
        if X0 < x < X1 and Z0 < z < Z1:
            drzewo(x, z, 3, 0)
for p in czesci(zielen, 200):
    x0, z0, x1, z1 = p.bounds
    pp = prep(p)
    for _ in range(int(p.area / 150)):
        x, z = rnd.uniform(x0, x1), rnd.uniform(z0, z1)
        if pp.contains(Point(x, z)) and OBSZAR.contains(Point(x, z)):
            drzewo(x, z, 5, rnd.random() < .25)
for _ in range(5200):
    x, z = rnd.uniform(X0, X1), rnd.uniform(Z0, Z1)
    if RYNEK.distance(Point(x, z)) > 240:
        drzewo(x, z, 9, rnd.random() < .3)
for _ in range(700):                       # zielony pas za granicą mapy
    b, d = rnd.randrange(4), rnd.uniform(5, 55)
    x, z = (rnd.uniform(X0 - 50, X1 + 50), (Z1 + d) if b else (Z0 - d)) if b < 2 else ((X1 + d) if b == 2 else (X0 - d), rnd.uniform(Z0 - 50, Z1 + 50))
    drzewo(x, z, 5, rnd.random() < .5)

miejsca = []
for p in czesci(parkingi, 140):
    r = list(p.minimum_rotated_rectangle.exterior.coords)
    a, b = (r[0], r[1]) if math.dist(r[0], r[1]) > math.dist(r[1], r[2]) else (r[1], r[2])
    c = r[2] if a == r[0] else r[3]
    L, K = math.dist(a, b), math.dist(b, c)
    ux, uz, vx, vz = (b[0] - a[0]) / L, (b[1] - a[1]) / L, (c[0] - b[0]) / K, (c[1] - b[1]) / K
    kand = [(a[0] + ux * u + vx * w, a[1] + uz * u + vz * w) for u in range(2, int(L) - 1, 3) for w in ([3.2, K - 3.2] if K > 11 else [K / 2]) if L > 8 and K > 4]
    rnd.shuffle(kand)
    n = 0
    for x, z in kand:
        A = Point(x, z).buffer(2.4)
        if n < min(9, p.area / 130) and p.contains(A) and not jezdnia.intersects(A) and OBSZAR.contains(A) and not zajete(A):
            miejsca.append([dm(x), dm(z), round(math.atan2(vx, vz) * 100)])
            n += 1

# rampy: przeskoki przez Nacynę tam, gdzie obok jest wolne miejsce i nie ma mostu
rampy, skoki = [], []
wys = prep(sciany.union(jezdnia.buffer(-1)))
for i in range(30, int(rz.length) - 30, 6):
    p, q = rz.interpolate(i - 6), rz.interpolate(i + 6)
    c = rz.interpolate(i)
    if not OBSZAR.buffer(-70).contains(c):
        continue
    d = p.distance(q)
    nx, nz = (q.y - p.y) / d, -(q.x - p.x) / d
    pas = LineString([(c.x - nx * 48, c.y - nz * 48), (c.x + nx * 48, c.y + nz * 48)]).buffer(5, cap_style='flat')
    if sciany.intersects(pas) or stawy.intersects(pas) or jezdnia.intersection(koryto).distance(c) < 16 or any(math.dist(s[:2], (c.x, c.y)) < 170 for s in skoki) or rz.intersection(pas).length > 13:
        continue
    skoki.append((c.x, c.y, nx, nz))
    for s in (1, -1):
        rampy.append([dm(c.x - nx * s * 11), dm(c.y - nz * s * 11), round(math.atan2(nx * s, nz * s) * 100), 70, 90, 26])
    drzewa = [t for t in drzewa if not pas.contains(Point(t[0], t[1]))]
    lampy = [t for t in lampy if not pas.contains(Point(t[0], t[1]))]
for p in sorted(czesci(parkingi, 1500), key=lambda q: -q.area):
    c = p.representative_point()
    if len(rampy) - 2 * len(skoki) < 5 and c.buffer(9).within(p) and OBSZAR.buffer(-40).contains(c) and not zajete(c, 24) and all(math.dist((r[0] / 10, r[1] / 10), (c.x, c.y)) > 150 for r in rampy):
        th = next((t for t in (0, 1.57, 3.14, -1.57) if not zajete(LineString([(c.x, c.y), (c.x + math.sin(t) * 45, c.y + math.cos(t) * 45)]), 4)), None)
        if th is not None:
            rampy.append([dm(c.x), dm(c.y), round(th * 100), 50, 90, 26])
            miejsca = [m for m in miejsca if math.dist((m[0] / 10, m[1] / 10), (c.x, c.y)) > 13]

# barierki mostów i zapory na końcach ulic
bariery = []
for L, sz, fl, ul in odcinki:
    k = L.intersection(rz)
    if k.is_empty or not isinstance(k, Point):
        continue
    (ax, az), (bx, bz) = L.coords
    d = L.length
    dx, dz = (bx - ax) / d, (bz - az) / d
    for s in (1, -1):
        o = sz / 2 + 2.5
        q = LineString([(k.x + dx * u - dz * s * o, k.y + dz * u + dx * s * o) for u in (-9, 9)]).difference(jezdnia.buffer(.6))
        for c in (q.geoms if hasattr(q, 'geoms') else [q]):
            if c.length > 3:
                bariery.append([dm(v) for w in (c.coords[0], c.coords[-1]) for v in w])
zapory = []
for n, s in S.items():
    x, z = wezly[n]
    if min(x - X0, X1 - x, z - Z0, Z1 - z) < .5:
        m = next(iter(s))
        zapory.append([dm(x), dm(z), round(math.atan2(x - wezly[m][0], z - wezly[m][1]) * 100), dm((krawedzie.get((n, m)) or krawedzie[(m, n)])[0])])

# szyldy sklepów na kamienicach w śródmieściu
szyldy = []
for i, d in enumerate(domy):
    if d['st'] not in ('kamienica', 'sklep') or d.get('zn') or d['p'].distance(RYNEK) > 420 or d['n'] and d['st'] == 'sklep':
        continue
    r = list(d['p'].exterior.coords)
    if not d['p'].exterior.is_ccw:
        r = r[::-1]
    kand = []
    for a, b in zip(r, r[1:]):
        L = math.dist(a, b)
        if L < 6:
            continue
        nx, nz = (b[1] - a[1]) / L, -(b[0] - a[0]) / L
        m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        q = Point(m[0] + nx * 3, m[1] + nz * 3)
        o = min((odcinki[int(j)][0].distance(q) for j in osie.query(q.buffer(11))), default=99)
        if o < 10 and not zajete(q):
            kand.append((o - L * .2, m, nx, nz, L))
    if kand and rnd.random() < .5:
        _, m, nx, nz, L = min(kand)
        szyldy.append([dm(m[0] + nx * .16), dm(m[1] + nz * .16), round(math.atan2(nx, nz) * 100), dm(min(8.5, L - .8))])

# puszki do znalezienia
puszki = []
twarde = prep(unary_union([sciany.buffer(1.6), koryto.buffer(2.5), stawy.buffer(1)]))
for _ in range(9000):
    x, z = rnd.uniform(X0 + 40, X1 - 40), rnd.uniform(Z0 + 40, Z1 - 40)
    q = Point(x, z)
    if len(puszki) < 24 and not twarde.contains(q) and not jezdnia.contains(q) and jezdnia.distance(q) < 28 and all(math.dist(p, (x, z)) > 190 for p in puszki) and all(math.dist(t[:2], (x, z)) > 1.6 for t in drzewa):
        puszki.append((x, z))

tory = []
for e in EL:
    if tag(e, 'railway') == 'rail' and e['type'] == 'way':
        g = LineString([xy(p) for p in e['geometry']]).simplify(.4).intersection(OBSZAR2)
        for c in (g.geoms if hasattr(g, 'geoms') else [g]):
            if c.length > 8:
                tory.append([dm(v) for w in c.coords for v in w])

STYLE = ['kamienica', 'blok', 'dom', 'garaz', 'biuro', 'sklep', 'magazyn', 'szklo', 'kosciol']
kolory = sorted({d['k'] for d in domy})
dane = {
    'granice': [X0, X1, Z0, Z1], 'style': STYLE, 'kolory': kolory, 'ulice': ulice,
    'wezly': [dm(v) for n in sorted(ident, key=ident.get) for v in wezly[n]],
    'odcinki': [v for (a, b), (sz, fl, ul) in krawedzie.items() for v in (ident[a], ident[b], dm(sz), fl, ul)],
    'swiatla': sorted(ident[n] for n in swiatla),
    'domy': [[dm(d['h']), STYLE.index(d['st']), kolory.index(d['k']), ring(d['p'].exterior)] + ([d['zn']] if d.get('zn') else []) for d in domy],
    'rzeka': [dm(v) for p in rz.coords for v in p], 'brzegi': [[dm(v) for p in b.coords for v in p] for b in brzeg],
    'asfalt': kafle(asfalt), 'chodnik': kafle(chodnik), 'zielen': kafle(zielen.difference(koryto.buffer(.5)), .6, 60), 'boiska': kafle(boiska.difference(koryto.buffer(.5)), .3, 60), 'stawy': [ring(p.exterior) for p in czesci(stawy.simplify(.5), 25) if OBSZAR.contains(p)],
    'zebry': zebry, 'lampy': [v for l in lampy for v in (dm(l[0]), dm(l[1]), round(l[2] * 100))], 'drzewa': [v for t in drzewa for v in (dm(t[0]), dm(t[1]), int(t[2]))],
    'miejsca': miejsca, 'rampy': rampy, 'skoki': [[dm(s[0]), dm(s[1]), round(math.atan2(s[2], s[3]) * 100)] for s in skoki], 'bariery': bariery, 'zapory': zapory, 'szyldy': szyldy, 'puszki': [[dm(x), dm(z)] for x, z in puszki], 'tory': tory,
}
cel = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'app', 'static', 'js', 'miasto', 'rybnik.js')
with open(cel, 'w', encoding='utf-8', newline='\n') as f:
    f.write('// Śródmieście Rybnika. Plik robi rybnik_mapa.py - nie poprawiać ręcznie. Dane: © autorzy OpenStreetMap, licencja ODbL.\nexport default ' + json.dumps(dane, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('kB', os.path.getsize(cel) // 1024, {k: len(v) for k, v in dane.items()}, 'ruch', len(ruch), 'z', len(S))
print({k: len(json.dumps(v)) // 1024 for k, v in dane.items() if len(json.dumps(v)) > 9000})
print('style', collections.Counter(d['st'] for d in domy), 'skoki', [(round(-s[0]), round(s[1])) for s in skoki])
