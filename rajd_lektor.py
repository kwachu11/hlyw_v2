# Generuje głosy pilota do gry Rajd: app/static/audio/rajd/<głos>.mp3 + app/static/js/rajd/pilot.js (początek i długość komend).
# Potrzebne tylko przy zmianie komend, nie na serwerze: pip install piper-tts lameenc pyworld
# i głosy pl_PL-darkman-medium, pl_PL-gosia-medium (.onnx + .onnx.json, licencja CC0) z huggingface.co/rhasspy/piper-voices.
# Uruchomienie: python rajd_lektor.py folder/z/głosami
# Komenda z końcówką _2, _3 to inna wersja tego samego tekstu - gra losuje.
import json
import re
import sys
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import lameenc
import numpy as np
import pyworld
from piper_tts import PiperVoice, SynthesisConfig

ROOT = Path(__file__).resolve().parent
LICZBY = ['jeden', 'dwa', 'trzy', 'cztery', 'pięć', 'sześć']
KOMENDY = {f'{k}{i}': f'{strona} {n}!' for k, strona in (('L', 'Lewy'), ('P', 'Prawy')) for i, n in enumerate(LICZBY, 1)}
KOMENDY.update({
    'L0': 'Nawrót w lewo!', 'P0': 'Nawrót w prawo!',
    'dlugi': 'Długi.', 'krotki': 'Krótki.', 'zaciska': 'Zaciska!', 'otwiera': 'Otwiera.',
    'hopa': 'Hopa!', 'woda': 'Uwaga, woda!', 'turbo': 'Przyspieszacz!', 'wasko': 'Uwaga, wąsko!',
    'zjazd': 'Ostro w dół!', 'podjazd': 'Pod górę.', 'szczyt': 'Przez szczyt.',
    'asfalt': 'Asfalt.', 'szuter': 'Szuter.', 'snieg': 'Uwaga, śnieg!',
    'm50': 'Pięćdziesiąt.', 'm100': 'Sto.', 'm150': 'Sto pięćdziesiąt.', 'm200': 'Dwieście.', 'm300': 'Trzysta.',
    'meta': 'Meta!', 'do_mety': 'Do mety!', '3': 'Trzy!', '2': 'Dwa!', '1': 'Jeden!', 'start': 'Start!',
    'poza': 'Wypadliśmy! Wracamy!', 'zawroc': 'Zawracaj! Zła strona!',
    'poza_2': 'No i pięknie, jesteśmy w lesie!', 'poza_3': 'Gdzie ty jedziesz?! Wracamy!',
    'start_2': 'Start! Gaz, gaz, gaz!', 'start_3': 'Start! Jedziemy, jedziemy!', 'hopa_2': 'Hopa! Trzymaj się!',
    'drzewo': 'Au! Uważaj!', 'drzewo_2': 'To było drzewo!', 'drzewo_3': 'Kto ci dał prawo jazdy?!',
    'lot': 'Lecimy!', 'lot_2': 'O matko!',
    'szybko': 'Świetnie, jesteśmy szybsi!', 'szybko_2': 'Dobrze idzie! Tak trzymaj!',
    'wolno': 'Tracimy czas! Ciśnij!', 'wolno_2': 'Szybciej, szybciej!',
    'rekord': 'Rekord trasy! Brawo!', 'rekord_2': 'Mamy to! Rekord trasy!',
    'zyciowka': 'Najlepszy czas! Dobra robota!', 'koniec': 'Meta! Koniec odcinka!', 'koniec_2': 'Meta! Następnym razem będzie szybciej!',
})


GLOSY = {'darek': ('pl_PL-darkman-medium.onnx', 1.12), 'gosia': ('pl_PL-gosia-medium.onnx', 1.05)}    # plik, podniesienie tonu
INTONACJA = 1.4         # powyżej ok. 1,5 komendy robią się niewyraźne; ile razy mocniej głos idzie w górę i w dół niż w surowym nagraniu
PROBY = 3               # tyle wersji każdej komendy; zostaje najżywsza


