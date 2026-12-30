# Dodaje do gry Rajd głosy pilota nagrane przez ekipę: nagrania/1<końcówka>.m4a ... 4<końcówka>.m4a -> static/audio/rajd/<głos>.mp3
# + wpis w pilot.js. Nowy głos: tabela cięć, wpis w GLOSY niżej i opcja w templates/rajd.html.
# Potrzebne tylko przy nowych nagraniach, nie na serwerze: pip install av numpy lameenc
# CIECIA: komenda -> (plik, od, do) w sekundach; brzegi trafiają same w najcichsze miejsce obok, cisza jest obcinana.
import json
import re
from pathlib import Path

import av
import lameenc
import numpy as np

ROOT, RATE = Path(__file__).resolve().parent, 44100
CIECIA = {
    'L1': (1, 1.55, 2.52), 'L2': (1, 2.52, 3.48), 'L3': (1, 3.48, 4.53), 'L4': (1, 4.53, 5.55), 'L5': (1, 5.55, 6.5), 'L6': (1, 6.5, 7.47),
    'P1': (1, 7.47, 8.43), 'P2': (1, 8.43, 9.32), 'P3': (1, 9.32, 10.27), 'P4': (1, 10.27, 11.3), 'P5': (1, 11.3, 12.3), 'P6': (1, 12.3, 13.33),
    'L0': (1, 13.33, 14.5), 'P0': (1, 14.5, 15.7),
    'dlugi': (2, 1.8, 2.6), 'krotki': (2, 2.6, 3.5), 'zaciska': (2, 3.5, 4.42), 'otwiera': (2, 4.42, 5.27), 'hopa': (2, 5.27, 6.1),
    'woda': (2, 6.1, 7.28), 'turbo': (2, 7.28, 8.4), 'wasko': (2, 8.4, 9.68), 'zjazd': (2, 9.68, 10.75), 'asfalt': (2, 10.75, 11.7),
    'szuter': (2, 11.7, 12.65), 'snieg': (2, 12.65, 14.0), 'm50': (2, 14.0, 15.05), 'm100': (2, 15.05, 15.75), 'm150': (2, 15.75, 16.75),
    'm200': (2, 16.75, 17.6), 'm300': (2, 17.6, 18.55), 'do_mety': (2, 18.55, 19.6),
    '3': (3, 1.7, 2.6), '2': (3, 2.6, 3.5), '1': (3, 3.5, 4.5), 'start': (3, 4.5, 5.45), 'start_2': (3, 5.45, 7.02), 'start_3': (3, 7.02, 8.8),
    'rekord': (3, 8.8, 10.75), 'rekord_2': (3, 10.75, 13.5), 'zyciowka': (3, 13.5, 15.95), 'koniec': (3, 15.95, 17.86), 'koniec_2': (3, 17.86, 20.4),
    'poza': (4, 1.5, 3.07), 'poza_2': (4, 3.07, 4.6), 'poza_3': (4, 4.6, 6.35), 'zawroc': (4, 6.35, 8.07), 'hopa_2': (4, 8.07, 9.95),
    'drzewo': (4, 9.95, 11.4), 'drzewo_2': (4, 11.4, 12.9), 'drzewo_3': (4, 12.9, 14.95), 'lot': (4, 14.95, 15.8), 'lot_2': (4, 15.8, 17.0),
    'szybko': (4, 17.0, 19.13), 'szybko_2': (4, 19.13, 21.4), 'wolno': (4, 21.4, 23.12), 'wolno_2': (4, 23.12, 24.35),
}

