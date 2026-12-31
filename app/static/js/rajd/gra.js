// Rajd - przejazd: pętla gry, kamera, sterowanie, licznik, pilot, duchy, cofanie do checkpointu.
import * as THREE from 'three';
import { zbuduj, teren, przeszkody, notatki, punkt, NAWIERZCHNIE } from './trasa.js';
import { Auto, DT } from './fizyka.js';
import { Swiat, Czastki, Slady } from './swiat.js';
import { zrobAuto, sprzataj } from './auta3d.js';
import { Fajerwerki, nowyRok } from './fajerwerki.js';
import { Powtorka, klatkaFilmu } from './powtorka.js';

const $ = (s, o = document) => o.querySelector(s);
export const czas = ms => { const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60; return `${m}:${String(s).padStart(2, '0')}.${String(Math.floor(ms) % 1000).padStart(3, '0')}`; };
export const roznica = ms => (ms < 0 ? '−' : '+') + (Math.abs(ms) / 1000).toFixed(2);
const mix = (a, b, t) => a + (b - a) * t;
const katDiff = a => Math.atan2(Math.sin(a), Math.cos(a));
const KROK_DUCHA = 100;           // ms, tak samo jak GHOST_STEP_MS w app/rajd.py
const KOLORY_G = ['#ff2d2d', '#ff4b2d', '#ff7a1f', '#ffae1f', '#ffd93b', '#b7e04a', '#5fd46a'];
const DUCHY = ['#5ab0f2', '#6fd26f', '#ff7ad9', '#ffcc00'];

// strzałka zakrętu: im niższy numer, tym mocniej zagięta
export function ikonaNotatki(n) {
    if (n.g === null) return `<svg viewBox="0 0 100 100"><text x="50" y="72" text-anchor="middle" font-size="64" fill="#fff">${n.znak || '•'}</text></svg>`;
    const kat = [180, 125, 95, 72, 52, 34, 18][n.g] * Math.PI / 180, r = [15, 20, 25, 32, 44, 66, 120][n.g];
    const k = Math.min(kat, Math.PI), ex = r * (1 - Math.cos(k)), ey = r * Math.sin(k), px = 50 - ex / 2, dol = 88, sr = n.g === 0 ? 42 : Math.max(34, dol - 26 - ey / 2);
    const x = px + ex, y = sr - ey + (n.g === 0 ? 0 : 8), kx = Math.sin(k), ky = -Math.cos(k), dl = n.g === 0 ? 22 : 12;
    const x2 = x + kx * dl, y2 = y + ky * dl, h = 15;
    const grot = [[x2 + kx * h, y2 + ky * h], [x2 - ky * h * .85, y2 + kx * h * .85], [x2 + ky * h * .85, y2 - kx * h * .85]].map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
    return `<svg viewBox="0 0 100 100"><g ${n.d > 0 ? 'transform="translate(100 0) scale(-1 1)"' : ''} fill="none" stroke="${KOLORY_G[n.g]}" stroke-width="11" stroke-linecap="round">
        <path d="M${px.toFixed(1)} ${dol} V${(sr + (n.g === 0 ? 0 : 8)).toFixed(1)} A${r} ${r} 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}"/><polygon points="${grot}" fill="${KOLORY_G[n.g]}" stroke="none"/></g></svg>`;
}

export function rysujMape(cv, T, opcje = {}) {
    const g = cv.getContext('2d'), z = T.zakres, w = cv.width, h = cv.height, m = opcje.margines || 10;
    const sk = Math.min((w - 2 * m) / (z.x1 - z.x0 || 1), (h - 2 * m) / (z.z1 - z.z0 || 1)), ox = (w - (z.x1 - z.x0) * sk) / 2, oz = (h - (z.z1 - z.z0) * sk) / 2;
    const P = (x, zz) => [ox + (z.x1 - x) * sk, oz + (z.z1 - zz) * sk];
    g.clearRect(0, 0, w, h); g.lineCap = g.lineJoin = 'round';
    for (const [szer, kol] of [[opcje.gr ? opcje.gr + 4 : 8, 'rgba(0,0,0,.75)'], [opcje.gr || 4, '#fff']]) {
        g.lineWidth = szer; g.strokeStyle = kol; g.beginPath();
        for (let i = 0; i < T.n; i += 4) g.lineTo(...P(T.X[i], T.Z[i]));
        g.lineTo(...P(T.X[T.n - 1], T.Z[T.n - 1])); g.stroke();
    }
    const kropka = (s, k, r) => { const p = punkt(T, s); g.fillStyle = k; g.beginPath(); g.arc(...P(p.x, p.z), r, 0, 7); g.fill(); };
    T.bramki.forEach(s => kropka(s, '#ffcc00', opcje.gr || 4)); kropka(T.startS, '#6fd26f', (opcje.gr || 4) + 1.5); kropka(T.meta, '#e5322d', (opcje.gr || 4) + 1.5);
    return P;
}

