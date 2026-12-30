"""Rajd - gra rajdowa 3D: trasy, sprawdzanie tras i przejazdów po stronie serwera (bez Flaska i bazy).

Trasa = lista klocków (opis pól na górze static/js/rajd/trasa.js). Geometria, promienie i nawierzchnie są też w tym pliku JS -
zmieniać w obu miejscach. Osie: x, z w metrach, th = kierunek, przód = (sin th, cos th), th rośnie w lewo.
"""
import math
import re

RADII = [0, 14, 22, 34, 52, 80, 125]          # promień zakrętu 1-6 w metrach
GRIP = {'a': 1.0, 'g': 0.74, 'n': 0.5}        # asfalt / szuter / śnieg
ENVS = {'las': 'Las', 'jesien': 'Jesień', 'zima': 'Zima', 'pustynia': 'Pustynia'}
TIMES = {'dzien': 'Dzień', 'zachod': 'Zachód słońca', 'noc': 'Noc'}
CARS = {'maluch': 'Maluch Turbo', 'poldek': 'Poldek Caro', 'impreza': 'Hlywpreza', 'foka': 'Foka WRC', 'buggy': 'Buggy'}

MAX_PIECES = 300
MIN_LENGTH, MAX_LENGTH = 250, 8000            # długość trasy w metrach
MAX_TIME_MS = 15 * 60 * 1000
MAX_SPEED = 95                                # m/s - więcej nie da nawet przyspieszacz
GHOST_STEP_MS = 100                           # duch = [x, y, z, th] co tyle ms (decymetry, setne radiana)
MAX_DRAFTS = 20                               # szkiców na osobę
MAX_PUBLISHED = 30


def piece_length(p):
    return RADII[p['g']] * math.radians(p['a']) if p['k'] == 't' else p['l']


def clean_track(raw):
    """Sprawdza i normalizuje trasę z edytora. Zwraca (dane, None) albo (None, opis błędu)."""
    if not isinstance(raw, dict) or not isinstance(raw.get('pieces'), list):
        return None, 'Zły format trasy.'
    if not 1 <= len(raw['pieces']) <= MAX_PIECES:
        return None, f'Trasa musi mieć od 1 do {MAX_PIECES} klocków.'

    def number(value, low, high):
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not low <= value <= high:
            raise ValueError
        return round(value)

    pieces, height = [], 0
    try:
        for p in raw['pieces']:
            if p['k'] == 't':
                out = {'k': 't', 'g': number(p['g'], 1, 6), 'd': 1 if number(p['d'], -1, 1) > 0 else -1, 'a': number(p['a'], 10, 180)}
                if p.get('b'):
                    out['b'] = 1
            elif p['k'] == 's':
                out = {'k': 's', 'l': number(p['l'], 10, 300)}
                if p.get('f'):
                    if p['f'] not in ('jump', 'boost', 'water') or out['l'] < 40:
                        return None, 'Hopa, przyspieszacz i woda potrzebują prostej co najmniej 40 m.'
                    out['f'] = p['f']
            else:
                raise ValueError
            out['m'] = p.get('m', 'g')
            if out['m'] not in GRIP:
                raise ValueError
            out.update({key: 1 for key in ('c', 'w') if p.get(key)})
            dy = number(p.get('y') or 0, -40, 40)
            if dy:
                if abs(dy) > piece_length(out) * 0.3 + 0.5:
                    return None, 'Za stromo - podjazd może mieć najwyżej 30%.'
                out['y'] = dy
            height += dy
            if abs(height) > 200:
                return None, 'Trasa jest za wysoko albo za nisko (najwyżej 200 m).'
            pieces.append(out)
        seed = number(raw.get('seed') or 1, 1, 10 ** 6)
    except (KeyError, TypeError, ValueError, AttributeError):
        return None, 'Trasa zawiera nieprawidłowy klocek.'
    return {'v': 1, 'env': raw.get('env') if raw.get('env') in ENVS else 'las',
            'time': raw.get('time') if raw.get('time') in TIMES else 'dzien', 'seed': seed, 'pieces': pieces}, None


def track_length(data):
    return sum(piece_length(p) for p in data['pieces'])


