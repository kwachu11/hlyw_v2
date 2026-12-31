// Hlyw City - symulacja miasta: auta, ruch uliczny, piesi, policja, gracz. Bez DOM i three.js, stały krok 1/60 s.
// Kierunek th: przód = (sin th, cos th), lewo = (cos th, -sin th).
import { mapa, styk, grunt, wRzece, widac, klamra, kat, losowe } from './mapa.js';
import { Misje } from './misje.js';

export const DT = 1 / 60, NOC = 600;         // jedna noc = 10 minut gry
export const AUTA = {
    maluch: { nazwa: 'Maluszek', dl: 3.2, sz: 1.45, moc: 9, vmax: 29, grip: 11, zwrot: 1.25, masa: .7, hp: 70, ile: 3 },
    polonik: { nazwa: 'Polonik', dl: 4.3, sz: 1.7, moc: 10, vmax: 34, grip: 11, zwrot: 1, masa: 1, hp: 100, ile: 4 },
    pasek: { nazwa: 'Pasek B5', dl: 4.7, sz: 1.8, moc: 13, vmax: 43, grip: 13, zwrot: 1, masa: 1.15, hp: 110, ile: 4 },
    suv: { nazwa: 'Iks Pięć', dl: 4.8, sz: 1.95, moc: 14, vmax: 42, grip: 12.5, zwrot: .95, masa: 1.6, hp: 150, ile: 2 },
    sport: { nazwa: 'Hlywrrari', dl: 4.4, sz: 1.9, moc: 21, vmax: 58, grip: 17, zwrot: 1.15, masa: 1, hp: 90, ile: 1 },
    blaszak: { nazwa: 'Blaszak', dl: 5.6, sz: 2, moc: 8.5, vmax: 30, grip: 10, zwrot: .8, masa: 2.1, hp: 170, ile: 2 },
    taxi: { nazwa: 'Taryfa', dl: 4.7, sz: 1.8, moc: 12, vmax: 39, grip: 12.5, zwrot: 1.05, masa: 1.1, hp: 110, ile: 2 },
    policja: { nazwa: 'Radiowóz', dl: 4.7, sz: 1.8, moc: 17, vmax: 46, grip: 15, zwrot: 1.1, masa: 1.3, hp: 140, ile: 0 },
};
export const LAKIERY = ['#c92a2a', '#1f4fd8', '#f2f2f2', '#1b1c20', '#8d949c', '#2f7d4a', '#caa21a', '#6a3d9a', '#d9722b', '#5b8fb0', '#7a5a3f', '#ff4fa3'];
const PROGI = [0, 1, 3, 6.5, 12, 20];          // ile przewinień na kolejne gwiazdki
const sin = Math.sin, cos = Math.cos, hyp = Math.hypot;

export class Auto {
    constructor(typ, x, z, th, kolor) { Object.assign(this, { typ, d: AUTA[typ], x, z, y: 0, th, vx: 0, vz: 0, vy: 0, obrot: 0, skret: 0, przod: 0, poslizg: 0, kolor, hp: AUTA[typ].hp, lot: 0, nach: 0, prze: 0, kola: 0, ai: null, spi: true, we: { gaz: 0, ham: 0, skret: 0, reczny: false }, ogien: 0, wrak: false, hamAkt: 0, gazAkt: 0, id: ++Auto.nr }); }
    v() { return hyp(this.vx, this.vz); }
}
Auto.nr = 0;

export class Sim {
    constructor(opcje = {}) {
        this.M = mapa(); this.r = opcje.ziarno ? losowe(opcje.ziarno) : Math.random; this.ruchIle = opcje.ruch ?? 20; this.pieszychIle = opcje.pieszych ?? 30; this.swobodna = !!opcje.swobodna;
        this.t = 0; this.kasa = 0; this.auta = []; this.piesi = []; this.petardy = []; this.zd = []; this.zebrane = new Set(); this.zlamane = new Set(); this.koniec = null; this.stat = { misje: 0, auta: 0, skoki: 0, puszki: 0, gwiazdki: 0 };
        this.wina = 0; this.gwiazdki = 0; this.szukaT = 0; this.widzi = false; this.areszt = 0; this.heli = null; this.polT = 0;
        const [x, zz] = this.M.przy(110, -20, 'chodnik'), th = this.M.przy(110, -20).th; this.g = { x, z: zz, y: 0, vy: 0, th, v: 0, hp: 100, auto: null, faza: 0, cios: 0, blok: 0, lezy: 0, petardy: 5, skok: false }; this.zajete = new Map();
        this.auta.push(Object.assign(new Auto('pasek', x + sin(th) * 7, zz + cos(th) * 7, th, '#1b1c20'), { zaparkowane: true })); this.parkuj(true);      // pierwsze auto stoi tuż obok
        for (let i = 0; i < this.ruchIle; i++) this.nowyRuch(true); for (let i = 0; i < this.pieszychIle; i++) this.nowyPieszy(true);
        this.misje = new Misje(this);
    }
    zrobAuto(typ, x, z, th, kolor) { this.auta = this.auta.filter(a => a === this.g.auto || Math.hypot(a.x - x, a.z - z) > 6); const a = new Auto(typ, x, z, th, kolor); a.zaparkowane = true; this.auta.push(a); return a; }
    // auta na prawdziwych parkingach pojawiają się w pobliżu gracza i znikają daleko za nim
    parkuj(start) {
        const c = this.poz(), M = this.M.miejsca; for (const [i, a] of this.zajete) if (!this.auta.includes(a)) this.zajete.delete(i); let n = 0; for (const a of this.auta) if (a.miejsce !== undefined) n++;
        for (let q = 0; q < (start ? M.length : 60) && n < 36; q++) { const i = start ? q : Math.floor(this.r() * M.length), [x, z, th] = M[i], d = hyp(x - c.x, z - c.z); if (d > 170 || !start && d < 75 || this.zajete.has(i) || this.r() < .3 || this.auta.some(o => hyp(o.x - x, o.z - z) < 2.9)) continue; const a = new Auto(this.losTyp(), x, z, th + (this.r() < .5 ? Math.PI : 0), this.los(LAKIERY)); a.zaparkowane = true; a.miejsce = i; if (a.typ === 'taxi') a.kolor = '#f2f2f2'; this.zajete.set(i, a); this.auta.push(a); n++; }
    }
    los(t) { return t[Math.floor(this.r() * t.length)]; }
    losTyp() { const w = []; for (const k in AUTA) for (let i = 0; i < AUTA[k].ile; i++) w.push(k); return this.los(w); }
    zdarz(typ, dane = {}) { this.zd.push({ typ, ...dane }); }
    poz() { return this.g.auto || this.g; }
    zarob(ile, za) { this.kasa = Math.max(0, this.kasa + ile); this.zdarz('kasa', { ile, za }); }
    godzina() { return (19 + this.t / NOC * 11) % 24; }