export class Gra {
    // o: {el, dane, nazwa, auto, kolor, duchy:[{name, time, splits, path, car}], ust, dzwiek, onStart(), onMeta(wynik), onWyjscie(), test}
    constructor(o) {
        this.o = o; this.el = o.el; this.ust = o.ust; this.dz = o.dzwiek;
        this.T = zbuduj(o.dane); this.G = teren(this.T);
        this.jakosc = this.ust.jakosc === 'auto' ? (matchMedia('(pointer: coarse)').matches ? 1 : 2) : { niska: 0, srednia: 1, wysoka: 2 }[this.ust.jakosc];
        this.P = przeszkody(this.T, this.G, [350, 600, 950][this.jakosc]);
        this.auto = new Auto(this.T, this.G, o.auto, this.P); this.notatki = notatki(this.T);
        this.klaw = {}; this.dotyk = { l: 0, p: 0, gaz: 0, ham: 0, reczny: 0 };
        const cv = $('canvas.rj-3d', this.el);
        this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: this.jakosc > 0, powerPreference: 'high-performance' });
        this.r.shadowMap.enabled = this.jakosc > 0; this.r.shadowMap.type = THREE.PCFSoftShadowMap; this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.15;
        this.px = Math.min(devicePixelRatio || 1, [1, 1.5, 2][this.jakosc]);
        this.kam = new THREE.PerspectiveCamera(65, 1, .1, 1000);
        this.sw = new Swiat(this.T, this.G, this.P, this.jakosc);
        this.noc = o.dane.time === 'noc';
        this.a3 = zrobAuto(o.auto, o.kolor, false, this.noc); this.sw.scena.add(this.a3);
        if (this.noc) {
            const l = this.reflektor = new THREE.SpotLight('#fff1cf', 900, 130, .55, .55, 1.6); l.position.set(0, 1.1, 1.4); l.target.position.set(0, -.6, 22);
            this.a3.add(l, l.target);
        }
        this.cz = new Czastki(this.sw.scena, this.jakosc ? 260 : 120); this.sl = new Slady(this.sw.scena);
        this.faj = new Fajerwerki(this.sw.scena, this.jakosc, this.noc, g => { if (g) this.dz.huk(g); }); this.swieto = nowyRok();
        this.duchy = (o.duchy || []).map((d, i) => {
            const kol = DUCHY[i % DUCHY.length], g = zrobAuto(d.car || 'impreza', null, kol);
            const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
            x.font = '700 34px Barlow, Arial'; x.textAlign = 'center'; x.lineWidth = 7; x.strokeStyle = 'rgba(0,0,0,.8)'; x.strokeText(d.name, 128, 42, 250); x.fillStyle = kol; x.fillText(d.name, 128, 42, 250);
            const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true })); s.scale.set(3.4, .85, 1); s.position.y = 2.4; g.add(s);
            this.sw.scena.add(g); return { ...d, g, napis: s, kol };
        });
        // porównanie na checkpointach: pierwszy wybrany duch
        this.wzor = this.duchy.find(d => d.splits && d.splits.length === this.T.bramki.length) || null;
        const mapa = $('.rj-mapa', this.el); this.mapaTlo = document.createElement('canvas'); this.mapaTlo.width = mapa.width; this.mapaTlo.height = mapa.height; this.mP = rysujMape(this.mapaTlo, this.T);
        this.podepnij(); this.rozmiar(); this.nowy();
        this.ost = performance.now(); this.petla = this.petla.bind(this); this.raf = requestAnimationFrame(this.petla);
    }

    podepnij() {
        const on = this.zd = [], dodaj = (ob, t, f, op) => { ob.addEventListener(t, f, op); on.push([ob, t, f, op]); };
        const MAPA = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'p', KeyD: 'p', ArrowUp: 'gaz', KeyW: 'gaz', ArrowDown: 'ham', KeyS: 'ham', Space: 'reczny' };
        dodaj(window, 'keydown', e => {
            if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
            if (this.pow) { if (e.code === 'Escape') { e.preventDefault(); this.pow.koniec(); } else if (e.code === 'Space' && !e.repeat) { e.preventDefault(); this.pow.przelacz(); } return; }
            if (MAPA[e.code]) { this.klaw[MAPA[e.code]] = 1; e.preventDefault(); if (e.target.blur) e.target.blur(); return; }
            if (e.repeat) return;
            if (e.code === 'KeyR') this.cofnij(); else if (e.code === 'Backspace' || e.code === 'KeyN') { e.preventDefault(); this.nowy(); }
            else if (e.code === 'KeyC') this.zmienKamere(); else if (e.code === 'Escape') this.o.onWyjscie();
        });
        dodaj(window, 'keyup', e => { if (MAPA[e.code]) this.klaw[MAPA[e.code]] = 0; });
        dodaj(window, 'blur', () => { this.klaw = {}; });
        dodaj(window, 'resize', () => this.rozmiar());
        // schowana karta zatrzymuje grę, a czas na serwerze leci - taki przejazd i tak by przepadł
        dodaj(document, 'visibilitychange', () => { if (this.pow) { this.ost = performance.now(); if (document.hidden) this.dz.gra(false); this.pow.ukryta(document.hidden); return; } if (document.hidden) { this.dz.gra(false); if (this.stan !== 'meta') this.przerwany = true; } else { this.ost = performance.now(); if (this.przerwany) { this.nowy(); this.pokaz('Przejazd przerwany', 'Zaczynasz od nowa', 2); } } });
        for (const b of this.el.querySelectorAll('[data-dotyk]')) {
            const k = b.dataset.dotyk, wl = v => e => { e.preventDefault(); this.dotyk[k] = v; b.classList.toggle('on', !!v); if (v && b.setPointerCapture) try { b.setPointerCapture(e.pointerId); } catch (x) { /* nieistotne */ } };
            dodaj(b, 'pointerdown', wl(1)); dodaj(b, 'pointerup', wl(0)); dodaj(b, 'pointercancel', wl(0)); dodaj(b, 'contextmenu', e => e.preventDefault());
        }
        for (const b of this.el.querySelectorAll('[data-gra]')) dodaj(b, 'click', () => { b.blur(); ({ cofnij: () => this.cofnij(), nowy: () => this.nowy(), kamera: () => this.zmienKamere(), wyjdz: () => this.o.onWyjscie() })[b.dataset.gra](); });
    }
    // powtórka z kamerami przy trasie; film = zapis skrótu do pliku
    powtorka(film, onKoniec) {
        if (this.stan !== 'meta' || this.pow || this.film.length < 30) return false;
        try { this.pow = new Powtorka(this, film, onKoniec); } catch (e) { console.error(e); this.stan = 'meta'; return false; }
        return true;
    }
    // w Sylwestra i Nowy Rok rakiety lecą przez cały przejazd
    fajerwerki(dt, k) {
        if (this.swieto && this.stan !== 'cofanie' && (this.fajT = (this.fajT || 0) + dt) > (this.noc ? 1.1 : 1.7)) { this.fajT = Math.random() * .5; this.faj.przed(k.x, k.y, k.z, k.th); }
        this.faj.krok(dt, this.wys, this.kam);
    }
    zmienKamere() { this.ust.kamera = (this.ust.kamera + 1) % 4; this.o.zapiszUst(); this.kamP = null; }
    rozmiar() {
        const [w, h] = this.wymiar || [this.el.clientWidth, this.el.clientHeight], px = this.wymiar ? 1 : this.px; if (!w || !h) return;      // film ma stały rozmiar
        this.r.setPixelRatio(px); this.r.setSize(w, h, false); this.kam.aspect = w / h; this.wys = h * px;
    }

    nowy() {
        if (this.pow) this.pow.koniec(true); this.film = []; this.ciecie = false; this.faj.czysc();
        this.przerwany = false; this.auto.naStart(); this.ak = 0; this.stan = 'odliczanie'; this.odl = 3.2; this.ostCyfra = 4;
        this.cpI = 0; this.splity = []; this.nI = 0; this.nCzytana = 0; this.sciezka = []; this.slad = []; this.ostCof = -99; this.meta = null; this.zlaStrona = 0; this.cofniec = 0;
        this.kamP = null; this.cz.czysc(); this.sl.przerwa(); this.dz.gra(true); this.dz.cisza();
        this.el.classList.remove('rj-cofa', 'rj-meta'); $('.rj-komunikat', this.el).classList.remove('on'); $('.rj-split', this.el).classList.remove('on');
        this.poprz = this.klatkaAuta(); this.tekstNot = null;
        if (this.o.onNowy) this.o.onNowy();
    }
    klatkaAuta() { const a = this.auto; return { x: a.x, y: a.y, z: a.z, th: a.th }; }
    pokaz(t, pod = '', ile = 1.2) { const k = $('.rj-komunikat', this.el); k.innerHTML = ''; const b = document.createElement('b'), s = document.createElement('span'); b.textContent = t; s.textContent = pod; k.append(b, s); k.classList.add('on'); this.komDo = performance.now() + ile * 1000; }

    sterowanie() {
        const k = this.klaw, d = this.dotyk; let skret = (k.l || d.l ? 1 : 0) - (k.p || d.p ? 1 : 0), gaz = k.gaz || d.gaz ? 1 : 0, ham = k.ham || d.ham ? 1 : 0, reczny = !!(k.reczny || d.reczny);
        const pad = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean);
        if (pad) {
            const x = pad.axes[0] || 0, b = i => pad.buttons[i] ? pad.buttons[i].value : 0;
            if (Math.abs(x) > .12) skret = -Math.sign(x) * ((Math.abs(x) - .12) / .88) ** 1.3;
            if (b(14)) skret = 1; if (b(15)) skret = -1;
            gaz = Math.max(gaz, b(7), b(0)); ham = Math.max(ham, b(6), b(2)); reczny = reczny || b(1) > .5;
            if (b(3) > .5 && !this.padY) this.cofnij(); this.padY = b(3) > .5; if (b(9) > .5 && !this.padS) this.nowy(); this.padS = b(9) > .5;
        }
        if (this.ust.autogaz && this.el.classList.contains('rj-dotyk') && !ham) gaz = 1;
        return { skret, gaz, ham, reczny };
    }

    // cofanie w czasie: auto wraca po swoim śladzie do checkpointu, zegar dalej tyka
    cofnij(glos = false) {
        if (this.stan !== 'jazda') return;
        this.stan = 'cofanie'; this.cofniec++; this.dz.gra(false); this.dz.ton(900, .7, 'sawtooth', .12, 120); if (glos) this.dz.mow(['poza'], true);
        const cel = this.cpI ? this.T.bramki[this.cpI - 1] : this.T.startS, n = this.slad.length;
        this.cof = { t: 0, ile: Math.min(1.1, .35 + n * .004), klatki: this.slad.length ? this.slad : [this.klatkaAuta()], cel };
        this.el.classList.add('rj-cofa'); this.cz.czysc();
    }
    koniecCofania() {
        const a = this.auto, t = a.t, lotny = this.cpI && t - this.ostCof > 6;      // drugi raz pod rząd = start z miejsca
        a.ustaw(this.cof.cel + 1, lotny ? Math.min(26, (this.cpV || 0) * .7) : 0); a.t = t; this.ostCof = t; this.slad = []; this.stan = 'jazda'; this.ciecie = true;
        this.poprz = this.klatkaAuta(); this.kamP = null; this.sl.przerwa(); this.el.classList.remove('rj-cofa'); this.dz.gra(true);
        const s = a.r.s; this.nI = this.notatki.findIndex(n => n.s > s + 2); if (this.nI < 0) this.nI = this.notatki.length; this.nCzytana = this.nI;
    }

    krok(we) {
        const a = this.auto;
        if (Math.floor(a.t * 1000 / KROK_DUCHA + 1e-6) >= this.sciezka.length) this.sciezka.push([Math.round(a.x * 10), Math.round(a.y * 10), Math.round(a.z * 10), Math.round(katDiff(a.th) * 100)]);
        if (this.stan === 'cofanie') { a.t += DT; this.cof.t += DT; if (this.cof.t >= this.cof.ile) this.koniecCofania(); return; }
        const sp = a.r.s; this.poprz = this.klatkaAuta(); a.krok(we); const s = a.r.s;
        if ((this.nk = (this.nk || 0) + 1) % 4 === 0) { this.slad.push(this.klatkaAuta()); if (this.slad.length > 1200) this.slad.shift(); if (this.film.length < 27000 && (this.stan !== 'meta' || this.metaT < 2.2)) { this.film.push(klatkaFilmu(a, this.ciecie)); this.ciecie = false; } }
        if (this.stan === 'meta') return;
        const cp = this.T.bramki[this.cpI];
        if (cp !== undefined && s >= cp && sp < cp + 40) {
            if (Math.abs(a.r.lat) > a.r.w / 2 + 6) { this.pokaz('Ominięty checkpoint!', 'Wracamy', 1.4); return this.cofnij(); }
            const t = Math.round(a.t * 1000); this.splity.push(t); this.cpI++; this.cpV = Math.hypot(a.vx, a.vz); this.slad = [];
            this.dz.ton(880, .12, 'square', .12); setTimeout(() => this.dz.ton(1320, .18, 'square', .12), 90);
            const el = $('.rj-split', this.el), d = this.wzor ? t - this.wzor.splits[this.cpI - 1] : null;
            el.innerHTML = `<small>Checkpoint ${this.cpI}/${this.T.bramki.length}</small><b>${czas(t)}</b>` + (d === null ? '' : `<i class="${d <= 0 ? 'lepiej' : 'gorzej'}">${roznica(d)}</i>`);
            if (d !== null) setTimeout(() => this.gadaj(d <= 0 ? 'szybko' : 'wolno'), 350);
            el.classList.add('on'); this.splitDo = performance.now() + 2600;
        }
        if (s >= this.T.meta && this.cpI === this.T.bramki.length) {
            // dokładny moment przecięcia mety w środku kroku
            const cz = s > sp ? (this.T.meta - sp) / (s - sp) : 1, t = Math.round((a.t - DT * (1 - Math.min(1, Math.max(0, cz)))) * 1000);
            this.stan = 'meta'; this.meta = { time: t, splits: this.splity, ghost: this.sciezka, car: this.o.auto, cofniec: this.cofniec }; this.metaT = 0;
            this.el.classList.add('rj-meta'); this.dz.cisza(); this.dz.ton(660, .5, 'triangle', .3, 1320); this.faj.salwa(a.x, a.y, a.z, this.swieto ? 18 : 9, this.swieto ? 6 : 3); if (this.swieto) this.pokaz('Do siego roku!', 'Fajerwerki stawia hlyw.pl', 2.4); this.o.onMeta(this.meta); return;
        }
        if (a.pozaTrasa()) { this.pokaz('Poza trasą!', 'Cofamy do checkpointu', 1.4); this.cofnij(true); }
    }

    // komentarz pilota - tylko gdy nie zagłuszy następnego zakrętu i nie za często
    gadaj(k) {
        const a = this.auto, n = this.notatki[this.nCzytana], t = performance.now(); if (this.stan !== 'jazda' || this.dz.zajety() || !this.dz.umie(k) || t < (this.gadDo || 0) || n && n.s - a.r.s < Math.max(8, a.przod) * 3.8 + 14) return;
        this.gadDo = t + 7000; this.dz.mow([k]);
    }
    pilot() {
        const a = this.auto, s = a.r.s, v = Math.max(6, a.przod), N = this.notatki;
        while (this.nI < N.length && N[this.nI].s < s + 1) this.nI++;
        if (this.stan === 'jazda') {
            this.nCzytana = Math.max(this.nCzytana, this.nI);
            const n = N[this.nCzytana];
            if (n && this.dz.zajety() < .15 && n.s - s < v * (1.5 + this.dz.dlugosc(n.slowa)) + 14) { this.dz.mow(n.slowa); this.nCzytana++; }
        }
        const n = N[this.nI], k = N[this.nI + 1], el = $('.rj-nota', this.el);
        if (n !== this.tekstNot) {
            this.tekstNot = n; $('.rj-nota-ikona', el).innerHTML = n ? ikonaNotatki(n) : ''; $('.rj-nota-nr', el).textContent = n && n.g ? n.g : ''; $('.rj-nota-tekst', el).textContent = n ? n.tekst : '';
            $('.rj-nota-dalej', el).innerHTML = k ? ikonaNotatki(k) : ''; el.style.setProperty('--k', n && n.g !== null ? KOLORY_G[n.g] : '#fff');
        }
        if (n) { const d = Math.max(0, Math.round((n.s - s) / 5) * 5); $('.rj-nota-m', el).textContent = d + ' m'; el.classList.toggle('blisko', d < v * 1.6); el.classList.toggle('daleko', d > 260); } else el.classList.add('daleko');
    }

    efekty(dt) {
        const a = this.auto; if (this.stan === 'cofanie') return;
        const v = Math.hypot(a.vx, a.vz), sn = Math.sin(a.th), cs = Math.cos(a.th), u = this.a3.userData;
        this.kurzT = (this.kurzT || 0) + dt * (a.naw === 'a' ? (a.poslizg > 2.5 ? 45 : 0) : Math.min(70, v * 1.6 + a.poslizg * 8)) * (this.jakosc ? 1 : .5);
        const kol = this.kolKurz || (this.kolKurz = { a: new THREE.Color('#b9bcc2'), g: new THREE.Color('#a98a62'), n: new THREE.Color('#f3f8fd'), t: new THREE.Color({ zima: '#f3f8fd', pustynia: '#d0a468' }[this.o.dane.env] || '#7d7450'), w: new THREE.Color('#cfe8f5') });
        if (this.noc && !this.przyc) { this.przyc = 1; for (const k in kol) kol[k].multiplyScalar(.35); }
        while (this.kurzT > 1 && !a.wPowietrzu) {
            this.kurzT--; const b = Math.random() < .5 ? .7 : -.7, x = a.x - sn * 1.4 + cs * b, z = a.z - cs * 1.4 - sn * b;
            this.cz.dodaj(x, a.y + .15, z, a.vx * .25 + (Math.random() - .5) * 2, .8 + Math.random() * 1.6, a.vz * .25 + (Math.random() - .5) * 2, kol[a.naw], .7 + Math.random() * .6, a.naw === 'a' ? .35 : .45);
        }
        this.kurzT = Math.min(this.kurzT, 2);
        if (a.wWodzie && v > 5) for (let i = 0; i < 5; i++) this.cz.dodaj(a.x + cs * (i % 2 ? 1 : -1), a.y + .2, a.z - sn * (i % 2 ? 1 : -1), a.vx * .4 + (Math.random() - .5) * 7, 3 + Math.random() * 4, a.vz * .4 + (Math.random() - .5) * 7, kol.w, .6, .6);
        if (!a.wPowietrzu && (a.poslizg > (a.naw === 'a' ? 2 : 1) || (a.hamAkt && v > 12))) for (const [i, b] of [[0, .72], [1, -.72]]) this.sl.dodaj(i, a.x - sn * 1.2 + cs * b, a.y + .03 + (a.nachL || 0) * b, a.z - cs * 1.2 - sn * b, a.th); else this.sl.przerwa();
        if (a.uderzenie > .25 && !this.byloUd) { this.dz.huk(a.uderzenie); this.byloUd = true; if (a.uderzenie > .5) this.gadaj('drzewo'); if (navigator.vibrate) navigator.vibrate(60); } if (a.uderzenie < .1) this.byloUd = false;
        if (a.ladowanie > .2 && !this.byloLad) { this.dz.huk(a.ladowanie * .7); this.byloLad = true; } if (a.ladowanie < .1) this.byloLad = false;
        if (a.lot > .55 && !this.byloLot) { this.byloLot = true; this.gadaj('lot'); } if (!a.wPowietrzu) this.byloLot = false;
        u.swT.emissiveIntensity = a.hamAkt ? 2.4 : this.noc ? .7 : .25;
    }

    ustawModel(g, k, dt) {
        const a = this.auto, u = g.userData; g.position.set(k.x, k.y, k.z); g.rotation.order = 'YXZ';
        this.pX = mix(this.pX || 0, a.wPowietrzu ? -Math.max(-.3, Math.min(.3, a.vy * .02)) : -Math.atan(a.nachP), Math.min(1, dt * 12)); this.pZ = mix(this.pZ || 0, a.wPowietrzu ? 0 : Math.atan(a.nachL), Math.min(1, dt * 12));
        g.rotation.set(this.pX, k.th, this.pZ);
        const v = Math.hypot(a.vx, a.vz), przech = Math.max(-.09, Math.min(.09, a.obrot * v * .0035));
        u.nad.rotation.z = mix(u.nad.rotation.z, przech, Math.min(1, dt * 8)); u.nad.rotation.x = mix(u.nad.rotation.x, a.hamAkt ? .03 : a.gazAkt && v < 30 ? -.022 : 0, Math.min(1, dt * 7));
        u.nad.position.y = mix(u.nad.position.y, a.wPowietrzu ? .07 : -a.ladowanie * .14 + (a.naw !== 'a' && v > 4 ? (Math.random() - .5) * .025 : 0), Math.min(1, dt * 18));
        for (const w of u.kola) { w.userData.w.rotation.x += a.przod * dt / w.userData.r; if (w.userData.przod) w.rotation.y = a.skret * .5; w.position.y = w.userData.r - (a.wPowietrzu ? .08 : 0); }
    }

    ustawDuchy() {
        const t = this.stan === 'odliczanie' ? 0 : (this.stan === 'meta' ? this.meta.time + this.metaT * 1000 : this.auto.t * 1000), i = t / KROK_DUCHA;
        for (const d of this.duchy) {
            const n = Math.floor(i), p = d.path[Math.min(n, d.path.length - 1)], q = d.path[Math.min(n + 1, d.path.length - 1)], f = Math.hypot(q[0] - p[0], q[2] - p[2]) > 110 ? 0 : i - n;
            const x = mix(p[0], q[0], f) / 10, z = mix(p[2], q[2], f) / 10; d.g.position.set(x, mix(p[1], q[1], f) / 10, z); d.g.rotation.y = p[3] / 100 + katDiff((q[3] - p[3]) / 100) * f;
            // tuż przy naszym aucie duch znika, żeby nie zasłaniał drogi
            const od = Math.hypot(x - this.auto.x, z - this.auto.z); d.g.visible = i < d.path.length + 20 && od > 1.5; d.napis.material.opacity = Math.max(.15, Math.min(1, od / 14)); d.x = x; d.z = z;
        }
    }

    kamera(k, dt) {
        const a = this.auto, v = Math.hypot(a.vx, a.vz), tr = this.ust.kamera, K = this.kam, pion = K.aspect < 1;
        let fov = mix(62, 80, Math.min(1, v / 62) ** 1.4) + a.turbo * .5; if (pion) fov = Math.min(98, fov + 16);
        K.fov = mix(K.fov, fov, Math.min(1, dt * 4)); K.updateProjectionMatrix();
        if (this.stan === 'meta') {
            const q = this.metaT * .5 + k.th + 2.4; K.position.set(k.x + Math.sin(q) * 7, Math.max(k.y + 2.4, this.G.wys(k.x + Math.sin(q) * 7, k.z + Math.cos(q) * 7) + 1), k.z + Math.cos(q) * 7); K.lookAt(k.x, k.y + 1.9, k.z); return;
        }
        const sn = Math.sin(k.th), cs = Math.cos(k.th); this.a3.userData.nad.visible = tr !== 3; for (const w of this.a3.userData.kola) w.visible = tr !== 3;
        if (tr >= 2) {      // maska / zderzak
            const wy = tr === 2 ? 1.62 : .75, od = tr === 2 ? -.35 : 1.9;
            K.position.set(k.x + sn * od, k.y + wy, k.z + cs * od); K.lookAt(k.x + sn * 20, k.y + wy - .9 - this.pX * 20, k.z + cs * 20); K.rotateZ(this.pZ * .6); if (tr === 2) this.a3.userData.nad.visible = true; return;
        }
        const ruch = v > 4 && a.przod > 0 ? katDiff(Math.atan2(a.vx, a.vz) - k.th) : 0, cel = k.th + ruch * .55;
        if (!this.kamP) this.kamP = { th: k.th, y: k.y };
        this.kamP.th += katDiff(cel - this.kamP.th) * Math.min(1, dt * 7); this.kamP.y = mix(this.kamP.y, k.y, Math.min(1, dt * 11));
        const od = (tr === 1 ? 8.8 : 6) + v * .022, wy = (tr === 1 ? 3.6 : 2.35), x = k.x - Math.sin(this.kamP.th) * od, z = k.z - Math.cos(this.kamP.th) * od;
        const dr = (a.naw === 't' ? .05 : .012) * Math.min(1, v / 25) + a.uderzenie * .25 + a.ladowanie * .15;
        K.position.set(x + (Math.random() - .5) * dr, Math.max(this.kamP.y + wy, this.G.wys(x, z) + .9) + (Math.random() - .5) * dr, z + (Math.random() - .5) * dr);
        K.lookAt(k.x + Math.sin(this.kamP.th) * 6, this.kamP.y + 1.15, k.z + Math.cos(this.kamP.th) * 6);
    }

    hud(lic) {
        const a = this.auto, E = this.hE || (this.hE = { km: $('.rj-km', this.el), bieg: $('.rj-bieg', this.el), luk: $('.rj-luk', this.el), czas: $('.rj-czas', this.el), naw: $('.rj-naw', this.el), post: $('.rj-postep i', this.el), kom: $('.rj-komunikat', this.el), sp: $('.rj-split', this.el), mapa: $('.rj-mapa', this.el).getContext('2d') });
        const km = Math.round(Math.hypot(a.vx, a.vz) * 3.6), t = this.meta ? this.meta.time : this.stan === 'odliczanie' ? 0 : a.t * 1000, teraz = performance.now();
        E.km.textContent = this.stan === 'cofanie' ? 0 : km; E.bieg.textContent = lic.bieg; E.luk.style.strokeDashoffset = 251 * (1 - Math.min(1, lic.obr)); E.luk.style.stroke = lic.obr > .93 ? '#e5322d' : '#ffcc00';
        E.czas.textContent = czas(t); E.naw.textContent = NAWIERZCHNIE[a.naw].nazwa; E.post.style.width = Math.min(100, a.r.s / this.T.meta * 100) + '%';
        if (this.komDo && teraz > this.komDo) { E.kom.classList.remove('on'); this.komDo = 0; } if (this.splitDo && teraz > this.splitDo) { E.sp.classList.remove('on'); this.splitDo = 0; }
        if ((this.klN = (this.klN || 0) + 1) % 3 === 0) {
            const g = E.mapa; g.clearRect(0, 0, 200, 200); g.drawImage(this.mapaTlo, 0, 0);
            for (const [x, z, k, r] of [...this.duchy.map(d => [d.x, d.z, d.kol, 5]), [a.x, a.z, '#e5322d', 7]]) { if (x === undefined) continue; g.beginPath(); g.arc(...this.mP(x, z), r, 0, 7); g.fillStyle = k; g.fill(); g.lineWidth = 2; g.strokeStyle = '#000'; g.stroke(); }
        }
    }

    petla(teraz) {
        this.raf = requestAnimationFrame(this.petla);
        const dt = Math.min(.25, Math.max(0, (teraz - this.ost) / 1000)); this.ost = teraz; if (document.hidden) return;
        // auto-jakość: za mało klatek = niższa rozdzielczość
        this.fT = (this.fT || 0) + dt; this.fN = (this.fN || 0) + 1;
        if (this.fT > 2) { const f = this.fN / this.fT; if (f < 38 && this.px > .75 && this.ust.jakosc === 'auto' && !this.wymiar) { this.px = Math.max(.75, this.px * .8); this.rozmiar(); if (f < 25 && this.r.shadowMap.enabled) { this.r.shadowMap.enabled = false; this.sw.slonce.castShadow = false; } } this.fT = this.fN = 0; this.fps = f; }
        if (this.pow) { this.pow.klatka(dt); return; }
        const we = this.sterowanie();
        if (this.stan === 'odliczanie') {
            this.odl -= dt; const c = Math.ceil(this.odl);
            if (c < this.ostCyfra && c > 0 && c <= 3) { this.ostCyfra = c; this.pokaz(String(c), '', .7); this.dz.mow([String(c)], true); this.dz.ton(440, .15, 'square', .12); }
            this.auto.gazAkt = we.gaz;
            if (this.odl <= 0) { this.stan = 'jazda'; this.pokaz('START!', '', .8); this.dz.mow(['start'], true); this.dz.ton(880, .4, 'square', .14); this.o.onStart(); }
        } else {
            this.ak += dt; if (this.stan === 'meta') this.metaT += dt;
            const w = this.stan === 'meta' ? { skret: 0, gaz: 0, ham: this.auto.przod > .6 ? 1 : 0, reczny: false } : we;
            while (this.ak >= DT) { this.ak -= DT; this.krok(w); }
        }
        const a = this.auto; let k = this.klatkaAuta();
        if (this.stan === 'cofanie') {
            const f = Math.min(1, this.cof.t / this.cof.ile), K = this.cof.klatki, j = Math.max(0, Math.round((K.length - 1) * (1 - f * f * (3 - 2 * f)))); k = K[j]; this.kamP = null;
        } else if (this.stan !== 'odliczanie') { const f = this.ak / DT, p = this.poprz; k = { x: mix(p.x, k.x, f), y: mix(p.y, k.y, f), z: mix(p.z, k.z, f), th: mix(p.th, k.th, f) }; }
        // zła strona
        if (this.stan === 'jazda' && a.przod > 4 && Math.cos(a.th - a.r.th) < -.4) { this.zlaStrona += dt; if (this.zlaStrona > 1) { this.pokaz('Zawracaj!', 'Jedziesz pod prąd', 1); if (!this.dz.zajety()) this.dz.mow(['zawroc'], true); this.zlaStrona = -2; } } else this.zlaStrona = Math.min(0, this.zlaStrona + dt);
        this.ustawModel(this.a3, k, dt); this.ustawDuchy(); this.efekty(dt); this.cz.krok(dt, this.wys); this.kamera(k, dt); this.fajerwerki(dt, k); this.sw.odswiez(dt, k.x, k.y, k.z, this.kam);
        this.pilot(); this.hud(this.dz.jazda(a)); this.r.render(this.sw.scena, this.kam);
    }

    usun() {
        if (this.pow) this.pow.koniec(true); cancelAnimationFrame(this.raf); for (const [ob, t, f, op] of this.zd) ob.removeEventListener(t, f, op);
        this.dz.gra(false); this.sw.usun(); sprzataj(this.a3); this.r.dispose();
        // nowe płótno na następny przejazd (stary kontekst WebGL zwalniamy od razu - telefony mają ich mało)
        this.r.forceContextLoss(); const c = this.r.domElement, n = c.cloneNode(false); c.replaceWith(n);
    }
}