def track_axis(data, step=4):
    """Oś drogi jako punkty (x, z, s) co ok. `step` metrów i dystanse checkpointów (bez mety)."""
    x = z = th = s = 0.0
    points, gates = [(0.0, 0.0, 0.0)], []
    for i, p in enumerate(data['pieces']):
        length = piece_length(p)
        if p.get('c') and i:
            gates.append(s)
        n = max(1, math.ceil(length / step))
        for j in range(1, n + 1):
            if p['k'] == 't':
                r, d = RADII[p['g']], p['d']
                t2 = th + d * math.radians(p['a']) * j / n
                points.append((x + math.cos(th) * r * d - math.cos(t2) * r * d,
                               z - math.sin(th) * r * d + math.sin(t2) * r * d, s + length * j / n))
            else:
                points.append((x + math.sin(th) * length * j / n, z + math.cos(th) * length * j / n, s + length * j / n))
        x, z = points[-1][0], points[-1][1]
        th += p['d'] * math.radians(p['a']) if p['k'] == 't' else 0
        s += length
    return points, gates


def par_ms(data):
    """Czas wzorcowy (1000 pkt): przejazd z rozsądną prędkością w zakrętach i przeciętnym autem. Liczony z samej trasy,
    więc autor nie może go sobie ustawić. Dobry przejazd jest o kilkanaście procent szybszy."""
    limits, grips = [], []
    for p in data['pieces']:
        grip = 25 * GRIP[p['m']]        # 25 = MU w fizyka.js
        speed = math.sqrt(grip * RADII[p['g']]) * 0.8 if p['k'] == 't' else 58
        if p.get('f') == 'water':
            speed = min(speed, 24)
        n = max(1, round(piece_length(p) / 2))
        limits += [speed] * n
        grips += [grip] * n
    step = track_length(data) / len(limits)
    for i in range(len(limits) - 2, -1, -1):
        limits[i] = min(limits[i], math.sqrt(limits[i + 1] ** 2 + 2 * 0.55 * grips[i] * step))
    v, t = 0.0, 0.0
    for limit, grip in zip(limits, grips):
        acc = 11 * max(0, 1 - (v / 57) ** 2) * (0.62 + 0.38 * min(1, grip / 13))
        new = min(limit, math.sqrt(v * v + 2 * acc * step))
        t += step / max(1.0, (v + new) / 2)
        v = new
    return round(t * 1000)


def points_for(par, time_ms):
    return min(3000, round(1000 * par / max(1, time_ms)))


def check_run(data, time_ms, ghost):
    """Czy duch przejazdu pasuje do trasy: start, wszystkie checkpointy po kolei, meta, możliwa prędkość. Opis błędu albo None."""
    length = track_length(data)
    if not length / MAX_SPEED * 1000 <= time_ms <= MAX_TIME_MS:
        return 'czas'
    steps = time_ms / GHOST_STEP_MS
    if not isinstance(ghost, list) or abs(len(ghost) - steps) > 4:
        return 'długość ducha'
    if not all(isinstance(p, list) and len(p) == 4 and all(type(v) is int and abs(v) < 10 ** 6 for v in p) for p in ghost):
        return 'format ducha'
    points, gates = track_axis(data)
    if math.hypot(ghost[0][0] / 10, ghost[0][2] / 10 - min(10, length * 0.1)) > 8:
        return 'start'
    finish = length - min(12, length * 0.1)
    targets = [min(points, key=lambda q: abs(q[2] - s)) for s in gates + [finish]]
    # przyspieszenia w duchu nie sprawdzamy - cofnięcie do checkpointu to przeskok; za to przeskok wolno zrobić tylko do tyłu
    passed = 0
    for i, p in enumerate(ghost):
        x, z = p[0] / 10, p[2] / 10
        if i:
            q = ghost[i - 1]
            if math.hypot(x - q[0] / 10, z - q[2] / 10) > MAX_SPEED * GHOST_STEP_MS / 1000 + 1.5:
                # cofamy się do ostatniego checkpointu; przedostatni i start też, bo „zaliczony” liczymy tu z zapasem 20 m
                back = [min(10, length * 0.1)] + gates[max(0, passed - 2):passed]
                spots = [min(points, key=lambda a: abs(a[2] - s)) for s in back]
                if all(math.hypot(x - a[0], z - a[1]) > 30 for a in spots):
                    return 'przeskok'
        while passed < len(targets) and math.hypot(x - targets[passed][0], z - targets[passed][1]) < 20:
            passed += 1
    if passed < len(targets):
        return f'checkpoint {passed + 1}/{len(targets)}'
    return None


