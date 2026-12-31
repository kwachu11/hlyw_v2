// Rajder - powtórka z kamerami jak w telewizji i skrót przejazdu zapisywany jako film.
// Nagranie to stan auta 30 razy na sekundę (tylko w pamięci), reżyser dzieli je na ujęcia i wybiera kamery.
import { czas } from './gra.js';

const HZ = 30, mix = (a, b, t) => a + (b - a) * t, katDiff = a => Math.atan2(Math.sin(a), Math.cos(a)), klamra = (v, a, b) => Math.max(a, Math.min(b, v));
const LICZBY = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'przod', 'skret', 'obrot', 'poslizg', 'nachP', 'nachL', 't'], RESZTA = ['naw', 'gazAkt', 'hamAkt', 'wPowietrzu', 'wWodzie', 'ladowanie', 'uderzenie', 'turbo', 'lot'];

export function klatkaFilmu(a, ciecie) {
    const k = { th: a.th, ciecie, s: a.r.s }; for (const p of LICZBY) k[p] = a[p]; for (const p of RESZTA) k[p] = a[p]; return k;
}

// ---------- reżyser ----------
export class Rezyser {
    constructor(klatki, metaT, T, G, P) {
        this.K = klatki; this.T = T; this.G = G; this.P = P.filter(o => !o.typ);
        const n = klatki.length; this.km = klatki.findIndex(k => k.t * 1000 >= metaT); if (this.km < 0) this.km = n - 1;
        // zwolnione tempo: dłuższe skoki i przecięcie mety
        this.tempo = new Float32Array(n).fill(1);
        for (let i = 0; i < n; i++) if (klatki[i].wPowietrzu) { let j = i; while (j < n && klatki[j].wPowietrzu) j++; if (j - i >= 10) this.tempo.fill(.42, Math.max(0, i - 3), Math.min(n, j + 5)); i = j; }
        this.tempo.fill(.35, Math.max(0, this.km - 9), Math.min(n, this.km + 8));
        // odcinki bez cofania - ujęcie nigdy nie przechodzi przez cięcie
        this.odc = []; let p = 0; for (let i = 1; i <= n; i++) if (i === n || klatki[i].ciecie) { if (i - p > 8) this.odc.push([p, i - 1]); p = i; }
    }
    zaslonieta(x, y, z, k) {
        const dx = k.x - x, dz = k.z - z, l2 = dx * dx + dz * dz || 1, ky = k.y + .9;
        for (const o of this.P) { const t = ((o.x - x) * dx + (o.z - z) * dz) / l2; if (t < 0 || t > 1) continue; if (Math.hypot(x + dx * t - o.x, z + dz * t - o.z) < 1.7 * o.sk && y + (ky - y) * t < o.y + 6.5 * o.sk) return true; }
        for (let t = .1; t < .95; t += .1) if (this.G.wys(x + dx * t, z + dz * t) > y + (ky - y) * t) return true;
        return false;
    }
    // najlepsze miejsce na kamerę przy trasie: widać auto przez całe ujęcie; null = nie ma takiego
    przyTrasie(od, doo, nr, gdzie = .55) {
        const K = this.K, c = K[Math.round(mix(od, doo, gdzie))]; let naj = null, ocena = .22;
        for (let i = 0; i < 12; i++) {
            const bok = (i + nr) % 2 ? 1 : -1, lat = bok * (this.T.W[0] / 2 + [2.6, 4.5, 7.5][Math.floor(i / 2) % 3]), h = i < 6 ? 1.5 + (nr % 3) * .8 : 4.6;
            const x = c.x + Math.cos(c.th) * lat, z = c.z - Math.sin(c.th) * lat, tlum = c.s < this.T.startS + 45 || c.s > this.T.meta - 45, y = Math.max(this.G.wys(x, z), c.y - 1) + (tlum ? Math.max(3.4, h) : h);
            if (this.P.some(o => Math.hypot(o.x - x, o.z - z) < 2.6 * o.sk)) continue;
            let zle = 0, ile = 0; for (let f = od; f <= doo; f += 6) { ile++; if (this.zaslonieta(x, y, z, K[f]) || Math.hypot(K[f].x - x, K[f].z - z) < 1.9) zle++; }
            const w = zle / ile + i * .006; if (w < ocena) { ocena = w; naj = { x, y, z }; }
        }
        return naj;
    }
    ujecie(od, doo, nr) {
        const meta = od <= this.km && doo >= this.km, lot = this.tempo.slice(od, doo).some(t => t < .5) && !meta;
        let typ = meta || lot ? 'tor' : od === 0 ? 'start' : ['tor', 'gon', 'tor', 'heli', 'tor', 'kolo', 'heli', 'przod'][nr % 8], poz = null;
        if (typ === 'tor') { poz = this.przyTrasie(od, doo, nr, meta ? klamra((this.km + 12 - od) / (doo - od || 1), .3, .9) : .55); if (!poz) typ = lot ? 'gon' : 'heli'; }
        return { od, doo, typ, poz, bok: nr % 2 ? 1 : -1 };
    }
    // cała powtórka po kolei
    calosc() {
        const w = []; let nr = 0;
        for (const [a, b] of this.odc) {
            let i = a; while (i < b) { let j = Math.min(b, i + Math.round(HZ * (i ? [4.2, 3.4, 4.6, 3.8][nr % 4] : 3))); if (b - j < HZ * 1.6) j = b; if (i < this.km && j > this.km - HZ * 2 && b >= this.km) j = i < this.km - HZ * 2.6 ? this.km - Math.round(HZ * 2.2) : b; w.push(this.ujecie(i, j, nr++)); i = j; }
        }
        return w;
    }
    // skrót: start, najciekawsze momenty (skoki, poślizgi, uderzenia, woda) i meta
    skrot(ile = 6) {
        const K = this.K, n = K.length, dl = Math.round(HZ * 3.4), sr = f => (this.odc.find(([a, b]) => f >= a && f <= b) || [0, n - 1]);
        const zaj = new Uint8Array(n), w = [], wez = (a, b) => { if (b - a > 12) { zaj.fill(1, a, b + 1); w.push([a, b]); } };
        const o0 = this.odc[0] || [0, n - 1], om = sr(this.km); wez(Math.max(om[0], this.km - Math.round(HZ * 2.4)), om[1]);
        if (!zaj[0]) wez(0, Math.min(o0[1], Math.round(HZ * 2.6), zaj.indexOf(1) - 1));
        const pkt = K.map(k => (k.wPowietrzu ? 9 : 0) + Math.min(8, k.poslizg * .8) + k.uderzenie * 9 + (k.wWodzie ? 4 : 0) + k.turbo * .15 + Math.max(0, k.przod) * .06), suma = new Float64Array(n + 1); for (let i = 0; i < n; i++) suma[i + 1] = suma[i] + pkt[i];
        for (let q = 0; q < ile; q++) {
            let naj = -1, m = 0; for (const [a, b] of this.odc) for (let i = a; i + dl <= b; i += 5) { const v = suma[i + dl] - suma[i]; if (v > m && !zaj[i] && !zaj[i + dl] && !zaj[i + (dl >> 1)]) { m = v; naj = i; } }
            if (naj < 0) break; wez(naj, naj + dl);
        }
        return w.sort((a, b) => a[0] - b[0]).map(([a, b], i) => this.ujecie(a, b, i));
    }
}