CIECIA_ALA = {
    'L1': (1, 1.0, 2.05), 'L2': (1, 2.05, 3.07), 'L3': (1, 3.07, 4.24), 'L4': (1, 4.24, 5.48), 'L5': (1, 5.48, 6.72), 'L6': (1, 6.72, 7.87),
    'P1': (1, 7.87, 9.06), 'P2': (1, 9.06, 10.06), 'P3': (1, 10.06, 11.07), 'P4': (1, 11.07, 12.2), 'P5': (1, 12.2, 13.43), 'P6': (1, 13.43, 14.67),
    'L0': (1, 14.67, 15.84), 'P0': (1, 15.84, 17.3),
    'dlugi': (2, 1.45, 2.21), 'krotki': (2, 2.21, 3.21), 'zaciska': (2, 3.21, 4.34), 'otwiera': (2, 4.34, 5.15), 'hopa': (2, 5.56, 6.6),
    'woda': (2, 6.6, 8.36), 'turbo': (2, 8.36, 9.65), 'wasko': (2, 9.65, 10.98), 'zjazd': (2, 10.98, 12.1), 'asfalt': (2, 12.1, 13.03), 'szuter': (2, 13.03, 14.0),
    'snieg': (2, 14.0, 15.24), 'm50': (2, 15.24, 16.2), 'm100': (2, 16.2, 17.0), 'm150': (2, 17.0, 18.27), 'm200': (2, 18.27, 19.32), 'm300': (2, 19.32, 20.26),
    'do_mety': (2, 20.26, 21.4),
    '3': (3, 1.3, 2.0), '2': (3, 2.0, 2.56), '1': (3, 2.56, 3.13), 'start': (3, 3.13, 3.65), 'start_2': (3, 3.75, 5.65), 'start_3': (3, 5.65, 7.78),
    'rekord': (3, 7.78, 9.8), 'rekord_2': (3, 9.8, 12.0), 'zyciowka': (3, 12.0, 14.2), 'koniec': (3, 14.2, 16.28), 'koniec_2': (3, 16.28, 18.9),
    'poza': (4, 0.85, 2.62), 'poza_2': (4, 2.62, 4.73), 'poza_3': (4, 4.73, 6.8), 'zawroc': (4, 6.8, 9.07), 'hopa_2': (4, 9.07, 11.0),
    'drzewo': (4, 12.9, 14.52), 'drzewo_2': (4, 14.52, 15.95), 'drzewo_3': (4, 15.95, 17.87), 'lot': (4, 17.87, 19.4), 'lot_2': (4, 19.4, 20.67), 'szybko': (4, 20.67, 23.16),
    'szybko_2': (4, 23.16, 25.35), 'wolno': (4, 25.35, 27.2), 'wolno_2': (4, 27.2, 28.4),
}
# w pliku 4 zabrakło: poza_2, poza_3, wolno, wolno_2
CIECIA_BARTEK = {
    'L1': (1, 1.23, 2.74), 'L2': (1, 2.74, 4.00), 'L3': (1, 4.00, 5.29), 'L4': (1, 5.29, 6.51), 'L5': (1, 6.51, 7.80), 'L6': (1, 7.80, 9.23),
    'P1': (1, 9.23, 10.68), 'P2': (1, 10.68, 11.84), 'P3': (1, 11.84, 13.17), 'P4': (1, 13.17, 14.65), 'P5': (1, 14.65, 15.89), 'P6': (1, 15.89, 17.12),
    'L0': (1, 17.12, 18.24), 'P0': (1, 18.24, 19.71),
    'dlugi': (2, 1.11, 2.06), 'krotki': (2, 2.06, 3.03), 'zaciska': (2, 3.03, 4.10), 'otwiera': (2, 4.10, 5.12), 'hopa': (2, 5.12, 6.06), 'woda': (2, 6.06, 7.41),
    'turbo': (2, 7.41, 8.63), 'wasko': (2, 8.63, 9.96), 'zjazd': (2, 9.96, 11.11), 'asfalt': (2, 11.11, 11.96), 'szuter': (2, 11.96, 12.78), 'snieg': (2, 12.78, 14.04),
    'm50': (2, 14.04, 15.08), 'm100': (2, 15.08, 15.56), 'm150': (2, 15.56, 16.99), 'm200': (2, 16.99, 17.82), 'm300': (2, 17.82, 18.70), 'do_mety': (2, 18.70, 20.00),
    '3': (3, 0.67, 1.56), '2': (3, 1.56, 2.29), '1': (3, 2.29, 3.18), 'start': (3, 3.18, 4.18), 'start_2': (3, 4.18, 6.14), 'start_3': (3, 6.14, 8.25),
    'rekord': (3, 8.25, 10.13), 'rekord_2': (3, 10.13, 12.19), 'zyciowka': (3, 12.19, 14.82), 'koniec': (3, 14.82, 17.38), 'koniec_2': (3, 17.38, 20.36),
    'poza': (4, 2.45, 4.15), 'zawroc': (4, 4.15, 5.85), 'hopa_2': (4, 5.85, 7.50), 'drzewo': (4, 7.50, 9.31), 'drzewo_2': (4, 9.31, 10.80), 'drzewo_3': (4, 10.80, 12.89),
    'lot': (4, 12.89, 13.89), 'lot_2': (4, 13.89, 15.49), 'szybko': (4, 15.49, 17.44), 'szybko_2': (4, 17.44, 19.39),
}
# głos -> (końcówka nazwy pliku w nagrania/, cięcia, wyrównanie: 0 = bez zmian, 1 = ciche słowa tak głośne jak reszta)
GLOSY = {'ekipa': ('', CIECIA, 0), 'ala': ('_ala', CIECIA_ALA, .6), 'bartek': ('_bartek', CIECIA_BARTEK, .3)}      # ekipa = „PREZES”


