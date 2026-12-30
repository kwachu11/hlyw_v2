// Rajd - edytor tras: klocki + rysowanie linii palcem / myszką. Widok z góry na zwykłym canvasie.
import { zbuduj, przejdz, dlugosc, kolizje, zLinii, notatki, punkt, NAWIERZCHNIE } from './trasa.js';

const $ = (s, o = document) => o.querySelector(s);
const KOL = { a: '#7d828c', g: '#b08a5b', n: '#dbe8f4' };
const FUNKCJE = { '': 'Zwykła', jump: 'Hopa', boost: 'Przyspieszacz', water: 'Woda' };
export const NOWA = () => ({ v: 1, env: 'las', time: 'dzien', seed: 1 + Math.floor(Math.random() * 99999), pieces: [{ k: 's', l: 80, m: 'g' }] });

export class Edytor {
    // o: {el, onZmiana(dane)}
    constructor(o) {
        this.o = o; this.el = o.el; this.cv = $('canvas', this.el); this.g = this.cv.getContext('2d'); this.tryb = 'klocki'; this.pal = new Map();
        this.wid = { x: 0, z: 0, sk: 1 }; this.hist = []; this.przod = [];
        this.cv.addEventListener('pointerdown', e => this.dol(e)); this.cv.addEventListener('pointermove', e => this.ruch(e));
        for (const t of ['pointerup', 'pointercancel']) this.cv.addEventListener(t, e => this.gora(e));
        this.cv.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.offsetX, e.offsetY); }, { passive: false });
        new ResizeObserver(() => this.rozmiar()).observe(this.cv.parentElement);
        this.el.addEventListener('click', e => { const b = e.target.closest('[data-ed]'); if (b) this.akcja(b.dataset.ed, b.dataset.v, b); });
        window.addEventListener('keydown', e => {
            if (!this.el.offsetParent || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || document.body.classList.contains('rj-gra-on')) return;
            const k = e.key; if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); this.akcja(e.shiftKey ? 'ponow' : 'cofnij'); } else if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'y') { e.preventDefault(); this.akcja('ponow'); } else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); this.akcja('usun'); }
        });
    }
    wczytaj(dane) { this.d = JSON.parse(JSON.stringify(dane)); this.wyb = this.d.pieces.length - 1; this.hist = []; this.przod = []; this.obr = 0; this.przelicz(false); this.dopasuj(); }
    zapamietaj() { this.hist.push(JSON.stringify(this.d)); if (this.hist.length > 100) this.hist.shift(); this.przod = []; }
    przelicz(zmiana = true) {
        this.T = zbuduj(this.d); this.zle = kolizje(this.T); this.wyb = Math.max(0, Math.min(this.wyb, this.d.pieces.length - 1)); this.panel(); this.rysuj(); if (zmiana) this.o.onZmiana(this.d);
    }

    akcja(co, v) {
        const P = this.d.pieces, w = P[this.wyb];
        if (co === 'tryb') { this.tryb = v; for (const b of this.el.querySelectorAll('[data-ed=tryb]')) b.classList.toggle('active', b.dataset.v === v); this.el.classList.toggle('rj-rysuje', v === 'rysuj'); this.rysuj(); return; }
        if (co === 'zoom') return this.zoom(+v, this.cv.clientWidth / 2, this.cv.clientHeight / 2);
        if (co === 'dopasuj') return this.dopasuj();
        if (co === 'cofnij' || co === 'ponow') { const [z, na] = co === 'cofnij' ? [this.hist, this.przod] : [this.przod, this.hist]; if (z.length) { na.push(JSON.stringify(this.d)); this.d = JSON.parse(z.pop()); this.przelicz(); } return; }
        if (co === 'wybierz') { this.wyb = Math.max(0, Math.min(P.length - 1, this.wyb + +v)); this.panel(); this.rysuj(); return; }
        this.zapamietaj();
        if (co === 'dodaj') {
            const n = JSON.parse(v); n.m = n.m || w.m || 'g'; if (w.w) n.w = 1;
            P.splice(this.wyb + 1, 0, n); this.wyb++;
        } else if (co === 'usun') { if (P.length > 1) { P.splice(this.wyb, 1); this.wyb = Math.max(0, this.wyb - 1); } }
        else if (co === 'kopiuj') { P.splice(this.wyb + 1, 0, { ...w, c: 0 }); this.wyb++; }
        else if (co === 'wyczysc') { this.d.pieces = [{ k: 's', l: 80, m: w.m || 'g' }]; this.wyb = 0; }
        else if (co === 'odbij') { for (const p of P) if (p.k === 't') p.d *= -1; }
        else if (co === 'pole') this.pole(w, v);
        this.przelicz(); if (co === 'dodaj' || co === 'wyczysc') this.pokazWyb();
    }
    pole(w, v) {
        const [k, x] = v.split(':'), n = +x, przedzial = (a, lo, hi) => Math.max(lo, Math.min(hi, a));
        if (k === 'l') w.l = przedzial(w.l + n, w.f ? 40 : 10, 300); else if (k === 'a') w.a = przedzial(w.a + n, 15, 180); else if (k === 'g') w.g = przedzial(w.g + n, 1, 6);
        else if (k === 'd') w.d = n; else if (k === 'm') w.m = x; else if (k === 'y') { const mx = Math.min(40, Math.floor(dlugosc(w) * .3)); w.y = przedzial((w.y || 0) + n, -mx, mx); }
        else if (k === 'f') { if (x) { w.f = x; w.l = Math.max(w.l, x === 'jump' ? 80 : 40); } else delete w.f; }
        else if (k === 'mw') { for (let i = this.wyb; i < this.d.pieces.length; i++) this.d.pieces[i].m = w.m; }
        else if (w[k]) delete w[k]; else w[k] = 1;
        const mx = Math.min(40, Math.floor(dlugosc(w) * .3)); if (w.y) w.y = przedzial(w.y, -mx, mx);
    }

    panel() {
        const w = this.d.pieces[this.wyb], T = this.T, wl = (x, on, t) => `<button type="button" data-ed="pole" data-v="${x}" class="${on ? 'active' : ''}">${t}</button>`;
        const pm = (k, n, t, wart) => `<div class="rj-pm"><span>${t}</span><button type="button" data-ed="pole" data-v="${k}:${-n}" aria-label="${t}: mniej">−</button><b>${wart}</b><button type="button" data-ed="pole" data-v="${k}:${n}" aria-label="${t}: więcej">+</button></div>`;
        let h = `<div class="rj-ed-ktory"><button type="button" data-ed="wybierz" data-v="-1" aria-label="Poprzedni klocek">◀</button><b>Klocek ${this.wyb + 1} z ${this.d.pieces.length}</b><button type="button" data-ed="wybierz" data-v="1" aria-label="Następny klocek">▶</button></div>`;
        if (w.k === 't') h += `<div class="rj-grupa">${wl('d:1', w.d > 0, '↰ Lewy')}${wl('d:-1', w.d < 0, 'Prawy ↱')}</div>` + pm('g', 1, 'Zakręt (1 ciasny, 6 szybki)', w.g) + pm('a', 15, 'Kąt', w.a + '°');
        else h += `<div class="rj-grupa">${Object.entries(FUNKCJE).map(([k, t]) => wl('f:' + k, (w.f || '') === k, t)).join('')}</div>` + pm('l', 10, 'Długość', w.l + ' m');
        h += pm('y', 1, 'Wysokość', (w.y > 0 ? '+' : '') + (w.y || 0) + ' m') + `<div class="rj-grupa">${Object.entries(NAWIERZCHNIE).filter(([k]) => k !== 't').map(([k, n]) => wl('m:' + k, (w.m || 'g') === k, n.nazwa)).join('')}</div>`;
        h += `<div class="rj-grupa">${this.wyb ? wl('c', w.c, '⚑ Checkpoint') : ''}${wl('w', w.w, 'Wąsko')}${w.k === 't' ? wl('b', w.b, 'Pochylony') : ''}</div><div class="rj-grupa"><button type="button" data-ed="pole" data-v="mw:1">Ta nawierzchnia do końca trasy</button></div>`;
        $('.rj-ed-panel', this.el).innerHTML = h;
        const dl = Math.round(T.dlugosc), info = $('.rj-ed-info', this.el);
        info.textContent = `${dl} m · checkpointy: ${T.bramki.length} · zakręty: ${notatki(T).filter(n => n.g !== null).length}` + (dl < 250 ? ' · trasa musi mieć co najmniej 250 m' : '');
        $('.rj-ed-uwaga', this.el).textContent = this.zle.size ? 'Droga przecina się na zbyt podobnej wysokości (czerwone miejsce). Zrób most: podnieś jeden odcinek o co najmniej 5 m albo wyrównaj oba do tej samej wysokości.'
            : T.bramki.length === 0 && dl > 400 ? 'Dodaj checkpointy - bez nich po wypadnięciu wraca się na sam start.' : '';
        this.profil();
    }
    profil() {
        const c = $('.rj-ed-profil', this.el), g = c.getContext('2d'), T = this.T, W = c.width = c.clientWidth || 300, H = c.height = 46; let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < T.n; i++) { lo = Math.min(lo, T.Y[i]); hi = Math.max(hi, T.Y[i]); } const z = Math.max(6, hi - lo), py = y => H - 5 - (y - lo) / z * (H - 14);
        g.beginPath(); g.moveTo(0, H); for (let i = 0; i < T.n; i += 2) g.lineTo(T.S[i] / T.dlugosc * W, py(T.Y[i])); g.lineTo(W, H); g.fillStyle = 'rgba(90,176,242,.35)'; g.fill(); g.strokeStyle = '#5ab0f2'; g.stroke();
        const s = T.start[this.wyb].s; g.fillStyle = 'rgba(255,204,0,.35)'; g.fillRect(s / T.dlugosc * W, 0, Math.max(2, T.dl[this.wyb] / T.dlugosc * W), H);
        g.fillStyle = '#9c9ca6'; g.font = '11px Barlow, Arial'; g.fillText(`profil wysokości: ${Math.round(lo)} do ${Math.round(hi)} m`, 4, 11);
    }

    // ---------- widok ----------
    rozmiar() { const p = Math.min(2, devicePixelRatio || 1), r = this.cv.parentElement.getBoundingClientRect(); if (!r.width) return; const pierwszy = !this.cv.width || this.cv.width < 10 || !this.byl; this.cv.width = r.width * p; this.cv.height = r.height * p; this.p = p; if (this.d) { if (pierwszy) { this.byl = true; this.dopasuj(); } else this.rysuj(); this.profil(); } }
    // trasa zawsze startuje „do góry”; po narysowaniu od zera mapa jest obrócona (obr), żeby droga leżała tam, gdzie linia
    naMape(x, z) { const c = Math.cos(this.obr), s = Math.sin(this.obr); return [x * c + z * s, z * c - x * s]; }
    zMapy(x, z) { const c = Math.cos(this.obr), s = Math.sin(this.obr); return { x: x * c - z * s, z: x * s + z * c }; }
    dopasuj() { if (!this.T) return; const z = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 }; for (let i = 0; i < this.T.n; i += 3) { const [a, b] = this.naMape(this.T.X[i], this.T.Z[i]); z.x0 = Math.min(z.x0, a); z.x1 = Math.max(z.x1, a); z.z0 = Math.min(z.z0, b); z.z1 = Math.max(z.z1, b); } const w = this.cv.clientWidth || 600, h = this.cv.clientHeight || 400; this.wid.x = (z.x0 + z.x1) / 2; this.wid.z = (z.z0 + z.z1) / 2; this.wid.sk = Math.min(this.d.pieces.length === 1 ? .7 : 1.6, (w - 80) / (z.x1 - z.x0 + 60), (h - 80) / (z.z1 - z.z0 + 60)); this.rysuj(); }
    ekran(x, z) { [x, z] = this.naMape(x, z); return [this.cv.clientWidth / 2 + (this.wid.x - x) * this.wid.sk, this.cv.clientHeight / 2 + (this.wid.z - z) * this.wid.sk]; }
    poMapie(px, py) { return { x: this.wid.x - (px - this.cv.clientWidth / 2) / this.wid.sk, z: this.wid.z - (py - this.cv.clientHeight / 2) / this.wid.sk }; }
    swiat(px, py) { const m = this.poMapie(px, py); return this.zMapy(m.x, m.z); }
    zoom(k, px, py) { const a = this.poMapie(px, py); this.wid.sk = Math.max(.08, Math.min(8, this.wid.sk * k)); const b = this.poMapie(px, py); this.wid.x += a.x - b.x; this.wid.z += a.z - b.z; this.rysuj(); }
    pokazWyb() { const T = this.T, p = punkt(T, T.start[this.wyb].s + T.dl[this.wyb]), [x, y] = this.ekran(p.x, p.z), w = this.cv.clientWidth, h = this.cv.clientHeight; if (x < 40 || y < 40 || x > w - 40 || y > h - 40) { [this.wid.x, this.wid.z] = this.naMape(p.x, p.z); this.rysuj(); } }
    koniec() { let q = { x: 0, z: 0, th: 0 }; for (const p of this.d.pieces) q = przejdz(q, p); return q; }

    rysuj() {
        const { g, T, wid } = this, w = this.cv.clientWidth, h = this.cv.clientHeight; if (!T || !w) return;
        g.setTransform(this.p || 1, 0, 0, this.p || 1, 0, 0); g.fillStyle = { las: '#22331d', jesien: '#33301a', zima: '#33404c', pustynia: '#453420' }[this.d.env] || '#222'; g.fillRect(0, 0, w, h);
        const krok = wid.sk > 1.2 ? 20 : wid.sk > .35 ? 50 : 200, a = this.poMapie(w, h), b = this.poMapie(0, 0), siatka = (x, z) => [w / 2 + (wid.x - x) * wid.sk, h / 2 + (wid.z - z) * wid.sk]; g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1; g.beginPath();
        for (let x = Math.ceil(a.x / krok) * krok; x < b.x; x += krok) { const [p] = siatka(x, 0); g.moveTo(p, 0); g.lineTo(p, h); } for (let z = Math.ceil(a.z / krok) * krok; z < b.z; z += krok) { const [, p] = siatka(0, z); g.moveTo(0, p); g.lineTo(w, p); } g.stroke();
        g.lineCap = 'butt'; g.lineJoin = 'round';
        const linia = (n, szer, kol) => { g.lineWidth = Math.max(2, szer * wid.sk); g.strokeStyle = kol; g.beginPath(); let i = this.pierw[n]; for (const kon = this.pierw[n + 1] ?? T.n - 1; i <= Math.min(kon, T.n - 1); i++) g.lineTo(...this.ekran(T.X[i], T.Z[i])); g.stroke(); };
        this.pierw = []; for (let i = 0; i < T.n; i++) if (this.pierw[T.P[i]] === undefined) this.pierw[T.P[i]] = Math.max(0, i - 1);
        // kolejność według wysokości: mosty na wierzchu
        const kol = this.d.pieces.map((_, i) => i).sort((x, y) => T.Y[this.pierw[x]] - T.Y[this.pierw[y]]);
        for (const n of kol) { const p = this.d.pieces[n]; linia(n, (p.w ? 6 : 9) + 3, n === this.wyb ? '#ffcc00' : this.zle.has(n) ? '#ff3b30' : '#0c0c0e'); linia(n, p.w ? 6 : 9, KOL[p.m || 'g']); if (p.f) linia(n, 3, { jump: '#ff7a1f', boost: '#ffcc00', water: '#3aa0e0' }[p.f]); }
        g.textAlign = 'center'; g.font = '700 13px Barlow, Arial';
        this.d.pieces.forEach((p, n) => {
            const s = T.start[n], m = punkt(T, s.s + T.dl[n] / 2), [x, y] = this.ekran(m.x, m.z), znak = p.k === 't' ? (p.d > 0 ? 'L' : 'P') + p.g : { jump: 'HOPA', boost: '>>', water: 'WODA' }[p.f] || '';
            if (wid.sk > .45 && znak) { g.lineWidth = 3; g.strokeStyle = '#000'; g.strokeText(znak, x, y + 4); g.fillStyle = '#fff'; g.fillText(znak, x, y + 4); }
            if (p.c && n) { const q = punkt(T, s.s), c = Math.cos(q.th) * 7, z = Math.sin(q.th) * 7; g.lineWidth = 4; g.strokeStyle = '#ffcc00'; g.beginPath(); g.moveTo(...this.ekran(q.x + c, q.z - z)); g.lineTo(...this.ekran(q.x - c, q.z + z)); g.stroke(); }
        });
        const pkt = (s, k, t) => { const p = punkt(T, s), [x, y] = this.ekran(p.x, p.z); g.fillStyle = k; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.fillStyle = '#000'; g.fillText(t, x, y + 4.5); }; pkt(T.startS, '#6fd26f', 'S'); pkt(T.meta, '#ff5a4f', 'M');
        if (this.lin && this.lin.length > 1) { g.lineWidth = 4; g.strokeStyle = '#ffcc00'; g.setLineDash([8, 6]); g.beginPath(); for (const p of this.lin) g.lineTo(...this.ekran(p.x, p.z)); g.stroke(); g.setLineDash([]); }
    }

    // ---------- palce i mysz ----------
    miejsce(e) { const r = this.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    dol(e) {
        e.preventDefault(); const p = this.miejsce(e); this.pal.set(e.pointerId, p); try { this.cv.setPointerCapture(e.pointerId); } catch (x) { /* nieistotne */ } this.przes = 0;
        if (this.pal.size === 2) { this.lin = null; return; }
        if (this.tryb === 'rysuj' && e.button === 0) { const k = this.koniec(), s = this.swiat(...p); this.lin = this.d.pieces.length === 1 ? [s, s] : [{ x: k.x, z: k.z }, s]; this.rysuj(); }
    }
    ruch(e) {
        const o = this.pal.get(e.pointerId); if (!o) return; const p = this.miejsce(e);
        if (this.pal.size === 2) { const [, q] = [...this.pal].find(([id]) => id !== e.pointerId), d0 = Math.hypot(o[0] - q[0], o[1] - q[1]), d1 = Math.hypot(p[0] - q[0], p[1] - q[1]); this.wid.x += (p[0] - o[0]) / 2 / this.wid.sk; this.wid.z += (p[1] - o[1]) / 2 / this.wid.sk; if (d0 > 10) this.zoom(d1 / d0, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); this.przes = 99; }
        else if (this.lin) { this.lin.push(this.swiat(...p)); this.rysuj(); }
        else { this.przes += Math.hypot(p[0] - o[0], p[1] - o[1]); if (this.przes > 5) { this.wid.x += (p[0] - o[0]) / this.wid.sk; this.wid.z += (p[1] - o[1]) / this.wid.sk; this.rysuj(); } }
        this.pal.set(e.pointerId, p);
    }
    gora(e) {
        const p = this.pal.get(e.pointerId); if (!p) return; this.pal.delete(e.pointerId);
        if (this.lin) { const l = this.lin; this.lin = null; if (e.type === 'pointerup') this.zRysunku(l); this.rysuj(); return; }
        if (this.przes < 6 && e.type === 'pointerup') {      // stuknięcie = wybór najbliższego klocka
            const s = this.swiat(...p), T = this.T; let naj = (22 / this.wid.sk) ** 2, n = -1; for (let i = 0; i < T.n; i++) { const d = (T.X[i] - s.x) ** 2 + (T.Z[i] - s.z) ** 2; if (d < Math.max(naj, 0)) { naj = d; n = T.P[i]; } } if (n >= 0) { this.wyb = n; this.panel(); this.rysuj(); }
        }
    }
    zRysunku(l) {
        let dl = 0; for (let i = 1; i < l.length; i++) dl += Math.hypot(l[i].x - l[i - 1].x, l[i].z - l[i - 1].z); if (dl < 40) return;
        const pusta = this.d.pieces.length === 1; let k = this.koniec();
        // pusta trasa: całość rysujemy od nowa, więc startowa prosta patrzy tam, gdzie linia; mapa jest obracana do kierunku startu
        if (pusta) {
            const q = l.find(p => Math.hypot(p.x - l[1].x, p.z - l[1].z) > 25) || l[l.length - 1], th = Math.atan2(q.x - l[1].x, q.z - l[1].z), c = Math.cos(th), s = Math.sin(th), o = l[1];
            l = l.slice(1).map(p => ({ x: (p.x - o.x) * c - (p.z - o.z) * s, z: (p.x - o.x) * s + (p.z - o.z) * c })); k = { x: 0, z: 0, th: 0 };
            this.obrN = this.obr + th;
        }
        const w = this.d.pieces[this.d.pieces.length - 1], m = w.m || 'g', n = zLinii(l, k, { m }); if (!n.length) { this.o.onBlad('Nie udało się zrobić drogi z tej linii - narysuj ją dłuższą i bez bardzo ostrych załamań.'); return; }
        if (this.d.pieces.length + n.length > 300) { this.o.onBlad('Za długa trasa - może mieć najwyżej 300 klocków.'); return; }
        this.zapamietaj(); if (pusta) { if (n[0].k !== 's') n.unshift({ k: 's', l: 40, m }); this.d.pieces = n; this.obr = this.obrN; } else this.d.pieces.push(...n);
        this.wyb = this.d.pieces.length - 1; this.przelicz(); if (pusta) this.dopasuj(); else this.pokazWyb();
    }
}