# ===== Trasy oficjalne =====
# Zapis: s80 = prosta 80 m, L4:60 = lewy 4 o 60 stopni, P1:180 = nawrót w prawo; „asfalt/szuter/snieg” = nawierzchnia od tego miejsca.
# Dopiski: * checkpoint na początku, ^ hopa, > przyspieszacz, ~ woda, / pochylony zakręt, # wąsko, +6 / -6 zmiana wysokości.
BUILTIN = [
    ('hlywkowice', 'Hlywkowice', 'las', 'dzien', 11,
     'szuter s120 L5:45 s80 P4:60+4 s100* L4:90 s120^ P5:60-4 s60 L3:75* s80 P3:75 s100+5 L6:45 s120^* P4:90 s80-5 L5:60 s60~ P5:45 s120'),
    ('serpentyna', 'Serpentyna', 'jesien', 'zachod', 23,
     'asfalt s140 P5:60 s80+6 L4:75+6 s100+8* P1:180+3 s100+8 L1:180+3 s120+9* P2:120+3 s60 L5:60/ s140> P6:60* s80-8 L1:180-3 s90-8 P1:180-3 '
     's110-9* L3:90 s60 P4:90/ s100^-6 L5:45* s80-9 P3:60 s120'),
    ('zimowy_dym', 'Zimowy Dym', 'zima', 'dzien', 37,
     'snieg s120 L6:45 s60 P4:60 s80+5* L3:75 s60 P5:75 s100^ L4:60-5* s60 P2:90 s80 L5:90 s60# P4:45* s100 asfalt P5:60 s120> snieg L4:90* s60 P3:60 s80 L6:45 s120'),
    ('pustynna_strzala', 'Pustynna Strzała', 'pustynia', 'dzien', 41,
     'szuter s160 L6:60 s120^ P6:75+6 s140* L5:60 s120^ P4:75-6 s80 P5:60* s160> L6:90 s100^ L4:60+7* s80 P3:90 s120-7 L5:75 s60~ P6:60* s140^ L5:45 s160'),
    ('nocna_zmiana', 'Nocna Zmiana', 'las', 'noc', 59,
     'asfalt s120 L5:60 s80 P4:75 szuter s60* P4:45 s60+4 L2:90 s80 P5:90* s60~ L4:60 s60# L3:60 s60* P2:75-4 asfalt s120 P6:60 s100> L5:75/* s60 P4:60 szuter s80^ L3:75 s60 P5:60 s120'),
    ('turbo_petla', 'Turbo Pętla', 'pustynia', 'zachod', 73,
     'asfalt s120> L6:60/ s120^ L5:90/ s100>* L5:90/+4 s100+5 L5:90/ s140* P5:90/ s100> s80 P6:90/-5 s120^* s80> P4:120/-4 s80 L3:90 s100> L6:60/ s140^* P6:60/ s120'),
]
_TOKEN = re.compile(r'^(?:s(\d+)|([LP])([1-6]):(\d+))([*^>~/#]*)([+-]\d+)?([*^>~/#]*)$')


def parse_track(text, env, time_of_day, seed):
    surface, pieces = 'g', []
    for token in text.split():
        if token in ('asfalt', 'szuter', 'snieg'):
            surface = {'asfalt': 'a', 'szuter': 'g', 'snieg': 'n'}[token]
            continue
        m = _TOKEN.match(token)
        straight, side, grade, angle, flags, dy, flags2 = m.groups()
        flags += flags2
        p = {'k': 's', 'l': int(straight)} if straight else {'k': 't', 'g': int(grade), 'd': 1 if side == 'L' else -1, 'a': int(angle)}
        p['m'] = surface
        p['y'] = int(dy or 0)
        for sign, key, value in (('*', 'c', 1), ('/', 'b', 1), ('#', 'w', 1), ('^', 'f', 'jump'), ('>', 'f', 'boost'), ('~', 'f', 'water')):
            if sign in flags:
                p[key] = value
        pieces.append(p)
    data, error = clean_track({'env': env, 'time': time_of_day, 'seed': seed, 'pieces': pieces})
    if error:
        raise ValueError(error)
    return data


def builtin_tracks():
    return [(key, name, parse_track(text, env, time_of_day, seed)) for key, name, env, time_of_day, seed, text in BUILTIN]