def wczytaj(plik):
    zmiana, czesci = av.AudioResampler(format='s16', layout='mono', rate=RATE), []
    with av.open(str(plik)) as c:
        for ramka in c.decode(audio=0):
            czesci += [r.to_ndarray().ravel() for r in zmiana.resample(ramka)]
    return np.concatenate(czesci).astype(np.float32) / 32768


def glosnosc(x, okno=.02):
    n = int(okno * RATE)
    return np.sqrt(np.convolve(x ** 2, np.ones(n) / n, 'same') + 1e-12)


def potnij(nazwa, koncowka, ciecia, wyrownanie):
    pliki = {n: wczytaj(ROOT / 'nagrania' / f'{n}{koncowka}.m4a') for n in sorted({c[0] for c in ciecia.values()})}
    moc = {n: glosnosc(x) for n, x in pliki.items()}
    szum = {n: float(np.percentile(m, 10)) for n, m in moc.items()}

    def cicho(n, t, zapas=.17):
        a = max(0, int((t - zapas) * RATE))
        return a + int(np.argmin(moc[n][a:int((t + zapas) * RATE)]))

    przerwa = np.zeros(int(.2 * RATE), dtype=np.float32)
    czesci, pozycje, ile = [przerwa], {}, len(przerwa)
    for klucz, (n, od, do) in ciecia.items():
        a, b = cicho(n, od), cicho(n, do)
        e = moc[n][a:b]
        slychac = np.flatnonzero(e > max(e.max() * .025, szum[n] * 3.5))
        x = pliki[n][a + max(0, slychac[0] - int(.025 * RATE)):a + slychac[-1] + int(.05 * RATE)].copy()
        if wyrownanie:
            w = glosnosc(x, .16)
            x *= np.minimum((w.max() / np.maximum(w, 1e-5)) ** wyrownanie, 4)
        g = glosnosc(x)
        x = np.tanh(x * .17 / np.sqrt(np.mean(x[g > g.max() * .2] ** 2)))      # równa głośność wszystkich komend
        r = int(.008 * RATE)
        x[:r] *= np.linspace(0, 1, r)
        x[-r * 2:] *= np.linspace(1, 0, r * 2)
        pozycje[klucz] = [round(ile / RATE, 3), round(len(x) / RATE, 3)]
        czesci += [x, przerwa]
        ile += len(x) + len(przerwa)
    enc = lameenc.Encoder()
    enc.set_bit_rate(80); enc.set_in_sample_rate(RATE); enc.set_channels(1); enc.set_quality(2)
    pcm = (np.concatenate(czesci) * 32767).astype('<i2').tobytes()
    (ROOT / f'app/static/audio/rajd/{nazwa}.mp3').write_bytes(bytes(enc.encode(pcm) + enc.flush()))
    js = ROOT / 'app/static/js/rajd/pilot.js'
    tekst = js.read_text(encoding='utf-8')
    glosy = json.loads(re.search(r'PILOT = (.*);', tekst)[1])
    glosy[nazwa] = pozycje
    js.write_text(re.sub(r'PILOT = .*;', lambda _: 'PILOT = ' + json.dumps(glosy) + ';', tekst), encoding='utf-8')
    print(f'{nazwa}: {len(pozycje)} komend, {ile / RATE:.1f} s, najdłuższa {max(p[1] for p in pozycje.values())} s')


for glos, (koncowka, ciecia, wyrownanie) in GLOSY.items():
    brak = CIECIA.keys() - ciecia.keys()
    assert not ciecia.keys() - CIECIA.keys() and not [k for k in brak if k.split('_')[0] not in ('poza', 'wolno')], brak      # bez tych gra sobie radzi
    potnij(glos, koncowka, ciecia, wyrownanie)