    // ---------- fizyka auta ----------
    jedz(a) {
        const d = a.d, we = a.we, sn = sin(a.th), cs = cos(a.th); let vp = a.vx * sn + a.vz * cs, vl = a.vx * cs - a.vz * sn; const v = hyp(vp, vl);
        const temp = DT * (we.skret * a.skret < 0 || !we.skret ? 12 : 8); a.skret += klamra(we.skret - a.skret, -temp, temp); a.gazAkt = we.gaz; a.hamAkt = we.ham;
        if (!a.lot) {
            let p = 0; const zdr = a.hp < d.hp * .3 ? .7 : 1;
            if (we.gaz) p += vp < -.5 ? 16 * we.gaz : we.gaz * d.moc * zdr * Math.max(0, 1 - (vp / d.vmax) ** 2);
            if (we.ham) p -= vp > .5 ? we.ham * 17 : we.ham * (vp > -11 ? 8 : 0);
            p -= Math.sign(vp) * Math.min(Math.abs(vp) / DT, (we.gaz ? 0 : 1.6) + (we.reczny ? 7 : 0)); p -= a.nach * 14; vp += p * DT;
            const vs = Math.abs(vp), grip = d.grip, luz = we.reczny ? 2 : 1.35;
            let cel = a.skret * Math.min(vs / (5.2 / d.zwrot), grip / Math.max(vs, 5) * luz) * (vp < -.5 ? -1 : 1); const k = vp > 3 ? Math.atan2(vl, vs) : 0;
            if (Math.abs(k) > .14) cel += (k - Math.sign(k) * .14) * (we.reczny ? 1 : 2.6);
            a.obrot += (cel - a.obrot) * Math.min(1, DT * 9); const t = grip * (we.reczny ? .5 : 1) * DT; vl -= klamra(vl, -t, t);
        } else a.obrot *= 1 - DT * .5;
        a.przod = vp; a.poslizg = a.lot ? 0 : Math.abs(vl); a.th = kat(a.th + a.obrot * DT); a.vx = vp * sn + vl * cs; a.vz = vp * cs - vl * sn;
        if (!a.lot && !we.gaz && !we.ham && hyp(a.vx, a.vz) < .12) a.vx = a.vz = a.obrot = 0;
        a.x += a.vx * DT; a.z += a.vz * DT; this.sciany(a);
        const h = grunt(this.M, a.x, a.z), yl = a.y + a.vy * DT - 11 * DT * DT;
        if (h - a.y > .9) { a.x -= a.vx * DT * 2; a.z -= a.vz * DT * 2; const u = a.v(); a.vx *= -.3; a.vz *= -.3; this.uszkodz(a, u); }
        else if (yl > h + .02) { a.y = yl; a.vy -= 22 * DT; if (!a.lot) a.start = { x: a.x, z: a.z, th: a.th }; a.lot += DT; if (a.y < -4) this.utopione(a); }
        else {
            if (a.lot > .3) { this.zdarz('ladowanie', { a, sila: Math.min(1, -a.vy / 16) }); if (a.lot > .3 && a === this.g.auto && a.start) { const m = Math.round(hyp(a.x - a.start.x, a.z - a.start.z)); let rz = false; for (let k = .1; k < 1; k += .1) rz = rz || wRzece(a.start.x + (a.x - a.start.x) * k, a.start.z + (a.z - a.start.z) * k); if (rz && m > 9 || a.lot > .75 && m > 13) { this.stat.skoki++; if (rz) this.stat.rzeka = (this.stat.rzeka || 0) + 1; this.zarob(rz ? 400 : 30 + m * 3, rz ? `Skok przez Nacynę! ${m} m` : `Skok kaskaderski ${m} m`); } } }
            const vy = klamra((h - a.y) / DT, -30, 16); a.vy = a.lot ? 0 : vy < a.vy ? vy : a.vy + (vy - a.vy) * .3; a.y = h; a.lot = 0;
        }
        const e = 1.4; a.nach = a.lot ? a.nach * .98 : klamra((Math.max(-1, grunt(this.M, a.x + sn * e, a.z + cs * e)) - Math.max(-1, grunt(this.M, a.x - sn * e, a.z - cs * e))) / (2 * e), -.5, .5);
        a.kola += vp * DT;
    }
    // trzy koła wzdłuż auta kontra ściany, słupki i granica mapy
    sciany(a) {
        const d = a.d, r = d.sz / 2 + .05, o = d.dl / 2 - r, sn = sin(a.th), cs = cos(a.th), blisko = this.M.obok(a.x, a.z), masa = d.masa, I = masa * d.dl * d.dl / 9;
        const odbij = (px, pz, nx, nz, pen, odbicie) => {
            a.x += nx * pen; a.z += nz * pen; const rx = px - a.x, rz = pz - a.z, vx = a.vx + a.obrot * rz, vz = a.vz - a.obrot * rx, vn = vx * nx + vz * nz; if (vn >= 0) return 0;
            const l = rz * nx - rx * nz, j = -(1 + odbicie) * vn / (1 / masa + l * l / I); a.vx += nx * j / masa; a.vz += nz * j / masa; a.obrot = klamra(a.obrot + l * j / I, -4, 4); a.vx *= .985; a.vz *= .985; return -vn;
        };
        let u = 0;
        for (const q of [-o, 0, o]) {
            const px = a.x + sn * q, pz = a.z + cs * q;
            for (const p of blisko.p) { if (a.y > p.h) continue; const t = styk(p, px, pz, r); if (t && t[4] < r) u = Math.max(u, odbij(t[0], t[1], t[2], t[3], r - t[4], .25)); }
            for (const k of blisko.k) { if (a.y > k.h || k.lampa && this.zlamane.has(k.lampa.i)) continue; const dx = px - k.x, dz = pz - k.z, l = hyp(dx, dz) || .01; if (l >= r + k.r) continue;
                if (k.lampa && a.v() > 6) { this.zlamane.add(k.lampa.i); this.zdarz('lampa', { i: k.lampa.i, th: Math.atan2(a.vx, a.vz) }); a.vx *= .86; a.vz *= .86; this.uszkodz(a, 5); if (a === this.g.auto) this.przewina(.25); continue; }
                u = Math.max(u, odbij(k.x + dx / l * k.r, k.z + dz / l * k.r, dx / l, dz / l, r + k.r - l, .2)); }
            const m = this.M.gr; if (px < m.x0) u = Math.max(u, odbij(px, pz, 1, 0, m.x0 - px, .2)); if (px > m.x1) u = Math.max(u, odbij(px, pz, -1, 0, px - m.x1, .2)); if (pz < m.z0) u = Math.max(u, odbij(px, pz, 0, 1, m.z0 - pz, .2)); if (pz > m.z1) u = Math.max(u, odbij(px, pz, 0, -1, pz - m.z1, .2));
        }
        if (u > 3) this.uszkodz(a, u);
    }
    zderzenia() {
        const A = this.auta;
        for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
            const a = A[i], b = A[j]; if (a.spi && b.spi || Math.abs(a.x - b.x) > 7 || Math.abs(a.z - b.z) > 7 || Math.abs(a.y - b.y) > 1.6) continue;
            const ra = a.d.sz / 2, rb = b.d.sz / 2; let naj = null, m = 0;
            for (const p of [-1, -.33, .33, 1]) for (const q of [-1, -.33, .33, 1]) { const oa = p * (a.d.dl / 2 - ra), ob = q * (b.d.dl / 2 - rb), ax = a.x + sin(a.th) * oa, az = a.z + cos(a.th) * oa, dx = ax - b.x - sin(b.th) * ob, dz = az - b.z - cos(b.th) * ob, l = hyp(dx, dz) || .01, pen = ra + rb - l; if (pen > m) { m = pen; naj = [dx / l, dz / l, ax - dx / l * ra, az - dz / l * ra]; } }
            if (!naj) continue; const [nx, nz, px, pz] = naj, ma = a.d.masa, mb = b.d.masa, su = ma + mb; a.x += nx * m * mb / su; a.z += nz * m * mb / su; b.x -= nx * m * ma / su; b.z -= nz * m * ma / su; a.spi = b.spi = false;
            const rax = px - a.x, raz = pz - a.z, rbx = px - b.x, rbz = pz - b.z, vn = (a.vx + a.obrot * raz - b.vx - b.obrot * rbz) * nx + (a.vz - a.obrot * rax - b.vz + b.obrot * rbx) * nz; if (vn >= 0) continue;
            const g = this.g.auto, d = a === g ? b : b === g ? a : null, moja = d ? (g.vx * nx + g.vz * nz) * (a === g ? -1 : 1) : 0, jego = d ? (d.vx * nx + d.vz * nz) * (a === g ? 1 : -1) : 0;      // kto w kogo wjechał
            const Ia = ma * a.d.dl ** 2 / 9, Ib = mb * b.d.dl ** 2 / 9, la = raz * nx - rax * nz, lb = rbz * nx - rbx * nz, J = -1.3 * vn / (1 / ma + 1 / mb + la * la / Ia + lb * lb / Ib);
            a.vx += nx * J / ma; a.vz += nz * J / ma; b.vx -= nx * J / mb; b.vz -= nz * J / mb; a.obrot = klamra(a.obrot + la * J / Ia, -4, 4); b.obrot = klamra(b.obrot - lb * J / Ib, -4, 4);
            if (vn < -3) { this.uszkodz(a, -vn * .8); this.uszkodz(b, -vn * .8); if (d && d.ai && vn < -5 && moja > jego && (this.stlT || 0) < this.t) { this.stlT = this.t + 1.5; if (d.ai.typ === 'policja') this.przewina(.5); else if (d.ai.typ === 'ruch') { this.przewina(.3); if (vn < -9) d.ai.zly = 6; } } }
        }
    }
    uszkodz(a, u) {
        if (a.wrak) return; this.zdarz('huk', { x: a.x, z: a.z, sila: Math.min(1, u / 20), a }); const g = this.g.auto === a, il = Math.max(0, u - 5) * (g ? (this.gwiazdki ? .7 : 1.1) : a.ai && a.ai.typ === 'policja' ? 2.4 : 2); a.hp -= il; a.obity = Math.min(1, (a.obity || 0) + il / a.d.hp);
        if (g && u > 15) this.boli((u - 15) * .9); if (a.hp <= 0 && !a.ogien) { a.ogien = 4.5; this.zdarz('pozar', { a }); }
    }
    boli(ile) { const g = this.g; if (g.hp <= 0) return; g.hp -= ile; g.bolT = 0; this.zdarz('bol', { ile }); if (g.hp <= 0) { g.hp = 0; this.padl('szpital'); } }
    wybuch(x, z, moc = 1, czyj = false) {
        this.zdarz('wybuch', { x, z, moc }); const R = 8 * moc;
        for (const a of this.auta) { const d = hyp(a.x - x, a.z - z); if (d < R && !a.wrak) { const s = (1 - d / R) * moc; a.spi = false; a.vx += (a.x - x) / (d || 1) * 9 * s / a.d.masa; a.vz += (a.z - z) / (d || 1) * 9 * s / a.d.masa; a.vy += 6 * s; a.y += .05; a.obrot += (this.r() - .5) * 5 * s; a.hp -= 130 * s; if (a.hp <= 0 && !a.ogien) a.ogien = .5 + this.r(); } }
        for (const p of this.piesi) { const d = hyp(p.x - x, p.z - z); if (d < R) this.powal(p, (p.x - x) / (d || 1) * 8, (p.z - z) / (d || 1) * 8, czyj); else if (d < 45) this.sploszPieszego(p, x, z); }
        const g = this.g, d = hyp(this.poz().x - x, this.poz().z - z); if (d < R) this.boli((1 - d / R) * (g.auto ? 35 : 70) * moc);
    }
    utopione(a) { this.zdarz('plusk', { x: a.x, z: a.z }); a.usun = true; if (this.g.auto === a) { this.g.auto = null; this.padl('woda'); } }

    // ---------- ruch uliczny ----------
    kra(a, b) { return this.M.wezly[a].e.find(e => e.b === b); }
    odsun(e) { return e.fl & 1 ? (e.w > 6 ? 1.7 : 0) : e.w / 4; }      // środek prawego pasa względem osi ulicy
    dalej(a, b) { const l = this.M.wezly[b].e.filter(e => e.wolno && e.b !== a); if (!l.length) return this.kra(b, a) && this.kra(b, a).wolno ? a : null; const g = l.filter(e => e.fl & 4); return (g.length && this.r() < .55 ? this.los(g) : this.los(l)).b; }
    // dokłada punkty przejazdu przez węzeł b; na skrzyżowaniu łuk i linia zatrzymania
    przedluz(o) {
        const W = this.M.wezly, A = W[o.a], B = W[o.b], e = this.kra(o.a, o.b), c = this.dalej(o.a, o.b); if (c === null) { o.odjazd = true; return false; } const f = this.kra(o.b, c), m = this.odsun(e), n = this.odsun(f), rx = -e.dz * m, rz = e.dx * m, qx = -f.dz * n, qz = f.dx * n;
        if (!B.r) o.pts.push({ x: B.x + (rx + qx) / 2, z: B.z + (rz + qz) / 2 });
        else {
            const r = Math.min(B.r, e.l * .45), r2 = Math.min(B.r, f.l * .45), p = [B.x - e.dx * r + rx, B.z - e.dz * r + rz], k = [B.x + f.dx * r2 + qx, B.z + f.dz * r2 + qz], w = e.dx * f.dz - e.dz * f.dx; let s = [(p[0] + k[0]) / 2, (p[1] + k[1]) / 2];
            if (Math.abs(w) > .25) { const t = ((k[0] - p[0]) * f.dz - (k[1] - p[1]) * f.dx) / w; if (t > 0 && t < 30) s = [p[0] + e.dx * t, p[1] + e.dz * t]; }
            const wsp = e.l < 22 && A.sw; o.pts.push({ x: p[0], z: p[1], stop: wsp ? null : { b: o.b, dx: e.dx, dz: e.dz, sw: B.sw, gl: e.fl & 5 && !(e.fl & 1 && !(f.fl & 1) && !(e.fl & 4)) } }); for (const t of [.33, .67, 1]) o.pts.push({ x: (1 - t) ** 2 * p[0] + 2 * t * (1 - t) * s[0] + t * t * k[0], z: (1 - t) ** 2 * p[1] + 2 * t * (1 - t) * s[1] + t * t * k[1] });
        }
        o.a = o.b; o.b = c; return true;
    }
    nowyRuch(start) {
        const g = this.poz(), W = this.M.wezly, kand = this.M.wZasiegu(g.x, g.z, start ? 30 : 100, 210); if (!kand.length) return;
        for (let q = 0; q < 14; q++) {
            const a = this.los(kand), l = W[a].e.filter(e => e.wolno); if (!l.length) continue; const gl = l.filter(e => e.fl & 4); if (!gl.length && this.r() < .5) continue; const e = this.los(gl.length ? gl : l), m = this.odsun(e), u = e.l * (.2 + this.r() * .4), x = W[a].x + e.dx * u - e.dz * m, z = W[a].z + e.dz * u + e.dx * m;
            if (this.auta.some(o => hyp(o.x - x, o.z - z) < 11)) continue;
            const typ = this.losTyp(), n = new Auto(typ, x, z, Math.atan2(e.dx, e.dz), typ === 'taxi' ? '#f2f2f2' : this.los(LAKIERY)); n.ai = { typ: 'ruch', a, b: e.b, pts: [], zly: 0, stoi: 0, czeka: 0 }; n.spi = false; n.vx = e.dx * 8; n.vz = e.dz * 8; this.auta.push(n); return n;
        }
    }
    zielone(dx) { const f = this.t % 20; return dx ? f < 8.5 : f >= 10 && f < 18.5; }      // dx: ruch wzdłuż osi x
    // podporządkowana ulica przepuszcza auta będące przy skrzyżowaniu
    pusto(a, B) { for (const o of [...this.auta]) if (o !== a && (o.ai || o === this.g.auto) && o.v() > 2) { const d = hyp(o.x - B.x, o.z - B.z); if (d < 19 && ((B.x - o.x) * o.vx + (B.z - o.z) * o.vz > 0 || d < 5) && Math.abs(kat(o.th - a.th)) > .5) return false; } return true; }
    cel(a, x, z, v) {
        const k = kat(Math.atan2(x - a.x, z - a.z) - a.th); a.we.skret = klamra(k * 2.4, -1, 1); const p = a.przod; if (Math.abs(k) > .5) v = Math.min(v, 9); a.we.gaz = p < v ? Math.min(1, (v - p) * .4) : 0; a.we.ham = p > v + 1.2 ? Math.min(1, (p - v) * .25) : 0; if (v < .3 && Math.abs(p) < .6) { a.we.ham = 0; a.vx *= .8; a.vz *= .8; } a.we.reczny = false;
    }
    // odległość do najbliższej przeszkody przed autem
    przed(a, zasieg) {
        const sn = sin(a.th), cs = cos(a.th), st = a.ai ? a.ai.stoi : 0, om = a.ai && a.ai.omT > 0 ? a.ai.om : null; let m = zasieg, kto = null; const spr = (o, x, z, r) => { const dx = x - a.x, dz = z - a.z, u = dx * sn + dz * cs; if (u > 0 && u < m + 4 && Math.abs(dx * cs - dz * sn) < a.d.sz / 2 + r && u - a.d.dl / 2 - r < m) { m = u - a.d.dl / 2 - r; kto = o; } };
        for (const o of this.auta) if (o !== a && o !== om && Math.abs(o.x - a.x) < zasieg + 6 && Math.abs(o.z - a.z) < zasieg + 6) {
            if (st > 1.5 && o.ai && a.id < o.id && Math.abs((o.x - a.x) * sn + (o.z - a.z) * cs) < (a.d.dl + o.d.dl) / 2 - .3) continue;      // obok siebie: starszy rusza pierwszy
            spr(o, o.x, o.z, 1.1); spr(o, o.x + sin(o.th) * 1.5, o.z + cos(o.th) * 1.5, .9); spr(o, o.x - sin(o.th) * 1.5, o.z - cos(o.th) * 1.5, .9);
        }
        if (st < 2.5) for (const p of this.piesi) if (!p.lezy && !p.wAucie) spr(p, p.x, p.z, .6); if (!this.g.auto && om !== this.g) spr(this.g, this.g.x, this.g.z, .7); this.kto = kto; return m;
    }
    ruch(a) {
        const o = a.ai, v = a.przod; if (o.zly > 0) o.zly -= DT; const e = this.kra(o.a, o.b); let vc = Math.min(o.zly > 0 ? 22 : e && e.fl & 4 ? 12 : 9.5, this.dalekoOd(a));
        if (o.omT > 0) o.omT -= DT; else if (o.stoi > 2.5 && this.kto && !this.kto.ai && this.kto.stan === undefined && !(this.kto === this.g.auto && this.kto.v() > 1)) { o.om = this.kto; o.omT = 4; }      // stojącą przeszkodę omija środkiem ulicy
        while (o.pts.length < 7 && this.przedluz(o)); if (!o.pts.length) { this.cel(a, a.x + sin(a.th) * 9, a.z + cos(a.th) * 9, 0); return; }
        // punkt zaliczony, gdy blisko albo już za maską
        for (let q = 0; q < 3 && o.pts.length > 1; q++) { const p = o.pts[0], dx = p.x - a.x, dz = p.z - a.z, d = hyp(dx, dz); if (p.stop && !p.stop.ok) break; if (d < 2.4 + Math.abs(v) * .12 || d < 9 && dx * sin(a.th) + dz * cos(a.th) < 0) o.pts.shift(); else break; }
        // droga przed autem: stopy i zakręty
        let s = 0, px = a.x, pz = a.z, kr = null, cx = null, cz = null; const wid = 4.5 + Math.abs(v) * .5;
        for (const p of o.pts) {
            const dx = p.x - px, dz = p.z - pz, l = hyp(dx, dz); if (l > .4) { const th = Math.atan2(dx, dz); if (kr !== null) { const zak = Math.abs(kat(th - kr)); if (zak > .22) vc = Math.min(vc, Math.max(4.6, 11 - zak * 9) + s * .45); } kr = th; }
            if (cx === null && s + l >= wid) { const t = (wid - s) / (l || 1); cx = px + dx * t; cz = pz + dz * t; } s += l; px = p.x; pz = p.z;
            if (p.stop && !p.stop.ok) { if (s < 28) { const k = p.stop, moze = o.zly > 0 || (k.sw ? this.zielone(Math.abs(k.dx) > Math.abs(k.dz)) : k.gl || s < 9 && (this.pusto(a, this.M.wezly[k.b]) || (o.czeka += DT) > 5)); if (!moze) vc = Math.min(vc, Math.max(0, s - 1) * .7); else if (s < 7) { k.ok = true; o.czeka = 0; } else if (!k.sw && !k.gl) vc = Math.min(vc, 3 + s * .5); } if (!p.stop.ok) { if (cx === null) { cx = p.x + sin(kr ?? a.th) * 3; cz = p.z + cos(kr ?? a.th) * 3; } break; } }
            if (s > 32) break;
        }
        const bok = o.omT > .6 ? 2.7 : 0; if (bok) vc = Math.min(vc, 5); this.cel(a, (cx ?? px) + cos(a.th) * bok, (cz ?? pz) - sin(a.th) * bok, vc); o.stoi = Math.abs(v) < .8 ? o.stoi + DT : 0; if (o.stoi > 6 && this.r() < DT * .25) this.zdarz('klakson', { x: a.x, z: a.z });
    }
    dalekoOd(a) { const v = Math.max(0, a.przod), d = this.przed(a, 7 + v * 1.4); return d < 7 + v * 1.4 ? Math.max(0, (d - 2) * .9) : 99; }

    // ---------- piesi ----------
    nowyPieszy(start) {
        const g = this.poz(), r = this.r, kand = this.M.wZasiegu(g.x, g.z, start ? 8 : 45, 125); if (!kand.length) return;
        for (let q = 0; q < 12; q++) {
            const a = this.los(kand), e = this.los(this.M.wezly[a].e), p = { a, b: e.b, bok: r() < .5 ? 1 : -1, off: .9 + r() * 1.1, stp: 0 }, A = this.M.wezly[a], u = r() * e.l, o = this.bokiem(p, e), X = A.x + e.dx * u - e.dz * o, Z = A.z + e.dz * u + e.dx * o, d = hyp(X - g.x, Z - g.z);
            if (d < (start ? 7 : 45) || !this.M.wolne(X, Z, .5)) continue;
            this.piesi.push({ ...p, x: X, z: Z, y: 0, vx: 0, vz: 0, vy: 0, th: 0, v: 0, tempo: 1.2 + r() * .7, faza: r() * 6, stan: 'idzie', lezy: 0, kolory: [this.los(['#c92a2a', '#2f6fb0', '#e8e8e8', '#30343c', '#5f8f4a', '#caa21a', '#8a4fb0', '#d97a4a', '#4a6a7a']), this.los(['#23262d', '#3a4a6a', '#5a4a3a', '#6b7078']), this.los(['#e2b08c', '#d59f7a', '#c78a62', '#f0c6a4']), this.los(['#2a1c12', '#5a3a1e', '#111', '#b98a3a', '#8a8a8a'])] }); return;
        }
    }
    // odsunięcie pieszego od osi ulicy: na deptaku środkiem, gdzie indziej chodnikiem
    bokiem(p, e) { return p.bok * (e.fl & 2 ? p.off : e.w / 2 + p.off); }
    celPieszego(p) { const e = this.kra(p.a, p.b), B = this.M.wezly[p.b], o = this.bokiem(p, e), r = Math.min(B.r, e.l * .3); return [B.x - e.dx * r - e.dz * o, B.z - e.dz * r + e.dx * o]; }
    nowaDroga(p) { const W = this.M.wezly, n = this.M.najblizszy(p.x, p.z), e = this.los(W[n].e); p.a = n; p.b = e.b; p.bok = (p.x - W[n].x) * -e.dz + (p.z - W[n].z) * e.dx > 0 ? 1 : -1; p.off = p.off || 1; p.stp = 0; p.dl = 1e9; }
    sploszPieszego(p, x, z) { if (p.lezy || p.stan === 'glina' || p.stan === 'postac') return; p.stan = 'ucieka'; p.ucT = 4 + this.r() * 3; p.od = [x, z]; }
    powal(p, vx, vz, winny) {
        if (p.stan === 'postac') return; const juz = p.lezy > 0; p.vx = vx; p.vz = vz; p.vy = Math.min(7, hyp(vx, vz) * .35 + 1.5); p.y = Math.max(p.y, .02); p.lezy = 5 + this.r() * 3; p.stan = p.stan === 'glina' ? 'glina' : 'idzie'; if (juz) return;
        this.zdarz('pieszy', { x: p.x, z: p.z }); if (winny) { this.przewina(p.stan === 'glina' ? 2.5 : .9); for (const o of this.piesi) if (o !== p && hyp(o.x - p.x, o.z - p.z) < 18) this.sploszPieszego(o, p.x, p.z); }
    }
    pieszy(p) {
        if (p.lezy > 0) { p.x += p.vx * DT; p.z += p.vz * DT; p.vy -= 20 * DT; p.y = Math.max(0, p.y + p.vy * DT); if (!p.y) { p.vx *= .9; p.vz *= .9; } this.scianyPieszego(p, .4); p.lezy -= DT; if (p.lezy <= 0) { p.lezy = 0; p.ucT = 5; if (p.stan !== 'glina') { p.stan = 'ucieka'; p.od = [this.poz().x, this.poz().z]; } } return; }
        const g = this.g; let vx = 0, vz = 0;
        if (p.stan === 'postac') { const c = this.poz(); if (hyp(c.x - p.x, c.z - p.z) < 14) p.th = kat(p.th + kat(Math.atan2(c.x - p.x, c.z - p.z) - p.th) * .08); p.v = 0; return; }
        if (p.stan === 'glina') { const c = this.poz(), d = hyp(c.x - p.x, c.z - p.z); if (d > 1.2) { const k = 6.1 / (d || 1); vx = (c.x - p.x) * k; vz = (c.z - p.z) * k; } }
        else if (p.stan === 'ucieka') { const d = hyp(p.x - p.od[0], p.z - p.od[1]) || 1; vx = (p.x - p.od[0]) / d * 5.2; vz = (p.z - p.od[1]) / d * 5.2; p.ucT -= DT; if (p.ucT <= 0) { p.stan = 'idzie'; this.nowaDroga(p); } }
        else {
            if (p.a === undefined) this.nowaDroga(p); const [x, z] = this.celPieszego(p), d = hyp(x - p.x, z - p.z) || .01;
            if (d < .8) { const l = this.M.wezly[p.b].s.filter(q => q !== p.a), n = l.length ? this.los(l) : p.a; if (n === p.a) p.bok = -p.bok; p.a = p.b; p.b = n; p.stp = 0; p.dl = 1e9; if (this.r() < .12) p.stoi = 1 + this.r() * 3; }
            else if ((p.stp += DT) > 1.5) { p.stp = 0; if (p.dl - d < .4 && !(p.stoi > 0)) { const n = p.a; p.a = p.b; p.b = n; p.bok = -p.bok; p.dl = 1e9; } else p.dl = d; }      // zablokowany: zawraca
            if (p.stoi > 0) p.stoi -= DT; else { vx = (x - p.x) / d * p.tempo; vz = (z - p.z) / d * p.tempo; }
            // odskakuje przed rozpędzonym autem
            const a = g.auto, v = a ? a.v() : 0; if (v > 4) { const dx = p.x - a.x, dz = p.z - a.z, u = (dx * a.vx + dz * a.vz) / v, w = (dx * a.vz - dz * a.vx) / v; if (u > 0 && u < 5 + v * .9 && Math.abs(w) < 2.6 && this.r() < .16) { const k = w < 0 ? -1 : 1; this.sploszPieszego(p, p.x - a.vz / v * k, p.z + a.vx / v * k); p.ucT = 1.6; } }
        }
        const v = hyp(vx, vz); p.v = v; if (v > .1) p.th = kat(p.th + kat(Math.atan2(vx, vz) - p.th) * .18); p.x += vx * DT; p.z += vz * DT; p.faza += v * DT * 2.1; this.scianyPieszego(p, .35);
    }
    scianyPieszego(p, r) {
        const b = this.M.obok(p.x, p.z); let u = false;
        for (const q of b.p) { if (p.y > q.h) continue; const t = styk(q, p.x, p.z, r); if (t && t[4] < r) { u = true; p.x += t[2] * (r - t[4]); p.z += t[3] * (r - t[4]); } }
        for (const k of b.k) { const dx = p.x - k.x, dz = p.z - k.z, l = hyp(dx, dz) || .01, R = r + Math.min(k.r, k.r > 1 ? 9 : .3); if (l < R && p.y < k.h && !(k.lampa && this.zlamane.has(k.lampa.i))) { p.x = k.x + dx / l * R; p.z = k.z + dz / l * R; } }
        const m = this.M.gr; p.x = klamra(p.x, m.x0, m.x1); p.z = klamra(p.z, m.z0, m.z1); return u;
    }
    // auta kontra ludzie
    potracenia() {
        const g = this.g;
        for (const a of this.auta) { const v = a.v(); if (v < 1.5 && a !== g.auto) { if (!g.auto) this.odAuta(g, a, .35); continue; }
            const sn = sin(a.th), cs = cos(a.th), traf = p => { const dx = p.x - a.x, dz = p.z - a.z; return Math.abs(dx * sn + dz * cs) < a.d.dl / 2 + .3 && Math.abs(dx * cs - dz * sn) < a.d.sz / 2 + .3 && Math.abs(p.y - a.y) < 1.5; };
            for (const p of this.piesi) if (!p.lezy && !p.wAucie && Math.abs(p.x - a.x) < 5 && Math.abs(p.z - a.z) < 5 && traf(p)) { if (v > 4.5) { this.powal(p, a.vx * .8, a.vz * .8, a === g.auto); a.vx *= .95; a.vz *= .95; } else this.odAuta(p, a, .3); }
            if (!g.auto && traf(g)) { if (v > 5 && !g.lezy) { this.boli(v * 1.7); g.lezy = 1.2; g.vx = a.vx * .7; g.vz = a.vz * .7; g.vy = 4; g.y += .05; } else this.odAuta(g, a, .35); }
        }
    }
    odAuta(p, a, r) { const sn = sin(a.th), cs = cos(a.th), dx = p.x - a.x, dz = p.z - a.z, u = dx * sn + dz * cs, b = dx * cs - dz * sn, hu = a.d.dl / 2 + r, hb = a.d.sz / 2 + r; if (Math.abs(u) >= hu || Math.abs(b) >= hb || p.y > a.y + 1.4) return; if (hu - Math.abs(u) < hb - Math.abs(b)) { const s = Math.sign(u || 1) * hu - u; p.x += sn * s; p.z += cs * s; } else { const s = Math.sign(b || 1) * hb - b; p.x += cs * s; p.z -= sn * s; } }

    // ---------- policja ----------
    przewina(ile) { if (this.koniec) return; this.wina = Math.min(24, this.wina + ile); let n = 0; while (n < 5 && this.wina >= PROGI[n + 1]) n++; if (n > this.gwiazdki) this.ustawGwiazdki(n); if (this.gwiazdki) this.szukaT = 0; }
    ustawGwiazdki(n) { const wiecej = n > this.gwiazdki; this.gwiazdki = n; this.wina = Math.max(this.wina, PROGI[n]); if (!n) this.wina = 0; this.szukaT = 0; this.stat.gwiazdki = Math.max(this.stat.gwiazdki, n); this.zdarz('gwiazdki', { n, wiecej }); }
    policja() {
        const g = this.g, c = this.poz(), pol = this.auta.filter(a => a.ai && a.ai.typ === 'policja'), n = this.gwiazdki;
        if ((this.polT -= DT) <= 0) {
            this.polT = .4; const chce = [0, 1, 2, 3, 4, 6][n];
            if (pol.length < chce) this.nowyRadiowoz();
            this.widzi = !!n && (pol.some(a => !a.wrak && hyp(a.x - c.x, a.z - c.z) < 58 && widac(this.M, a.x, a.z, c.x, c.z)) || this.piesi.some(p => p.stan === 'glina' && !p.lezy && hyp(p.x - c.x, p.z - c.z) < 35 && widac(this.M, p.x, p.z, c.x, c.z)) || !!this.heli && hyp(this.heli.x - c.x, this.heli.z - c.z) < 34);
        }
        if (n) { if (this.widzi) { this.szukaT = 0; this.ostWidz = [c.x, c.z]; } else { this.szukaT += DT; if (this.szukaT > 6 + n * 1.5) { this.ustawGwiazdki(0); this.zdarz('zgubieni'); } } if (!this.ostWidz) this.ostWidz = [c.x, c.z]; } else this.ostWidz = null;
        // aresztowanie: policjant obok, a gracz stoi albo leży
        const blisko = n && (this.piesi.some(p => p.stan === 'glina' && !p.lezy && hyp(p.x - c.x, p.z - c.z) < (g.auto ? 3.4 : 1.9)) ), wolno = g.auto ? g.auto.v() < 2.5 : true;
        this.areszt = klamra(this.areszt + (blisko && wolno ? DT / (g.auto ? 1.7 : 1.1) : -DT * .8), 0, 1); if (this.areszt >= 1) this.padl('areszt');
        // helikopter od czterech gwiazdek
        if (n >= 4 && !this.heli) { this.heli = { x: c.x + 150, z: c.z + 90, y: 42, th: 0 }; this.zdarz('heli'); }
        if (this.heli) { const h = this.heli, [tx, tz] = n >= 4 ? (this.widzi ? [c.x, c.z] : [this.ostWidz[0] + sin(this.t * .5) * 45, this.ostWidz[1] + cos(this.t * .4) * 45]) : [h.x + 200, h.z + 200], d = hyp(tx - h.x, tz - h.z), v = Math.min(27, d * .9); if (d > 1) { h.x += (tx - h.x) / d * v * DT; h.z += (tz - h.z) / d * v * DT; h.th += kat(Math.atan2(tx - h.x, tz - h.z) - h.th) * DT * 1.5; } if (n < 4 && hyp(h.x - c.x, h.z - c.z) > 260) this.heli = null; }
    }
    nowyRadiowoz() {
        const c = this.poz(), W = this.M.wezly, kand = this.M.wZasiegu(c.x, c.z, 95, 200).filter(i => W[i].e.some(e => e.wolno)); let naj = null, m = 1e9; if (!kand.length) return;
        for (let q = 0; q < 12; q++) { const a = this.los(kand), d = hyp(W[a].x - c.x, W[a].z - c.z); if (this.auta.some(o => hyp(o.x - W[a].x, o.z - W[a].z) < 12)) continue; const o = (W[a].x - c.x) * (c.vx || 0) + (W[a].z - c.z) * (c.vz || 0), k = d - Math.sign(o) * 50; if (k < m) { m = k; naj = a; } }      // chętniej z przodu
        if (naj === null) return; const w = W[naj], n = new Auto('policja', w.x, w.z, (e => Math.atan2(e.dx, e.dz))(w.e.reduce((p, q) => q.dx * (c.x - w.x) + q.dz * (c.z - w.z) > p.dx * (c.x - w.x) + p.dz * (c.z - w.z) ? q : p)), '#fff'); n.ai = { typ: 'policja', stoi: 0, wstecz: 0, trasa: null, tr: 0, bok: this.r() < .5 ? 1 : -1, zaloga: 2 }; n.spi = false; this.auta.push(n);
    }
    scigaj(a) {
        const o = a.ai, g = this.g, w = this.poz(), n = this.gwiazdki;
        if (!n) { const b = this.M.najblizszy(a.x, a.z), l = this.M.wezly[b].e, q = this.los(l.some(e => e.wolno) ? l.filter(e => e.wolno) : l).b; a.ai = { typ: 'ruch', zly: 0, stoi: 0, czeka: 0, a: b, b: q, pts: [], odjazd: true }; return; }
        const [cx, cz] = this.widzi ? [w.x, w.z] : this.ostWidz || [w.x, w.z], d = hyp(cx - a.x, cz - a.z), v = a.przod;
        // wysiadka, gdy gracz jest pieszo albo stoi zablokowany
        if (o.zaloga && d < (g.auto ? 9 : 17) && this.widzi && (!g.auto || g.auto.v() < 2)) { this.cel(a, a.x + sin(a.th) * 5, a.z + cos(a.th) * 5, 0); if (Math.abs(v) < 3) { o.zaloga--; const s = o.zaloga ? 1 : -1; this.piesi.push({ x: a.x + cos(a.th) * 1.7 * s, z: a.z - sin(a.th) * 1.7 * s, y: 0, vx: 0, vz: 0, vy: 0, th: a.th, v: 0, faza: 0, stan: 'glina', lezy: 0, auto: a, kolory: ['#1f3f7a', '#16223c', '#e2b08c', '#111a2e'], off: 1.2 }); } return; }
        if (o.wstecz > 0) { o.wstecz -= DT; a.we.gaz = 0; a.we.ham = 1; a.we.skret = o.bok * .8; a.we.reczny = false; return; }
        if (Math.abs(v) < 1.2) { if ((o.stoi += DT) > 1.3) { o.stoi = 0; o.wstecz = 1.1; o.bok = -o.bok; } } else o.stoi = 0;
        const max = a.d.vmax * (.62 + n * .075);
        if (d < 62 && widac(this.M, a.x, a.z, cx, cz) && !this.M.zaWoda(a.x, a.z, cx, cz)) { const u = klamra(d / 28, 0, .9), px = cx + (w.vx || 0) * u * (this.widzi ? 1 : 0), pz = cz + (w.vz || 0) * u * (this.widzi ? 1 : 0), uciecz = g.auto ? g.auto.v() + 7 + n : d < 16 ? 0 : 13; this.cel(a, px, pz, Math.min(max, Math.max(uciecz, d > 25 ? 17 : 0))); o.trasa = null; return; }
        const W = this.M.wezly; if ((o.tr -= DT) <= 0 || !o.trasa) { o.tr = 1.5; o.trasa = this.M.droga(this.M.najblizszy(a.x, a.z), this.M.najblizszy(cx, cz)); this.utnij(o.trasa, a); }
        const T = o.trasa, w0 = W[T[0]]; if (T.length > 1 && hyp(w0.x - a.x, w0.z - a.z) < 5 + Math.abs(v) * .12) T.shift();
        const w1 = W[T[0]], dw = hyp(w1.x - a.x, w1.z - a.z), da = T.length > 1 || dw > 6; this.cel(a, da ? w1.x : cx, da ? w1.z : cz, Math.min(max, this.zakret(T, a)));
    }
    // pierwszy węzeł trasy odpada, gdy auto jest już za nim
    utnij(T, a) { const W = this.M.wezly; while (T.length > 1) { const A = W[T[0]], B = W[T[1]], l = hyp(B.x - A.x, B.z - A.z), u = ((a.x - A.x) * (B.x - A.x) + (a.z - A.z) * (B.z - A.z)) / l, b = Math.abs((a.x - A.x) * (B.z - A.z) - (a.z - A.z) * (B.x - A.x)) / l; if (u > 0 && b < 7) T.shift(); else break; } }
    // bezpieczna prędkość przed zakrętami na trasie
    zakret(T, a) { const W = this.M.wezly; let s = 0, px = a.x, pz = a.z, th = null, v = 99; for (const i of T) { const w = W[i], l = hyp(w.x - px, w.z - pz); if (l > 1) { const k = Math.atan2(w.x - px, w.z - pz); if (th !== null) { const zak = Math.abs(kat(k - th)); if (zak > .25) v = Math.min(v, Math.max(8, 26 - zak * 15) + s * .42); } th = k; } s += l; px = w.x; pz = w.z; if (s > 75) break; } return v; }

    // ---------- gracz ----------
    wsiadz() {
        const g = this.g; if (g.blok > 0 || g.lezy > 0 || this.koniec) return;
        if (g.auto) { const a = g.auto; if (a.v() > 7) return this.zdarz('napis', { t: 'Najpierw zwolnij!' }); g.auto = null; a.we = { gaz: 0, ham: 0, skret: 0, reczny: a.v() > 1 }; g.x = a.x + cos(a.th) * (a.d.sz / 2 + .6); g.z = a.z - sin(a.th) * (a.d.sz / 2 + .6); g.y = a.y; g.vy = 0; g.th = a.th; g.blok = .35; this.scianyPieszego(g, .35); a.gracza = true; this.zdarz('wysiadl', { a }); return; }
        let naj = null, m = 3.6; for (const a of this.auta) { if (a.wrak || a.ogien) continue; const dx = g.x - a.x, dz = g.z - a.z, d = Math.max(0, Math.abs(dx * sin(a.th) + dz * cos(a.th)) - a.d.dl / 2) + Math.max(0, Math.abs(dx * cos(a.th) - dz * sin(a.th)) - a.d.sz / 2); const cel = this.misje.akt && this.misje.akt.auto === a; if (d < 3.6 && d - (cel ? 3 : 0) < m && a.v() < 9 && Math.abs(a.y - g.y) < 2) { m = d - (cel ? 3 : 0); naj = a; } }      // auto z misji ma pierwszeństwo
        if (!naj) return; const a = naj;
        if (a.ai) { const pol = a.ai.typ === 'policja'; if (!pol || a.ai.zaloga) { const n = { x: a.x + cos(a.th) * 1.8, z: a.z - sin(a.th) * 1.8, y: 0, vx: 0, vz: 0, vy: 0, th: a.th, v: 0, tempo: 1.4, faza: 0, stan: 'ucieka', ucT: 6, od: [g.x, g.z], lezy: 1.4, off: 1.2, kolory: ['#8a4fb0', '#23262d', '#e2b08c', '#2a1c12'] }; if (pol) { n.stan = 'glina'; n.auto = a; n.kolory = ['#1f3f7a', '#16223c', '#e2b08c', '#111a2e']; } this.piesi.push(n); } this.przewina(pol ? 3 : 1); this.stat.auta++; a.ai = null; }
        else if (a.typ === 'policja' && !a.gracza) this.przewina(2.5); else if (!a.gracza && !a.misji) { this.stat.auta++; if (this.r() < .3) { this.zdarz('alarm', { x: a.x, z: a.z }); this.przewina(.4); } }
        a.zaparkowane = false; a.gracza = true; a.spi = false; g.auto = a; g.blok = .45; this.zdarz('wsiadl', { a });
    }
    uderz() {
        const g = this.g; if (g.auto || g.blok > 0 || g.lezy > 0 || g.cios > 0) return; g.cios = .42; let naj = null, m = 2.1;
        for (const p of this.piesi) { const dx = p.x - g.x, dz = p.z - g.z, d = hyp(dx, dz); if (d < m && !p.lezy && p.stan !== 'postac' && Math.abs(kat(Math.atan2(dx, dz) - g.th)) < 1.1) { m = d; naj = p; } }
        this.zdarz('cios', { traf: !!naj }); if (naj) { const gl = naj.stan === 'glina'; this.powal(naj, sin(g.th) * 5, cos(g.th) * 5, true); if (!gl) this.zarob(5 + Math.floor(this.r() * 25), 'Z kieszeni'); }
    }
    rzuc() {
        const g = this.g, c = this.poz(); if (g.petardy <= 0 || g.blok > 0 || g.lezy > 0 || this.koniec) return; g.petardy--; const th = g.auto ? c.th + Math.PI : g.th, s = g.auto ? 3 : 13; g.cios = g.auto ? 0 : .35;
        this.petardy.push({ x: c.x + sin(th) * (g.auto ? 3 : .7), y: c.y + 1.4, z: c.z + cos(th) * (g.auto ? 3 : .7), vx: sin(th) * s + (g.auto ? c.vx * .3 : 0), vy: g.auto ? 1 : 5.5, vz: cos(th) * s + (g.auto ? c.vz * .3 : 0), t: g.auto ? 1.1 : 1.5 }); this.zdarz('rzut');
    }
    pieszo(we) {
        const g = this.g; g.blok = Math.max(0, g.blok - DT); g.cios = Math.max(0, g.cios - DT);
        if (g.lezy > 0) { g.lezy = Math.max(0, g.lezy - DT); g.x += g.vx * DT; g.z += g.vz * DT; g.vx *= .96; g.vz *= .96; }
        else {
            const m = Math.min(1, hyp(we.x, we.z)), sp = we.sprint ? 7.4 : 4.4; g.v += (m * sp - g.v) * Math.min(1, DT * 10); if (m > .1) g.th = kat(g.th + kat(Math.atan2(we.x, we.z) - g.th) * Math.min(1, DT * 13));
            const h = m > .1 ? g.v : g.v * .6; g.x += sin(g.th) * h * DT; g.z += cos(g.th) * h * DT; g.faza += g.v * DT * 1.75; if (we.skok && !g.skok) { g.vy = 6.4; g.skok = true; this.zdarz('skok'); }
        }
        this.scianyPieszego(g, .35); const h = grunt(this.M, g.x, g.z); g.vy -= 19 * DT; g.y += g.vy * DT; if (g.y <= h && h - g.y < 1.2) { if (g.vy < -13) this.boli((-g.vy - 13) * 7); g.y = h; g.vy = 0; g.skok = false; } if (g.y < -5) { this.zdarz('plusk', { x: g.x, z: g.z }); this.padl('woda'); }
    }
    // koniec zabawy na chwilę: szpital, areszt albo kąpiel w rzece
    padl(jak) {
        if (this.koniec || this.padnie) return; const strata = Math.round(this.kasa * (jak === 'areszt' ? .15 : .08)); this.padnie = { jak, t: 3.4, strata }; this.zdarz('padl', { jak, strata }); this.misje.przerwij(jak === 'areszt' ? 'Zgarnęła cię policja' : 'Nie dotrwałeś do końca');
    }
    wroc() {
        const { jak, strata } = this.padnie, g = this.g, areszt = jak === 'areszt', t = areszt ? 'C' : 'H'; this.padnie = null; if (strata) this.zarob(-strata, areszt ? 'Mandat' : 'Rachunek ze szpitala');
const [x, z] = areszt ? this.M.komenda : this.M.szpital; if (g.auto) g.auto.we = { gaz: 0, ham: 0, skret: 0, reczny: true };
        Object.assign(g, { x, z, y: 0, vy: 0, vx: 0, vz: 0, th: 0, v: 0, hp: 100, auto: null, lezy: 0, blok: .3, skok: false }); this.areszt = 0; this.ustawGwiazdki(0); this.piesi = this.piesi.filter(p => p.stan !== 'glina'); this.auta = this.auta.filter(a => !(a.ai && a.ai.typ === 'policja')); const p = this.M.przy(-x + 7, z + 7); this.auta.push(Object.assign(new Auto(areszt ? 'maluch' : 'polonik', p[0], p[1], p.th, this.los(LAKIERY)), { zaparkowane: true })); this.zdarz('wrocil');
    }

    // we: {x,z (kierunek marszu), sprint, skok, gaz, ham, skret, reczny}
    krok(we) {
        if (this.koniec) return; const g = this.g; this.t += DT; if (g.bolT === undefined) g.bolT = 9; g.bolT += DT; if (g.bolT > 6 && g.hp < 100 && g.hp > 0) g.hp = Math.min(100, g.hp + DT * 3);
        if (!this.swobodna && this.t >= NOC && !this.padnie) { this.koniec = 'swit'; this.zdarz('swit'); return; }
        if (this.padnie) { we = { x: 0, z: 0, gaz: 0, ham: 1, skret: 0 }; if (g.auto && g.auto.przod < .5) we.ham = 0; if ((this.padnie.t -= DT) <= 0) this.wroc(); }
        if (g.auto) { g.blok = Math.max(0, g.blok - DT); g.auto.we = g.blok > 0 ? { gaz: 0, ham: 0, skret: 0, reczny: false } : { gaz: we.gaz || 0, ham: we.ham || 0, skret: we.skret || 0, reczny: !!we.reczny }; } else this.pieszo(we);
        for (const a of this.auta) {
            if (a !== g.auto && a.ai && !a.wrak) { if (a.ogien) { a.we.gaz = 0; a.we.ham = a.przod > .5 ? 1 : 0; } else if (a.ai.typ === 'policja') this.scigaj(a); else if (a.ai.typ === 'ruch') this.ruch(a); else this.misje.kieruj(a); }
            if (a.ogien > 0) { a.ogien -= DT; if (a.ogien <= 0) { a.ogien = 0; a.wrak = true; a.hp = 0; a.wrakT = 14; if (a.ai && a.ai.typ === 'policja') this.przewina(1); a.ai = null; const w = g.auto === a; if (w) { g.auto = null; g.x = a.x + 2; g.z = a.z; g.lezy = 1; g.vx = 5; g.vz = 0; } this.wybuch(a.x, a.z, 1, !!a.gracza); if (w && !this.padnie) this.boli(60); this.zdarz('wrak', { a }); } }
            if (a.wrak) { a.we.gaz = a.we.ham = a.we.skret = 0; a.wrakT -= DT; }
            if (!a.spi) { this.jedz(a); if (a !== g.auto && !a.ai && a.v() < .1 && !a.lot && !a.ogien) a.spi = true; if (a !== g.auto && !a.ai) a.we.reczny = true; }
        }
        this.zderzenia(); for (const p of this.piesi) this.pieszy(p); this.potracenia(); this.policja();
        for (const p of this.petardy) { p.t -= DT; p.vy -= 16 * DT; p.x += p.vx * DT; p.y += p.vy * DT; p.z += p.vz * DT; if (this.M.obok(p.x, p.z).p.some(q => { if (p.y > q.h) return false; const t = styk(q, p.x, p.z, .1); return t && t[4] < 0; })) { p.x -= p.vx * DT; p.z -= p.vz * DT; p.vx *= -.4; p.vz *= -.4; } const h = Math.max(0, grunt(this.M, p.x, p.z)); if (p.y < h + .08) { p.y = h + .08; p.vy = Math.abs(p.vy) * .35; p.vx *= .7; p.vz *= .7; } if (p.t <= 0) { this.wybuch(p.x, p.z, .75, true); this.przewina(.5); } }
        this.petardy = this.petardy.filter(p => p.t > 0);
        const c = this.poz(); this.M.puszki.forEach((p, i) => { if (!this.zebrane.has(i) && Math.abs(p.x - c.x) < 2 && Math.abs(p.z - c.z) < 2 && c.y < 2) { this.zebrane.add(i); this.stat.puszki++; g.petardy = Math.min(12, g.petardy + 2); this.zarob(120, `Puszka ${this.zebrane.size}/${this.M.puszki.length} · +2 petardy`); this.zdarz('puszka', { i }); if (this.zebrane.size === this.M.puszki.length) this.zarob(2000, 'Komplet puszek!'); } });
        this.lakiernia(c); this.misje.krok(c);
        if ((this.sprz = (this.sprz || 0) + 1) % 20 === 0) this.sprzataj(c);
    }
    // lakiernia: wjazd autem = naprawa, nowy kolor i spokój z policją
    lakiernia(c) {
        const L = this.lak || (this.lak = { x: this.M.lak.x, z: this.M.lak.z }), a = this.g.auto, w = a && hyp(a.x - L.x, a.z - L.z) < 4.5;
        if (!w) { L.byl = false; return; } if (L.byl || a.v() > 3 || this.padnie) return; L.byl = true;
        if (this.gwiazdki && this.widzi && this.auta.some(p => p.ai && p.ai.typ === 'policja' && hyp(p.x - a.x, p.z - a.z) < 28)) return this.zdarz('napis', { t: 'Policja patrzy! Najpierw ją zgub.' });
        const koszt = Math.min(this.kasa, 100); a.hp = a.d.hp; a.obity = 0; a.ogien = 0; if (a.typ !== 'policja') a.kolor = this.los(LAKIERY.filter(k => k !== a.kolor)); if (koszt) this.zarob(-koszt, 'Lakiernia'); if (this.gwiazdki) this.ustawGwiazdki(0); this.zdarz('lakier', { a });
    }
    sprzataj(c) {
        const g = this.g, dal = (o, d) => hyp(o.x - c.x, o.z - c.z) > d;
        this.auta = this.auta.filter(a => a === g.auto || a.misji && !a.usun || !(a.usun || a.wrak && a.wrakT <= 0 && dal(a, 30) || a.ai && a.ai.typ === 'ruch' && (dal(a, 225) || a.ai.stoi > 14 && dal(a, 55) || a.ai.odjazd && dal(a, 90)) || a.ai && a.ai.typ === 'policja' && dal(a, 240) || !a.ai && !a.zaparkowane && !a.wrak && dal(a, 170) || a.miejsce !== undefined && a.zaparkowane && dal(a, 200))); this.parkuj();
        this.piesi = this.piesi.filter(p => p.stan === 'postac' || !(dal(p, 135) || p.stan === 'glina' && (!this.gwiazdki || dal(p, 70)) || wRzece(p.x, p.z) && !p.lezy));
        const ruch = this.auta.filter(a => a.ai && a.ai.typ === 'ruch').length; if (ruch < this.ruchIle) this.nowyRuch(); if (this.piesi.filter(p => p.stan !== 'glina' && p.stan !== 'postac').length < this.pieszychIle) this.nowyPieszy();
    }
    gdzie() { const c = this.poz(); return this.M.gdzie(c.x, c.z); }
}