def ozyw(x, rate, ton):
    """Podkręca intonację (WORLD): surowy syntezator czyta komendy prawie na jednym tonie. Zwraca dźwięk i rozrzut tonu."""
    x = x.astype(np.float64)
    f0, t = pyworld.harvest(x, rate, f0_floor=60, f0_ceil=420)
    widmo, szum = pyworld.cheaptrick(x, f0, t, rate), pyworld.d4c(x, f0, t, rate)
    glos = f0 > 0
    if glos.sum() < 5:
        return x, 0
    lg = np.log(f0[glos])
    sr = np.median(lg)
    f0[glos] = np.exp(sr + np.clip((lg - sr) * INTONACJA, -.5, .55)) * ton
    return pyworld.synthesize(f0, widmo, szum, rate), float(np.clip(lg - sr, -.35, .35).std())


def nagraj(nazwa, plik, ton):
    voice = PiperVoice.load(plik)
    rate = voice.config.sample_rate
    cfg = SynthesisConfig(length_scale=0.95, noise_scale=0.6, noise_w_scale=0.4)

    def mow(tekst):
        naj = None
        for _ in range(PROBY):
            x = np.concatenate([c.audio_float_array for c in voice.synthesize(tekst, syn_config=cfg)])
            x, zywy = ozyw(x, rate, ton)
            if naj is None or zywy > naj[1]:
                naj = (x, zywy)
        x = naj[0]
        glosno = np.flatnonzero(np.abs(x) > 0.02 * np.abs(x).max())
        x = x[max(0, glosno[0] - int(.02 * rate)):glosno[-1] + int(.05 * rate)]     # bez ciszy na brzegach
        x = np.tanh(x / np.abs(x).max() * 1.1)                                      # głośniej i ostrzej, jak przez interkom
        return (x / np.abs(x).max() * .9).astype(np.float32)

    with ThreadPoolExecutor(4) as pool:
        nagrania = dict(zip(KOMENDY, pool.map(mow, KOMENDY.values())))
    przerwa = np.zeros(int(.2 * rate), dtype=np.float32)      # odstęp zakrywa przesunięcie dekodera MP3
    czesci, pozycje, n = [przerwa], {}, len(przerwa)
    for klucz, x in nagrania.items():
        pozycje[klucz] = [round(n / rate, 3), round(len(x) / rate, 3)]
        czesci += [x, przerwa]
        n += len(x) + len(przerwa)
    enc = lameenc.Encoder()
    enc.set_bit_rate(64); enc.set_in_sample_rate(rate); enc.set_channels(1); enc.set_quality(2)
    pcm = (np.concatenate(czesci) * 32767).astype('<i2').tobytes()
    (ROOT / f'app/static/audio/rajd/{nazwa}.mp3').write_bytes(bytes(enc.encode(pcm) + enc.flush()))
    print(f'{nazwa}: {len(KOMENDY)} komend, {n / rate:.1f} s')
    return pozycje


if __name__ == '__main__':
    with ProcessPoolExecutor() as pula:
        zad = {nazwa: pula.submit(nagraj, nazwa, str(Path(sys.argv[1]) / plik), ton) for nazwa, (plik, ton) in GLOSY.items()}
        glosy = {nazwa: z.result() for nazwa, z in zad.items()}
    js = ROOT / 'app/static/js/rajd/pilot.js'
    stare = json.loads(re.search(r'PILOT = (.*);', js.read_text(encoding='utf-8'))[1]) if js.exists() else {}
    glosy = {**stare, **glosy}        # głos ekipy (rajd_nagranie.py) zostaje
    js.write_text(
        '// Wygenerowane przez rajd_lektor.py: głos -> komenda pilota -> [początek s, długość s] w audio/rajd/<głos>.mp3\n'
        'export const PILOT = ' + json.dumps(glosy) + ';\n', encoding='utf-8')