// ---------- odtwarzanie ----------
export class Powtorka {
    // film: {onPostep(0..1), onKoniec(blob|null, rozszerzenie)} albo null (zwykłe oglądanie)
    constructor(gra, film, onKoniec) {
        const g = this.g = gra; this.onKoniec = onKoniec; this.K = g.film; this.prawdziwe = g.auto; this.stan = g.stan;
        const r = this.rez = new Rezyser(this.K, g.meta.time, g.T, g.G, g.P); this.U = film ? r.skrot() : r.calosc();
        this.dl = this.U.reduce((s, u) => s + u.doo - u.od, 0) || 1; this.u = 0; this.f = this.U[0].od; this.tempo = 1; this.pauza = false; this.salwa = false; this.pamN = {};
        g.auto = { r: { s: 0 }, th: 0 }; g.stan = 'powtorka'; g.kamP = null; g.cz.czysc(); g.faj.czysc(); g.sl.przerwa(); g.dz.cisza(); g.dz.gra(true); g.a3.userData.nad.visible = true; for (const w of g.a3.userData.kola) w.visible = true;
        g.el.classList.add('rj-powt'); this.pokaz = g.el.querySelector('.rj-pow'); this.pokaz.hidden = false; this.suwak = this.pokaz.querySelector('input'); this.opis = this.pokaz.querySelector('.rj-pow-opis'); this.guzik = this.pokaz.querySelector('[data-pow=pauza]'); this.guzik.textContent = '⏸';
        if (film) this.zacznijFilm(film);
    }
    zacznijFilm(film) {
        const g = this.g; this.film = film; const [w, h] = g.jakosc ? [1280, 720] : [854, 480], c = this.plotno = document.createElement('canvas'); c.width = w; c.height = h; this.c = c.getContext('2d');
        g.el.classList.add('rj-nagrywa'); g.wymiar = [w, h]; g.rozmiar();
        const st = c.captureStream(HZ); this.dzw = g.dz.doFilmu(); if (this.dzw) for (const t of this.dzw.stream.getAudioTracks()) st.addTrack(t);
        const typ = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)), cz = [];
        const nag = this.nag = new MediaRecorder(st, { mimeType: typ, videoBitsPerSecond: g.jakosc ? 5000000 : 2500000, audioBitsPerSecond: 128000 });
        nag.ondataavailable = e => { if (e.data.size) cz.push(e.data); };
        nag.onstop = () => { for (const t of st.getTracks()) t.stop(); film.onKoniec(this.porzucony || !cz.length ? null : new Blob(cz, { type: nag.mimeType.split(';')[0] }), /mp4/.test(nag.mimeType) ? 'mp4' : 'webm'); };
        nag.onerror = () => { this.porzucony = true; this.koniec(); };
        nag.start(1000);
    }
    ukryta(tak) { if (this.nag && this.nag.state !== 'inactive') tak ? this.nag.pause() : this.nag.resume(); if (!tak && !this.pauza) this.g.dz.gra(true); }
    przelacz() { if (this.film) return; this.pauza = !this.pauza; this.guzik.textContent = this.pauza ? '▶' : '⏸'; this.g.dz.gra(!this.pauza); }
    postep() { let s = 0; for (let i = 0; i < this.u; i++) s += this.U[i].doo - this.U[i].od; return (s + this.f - this.U[this.u].od) / this.dl; }
    skocz(p) {
        let s = klamra(p, 0, .999) * this.dl, i = 0; while (i < this.U.length - 1 && s >= this.U[i].doo - this.U[i].od) s -= this.U[i].doo - this.U[i++].od;
        this.u = i; this.f = this.U[i].od + s; this.salwa = this.f > this.rez.km; this.ciecie();
    }
    ciecie() { const g = this.g; g.cz.czysc(); g.sl.przerwa(); g.kamP = null; this.gl = null; }

    klatka(dt) {
        const g = this.g, K = this.K; if (this.pauza) dt = 0;
        this.tempo = mix(this.tempo, this.rez.tempo[Math.floor(this.f)], Math.min(1, dt * 9)); const d = dt * this.tempo; this.f += d * HZ;
        if (this.f >= this.U[this.u].doo) {
            if (this.u === this.U.length - 1) {      // ostatni kadr stoi jeszcze chwilę: fajerwerki i plansza
                this.f = this.U[this.u].doo; this.po = (this.po || 0) + dt; if (this.po > 2.6) return this.koniec();
            } else { const c = this.U[this.u + 1].od !== this.U[this.u].doo; this.u++; this.f = this.U[this.u].od; this.gl = null; if (c) this.ciecie(); }
        }
        const i = Math.floor(this.f), p = K[i], q = K[Math.min(i + 1, K.length - 1)], w = q.ciecie ? 0 : this.f - i, a = g.auto;
        for (const x of LICZBY) a[x] = mix(p[x], q[x], w); for (const x of RESZTA) a[x] = p[x]; a.th = p.th + katDiff(q.th - p.th) * w; a.r.s = p.s; if (this.po) a.przod = a.vx = a.vz = 0;
        g.ustawModel(g.a3, a, d); g.ustawDuchy(); if (d) g.efekty(d); g.cz.krok(d, g.wys); this.kamera(a, dt);
        if (this.f >= this.rez.km && !this.salwa) { this.salwa = true; g.faj.salwa(a.x, a.y, a.z, 16, 4); }
        g.fajerwerki(d, a); g.sw.odswiez(d, a.x, a.y, a.z, g.kam); g.dz.jazda(a); g.r.render(g.sw.scena, g.kam);
        const t = Math.min(a.t * 1000, g.meta.time), km = Math.round(Math.hypot(a.vx, a.vz) * 3.6);
        if (this.film) { this.plansza(t, km); const s = Math.min(1, this.postep()); this.opis.textContent = `Nagrywam film… ${Math.round(s * 100)}%`; }
        else { this.opis.textContent = `${czas(t)} · ${km} km/h`; if (document.activeElement !== this.suwak || !this.ciagnie) this.suwak.value = Math.round(this.postep() * 1000); }
    }

    kamera(a, dt) {
        const g = this.g, C = g.kam, u = this.U[this.u], sn = Math.sin(a.th), cs = Math.cos(a.th), nad = (x, z, h) => Math.max(g.G.wys(x, z) + .7, a.y + h), S = this.gl || (this.gl = { x: a.x, y: a.y + .8, z: a.z, th: a.th, fov: null }), m = v => Math.min(1, dt * v);
        S.th += katDiff(a.th - S.th) * m(3); let fov = 55, cel = null; const sk = Math.sin(S.th), ck = Math.cos(S.th), pion = C.aspect < 1;
        if (u.typ === 'tor') {
            C.position.set(u.poz.x, u.poz.y, u.poz.z); const od = Math.hypot(a.x - u.poz.x, a.z - u.poz.z); fov = klamra(2 * Math.atan(5.2 / od) * 57.3, 13, 62);
            // operator nadąża za autem z lekkim opóźnieniem
            S.x = mix(S.x, a.x + a.vx * .05, m(11)); S.y = mix(S.y, a.y + .9 + (this.f > this.rez.km ? 2.2 : 0), m(8)); S.z = mix(S.z, a.z + a.vz * .05, m(11)); cel = [S.x, S.y, S.z];
        } else if (u.typ === 'heli') { const x = a.x - sk * 17 + ck * 9 * u.bok, z = a.z - ck * 17 - sk * 9 * u.bok; C.position.set(x, nad(x, z, 14), z); cel = [a.x + sk * 5, a.y, a.z + ck * 5]; fov = 46;
        } else if (u.typ === 'kolo') { const b = 1.75 * u.bok; C.position.set(a.x - sn * 2.5 + cs * b, a.y + .75 + a.ladowanie * .1, a.z - cs * 2.5 - sn * b); cel = [a.x + sn * 9 + cs * b * .55, a.y + .55 + a.nachP * 9, a.z + cs * 9 - sn * b * .55]; fov = 72;
        } else if (u.typ === 'przod') { const x = a.x + sk * 6.2 + ck * 1.8 * u.bok, z = a.z + ck * 6.2 - sk * 1.8 * u.bok; C.position.set(x, nad(x, z, 1.25), z); cel = [a.x, a.y + .75, a.z]; fov = 58;
        } else if (u.typ === 'start') { const q = a.th + 2.5 - (this.f - u.od) / HZ * .55, x = a.x + Math.sin(q) * 6.5, z = a.z + Math.cos(q) * 6.5; C.position.set(x, nad(x, z, 1.5), z); cel = [a.x, a.y + .8, a.z]; fov = 58;
        } else { const x = a.x - sk * 6.4 + ck * .8 * u.bok, z = a.z - ck * 6.4 - sk * .8 * u.bok; C.position.set(x, nad(x, z, 1.35), z); cel = [a.x + sk * 5, a.y + .95, a.z + ck * 5]; fov = 68; }
        if (pion) fov = Math.min(95, fov * 1.35);
        S.fov = S.fov === null ? fov : mix(S.fov, fov, m(6)); C.fov = S.fov; C.updateProjectionMatrix(); C.lookAt(...cel);
    }

    // kadr filmu: obraz z gry, pasy kinowe, podpis i plansza na końcu
    plansza(t, km) {
        const c = this.c, W = this.plotno.width, H = this.plotno.height, e = H / 720, g = this.g, pas = 62 * e, tyt = (r, f = 'Pricedown') => `${r * e}px ${f}, Barlow, Arial`;
        c.drawImage(g.r.domElement, 0, 0, W, H); c.fillStyle = '#000'; c.fillRect(0, 0, W, pas); c.fillRect(0, H - pas, W, pas); c.textBaseline = 'middle';
        c.textAlign = 'left'; c.fillStyle = '#ffcc00'; c.font = tyt(38); c.fillText('Rajder', 30 * e, pas / 2 + 2 * e); c.textAlign = 'right'; c.fillStyle = '#fff'; c.font = '700 ' + tyt(24, 'Barlow'); c.fillText('hlyw.pl', W - 30 * e, pas / 2 + 1 * e);
        c.fillText(`${czas(t)}   ${String(km).padStart(3, ' ')} km/h`, W - 30 * e, H - pas / 2); c.textAlign = 'left'; c.fillText([g.o.gracz, g.o.nazwa].filter(Boolean).join('  ·  '), 30 * e, H - pas / 2, W * .6);
        if (this.po) {
            const q = Math.min(1, this.po * 2.5); c.globalAlpha = q; c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, pas, W, H - 2 * pas); c.textAlign = 'center'; c.fillStyle = '#ffcc00'; c.font = tyt(150); c.fillText('Rajder', W / 2, H * .37); c.fillStyle = '#fff'; c.font = '700 ' + tyt(74, 'Barlow'); c.fillText(czas(g.meta.time), W / 2, H * .57); c.font = '700 ' + tyt(32, 'Barlow'); c.fillText('Pobijesz? hlyw.pl', W / 2, H * .7); c.globalAlpha = 1;
        }
    }

    koniec(cicho = false) {
        const g = this.g; if (g.pow !== this) return; g.pow = null; if (cicho) this.porzucony = true;
        g.auto = this.prawdziwe; g.stan = this.stan; g.faj.czysc(); g.cz.czysc(); g.dz.gra(false); g.kamP = null; g.wymiar = null; g.el.classList.remove('rj-powt', 'rj-nagrywa'); this.pokaz.hidden = true; g.rozmiar();
        if (this.nag && this.nag.state !== 'inactive') this.nag.stop(); if (this.dzw) g.dz.koniecFilmu(this.dzw);
        if (!cicho) this.onKoniec();
    }
}
export const mozeNagrac = () => !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream && ['video/mp4', 'video/webm'].some(t => MediaRecorder.isTypeSupported(t)));
