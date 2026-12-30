// Rajd - fizyka auta (stały krok 1/120 s). Bez three.js i bez DOM, żeby dało się ją sprawdzić w Node.
import { NAWIERZCHNIE, rzut, punkt, pochylenie, POZA, WASKO } from './trasa.js';

export const DT = 1 / 120;
const G_ZIEMIA = 22, G_LOT = 15, MU = 25;      // m/s²; na ziemi mocniej - auto nie odrywa się na każdym garbie

// Auta: wszystkie w jednej tabeli czasów, więc każde ma coś kosztem czegoś.
// vmax m/s, moc = przyspieszenie z miejsca, grip = trzymanie, zwrot = skrętność, teren = ile traci poza asfaltem (mniej = lepiej)
export const AUTA = {
    maluch: { nazwa: 'Maluch Turbo', opis: 'Lekki i zwrotny jak gokart. Na prostej go dogonią.', vmax: 53, moc: 12.2, grip: 1.03, zwrot: 1.12, teren: 1, kolor: '#e5322d' },
    poldek: { nazwa: 'Poldek Caro', opis: 'Tylny napęd: zamiata tyłem, ale na prostych leci.', vmax: 61, moc: 10.6, grip: 0.95, zwrot: 1.12, teren: 1, kolor: '#f2f2f2' },
    impreza: { nazwa: 'Hlywpreza', opis: 'Napęd na cztery koła. Pewna wszędzie, najlepsza na start.', vmax: 57, moc: 11.4, grip: 1, zwrot: 1, teren: 0.85, kolor: '#1f4fd8' },
    foka: { nazwa: 'Foka WRC', opis: 'Klei się do asfaltu, na luźnym traci najwięcej.', vmax: 58, moc: 11, grip: 1.07, zwrot: 1, teren: 1.35, kolor: '#ffffff' },
    buggy: { nazwa: 'Buggy', opis: 'Na szutrze, śniegu i poboczu czuje się jak w domu.', vmax: 55, moc: 11.6, grip: 0.94, zwrot: 1.08, teren: 0.62, kolor: '#ffcc00' },
};

const klamra = (v, a, b) => v < a ? a : v > b ? b : v;

export class Auto {
    constructor(T, G, typ, przeszkody = []) {
        this.T = T; this.G = G; this.a = AUTA[typ] || AUTA.impreza; this.typ = typ;
        this.kosz = new Map();
        for (const o of przeszkody) {
            const k = this.klucz(o.x, o.z);
            if (!this.kosz.has(k)) this.kosz.set(k, []);
            this.kosz.get(k).push(o);
        }
        this.r = {};
        this.naStart();
    }
    klucz(x, z) { return Math.floor(x / 8) * 100003 + Math.floor(z / 8); }

    ustaw(s, v = 0) {
        const p = punkt(this.T, s);
        Object.assign(this, {
            x: p.x, z: p.z, y: p.y, th: p.th, vx: Math.sin(p.th) * v, vz: Math.cos(p.th) * v, vy: 0, obrot: 0, skret: 0,
            hint: p.i, lot: 0, wPowietrzu: false, poslizg: 0, przod: v, naw: this.T.K[p.i], naDrodze: true, uderzenie: 0, ladowanie: 0, wWodzie: false, turbo: 0,
            nx: 0, nz: 0, gazAkt: 0, hamAkt: 0,
        });
        rzut(this.T, this.hint, this.x, this.z, this.r);
        this.hint = this.r.i;
    }
    naStart() { this.ustaw(this.T.startS, 0); this.t = 0; }

    // wysokość podłoża i to, co jest pod kołami
    podloze(x, z, r) {
        const T = this.T, pol = r.w / 2, zew = Math.abs(r.lat) - pol, teren = this.G.wys(x, z);
        // rzut jest „za końcem” trasy albo daleko w bok - zostaje sam teren
        const poKoncu = r.odl > Math.abs(r.lat) + 0.5;
        if (zew <= 0 && !poKoncu) return r.y + pochylenie(r.b, r.lat, r.w);
        const kraw = r.y + pochylenie(r.b, klamra(r.lat, -pol, pol), r.w);
        if (zew < 1.6 && !poKoncu && kraw - teren < 2.2) return kraw + (teren - kraw) * zew / 1.6;
        return teren;
    }

    // we: {skret -1..1 (+ = lewo), gaz 0..1, ham 0..1, reczny bool}
    krok(we) {
        const T = this.T, a = this.a, dt = DT;
        this.t += dt; this.uderzenie *= 0.94; this.ladowanie *= 0.95;
        const r = rzut(T, this.hint, this.x, this.z, this.r);
        this.hint = r.i;
        const naDrodze = Math.abs(r.lat) <= r.w / 2 + 0.3 && r.odl <= Math.abs(r.lat) + 0.5;
        this.naDrodze = naDrodze;
        const kl = T.dane.pieces[T.P[r.i]], uKl = r.s - T.start[T.P[r.i]].s;
        this.naw = naDrodze ? T.K[r.i] : 't';
        const N = NAWIERZCHNIE[this.naw];
        // im luźniej, tym bardziej liczy się cecha „teren”
        const luz = 1 - N.grip, grip = MU * a.grip * (1 - luz * a.teren) * (1 + Math.min(0.3, Math.abs(r.b) * 2.5));

        const sn = Math.sin(this.th), cs = Math.cos(this.th);
        let vp = this.vx * sn + this.vz * cs, vl = this.vx * cs - this.vz * sn;     // w przód i w lewo
        const v = Math.hypot(vp, vl);
        // im szybciej, tym wolniej idą koła - krótkie stuknięcie klawisza nie rzuca autem; powrót i kontra są szybsze
        const temp = dt * (we.skret * this.skret < 0 || we.skret === 0 ? 13 : 10 - 3 * Math.min(1, v / 50));
        this.skret += klamra(we.skret - this.skret, -temp, temp);
        if (we.skret === 0 && Math.abs(this.skret) < dt * 8) this.skret = 0;
        this.gazAkt = we.gaz; this.hamAkt = we.ham;

        this.wWodzie = false;
        if (!this.wPowietrzu) {
            // napęd i hamulce
            let prz = 0;
            const vmax = a.vmax + this.turbo;
            if (we.gaz) prz += we.gaz * a.moc * Math.max(0, 1 - (vp / vmax) ** 2) * (0.62 + 0.38 * Math.min(1, grip / 13));
            if (vp > vmax) prz -= (vp - vmax) * 0.9;
            if (we.ham) prz -= vp > 0.5 ? we.ham * Math.min(19, grip * 1.25) : we.ham * (vp > -10 ? 8 : 0);      // trzymany hamulec po zatrzymaniu = wsteczny
            prz -= Math.sign(vp) * Math.min(Math.abs(vp) / dt, (we.gaz ? 0 : 1.2) + (vp * vp > 9 ? N.opor * (this.naw === 't' ? 0.4 + 0.6 * a.teren : a.teren) * Math.min(1, v / 20) : 0));
            if (naDrodze && kl.f === 'boost' && uKl > 4 && uKl < 26) { prz += 26; this.turbo = 16; }
            if (naDrodze && kl.f === 'water' && Math.abs(uKl - T.dl[T.P[r.i]] / 2) < 7) {
                this.wWodzie = true;
                if (vp > 15) prz -= (vp - 15) * 1.1;
            }
            if (we.reczny) prz -= Math.sign(vp) * Math.min(Math.abs(vp) / dt, 4.5);
            // pochyłość drogi
            prz -= this.nachP * 9 || 0;
            vp += prz * dt;

            // skręt: przy dużej prędkości ogranicza go przyczepność; ponad nią auto zaczyna się ślizgać
            const vs = Math.abs(vp), rmin = 5.5 / a.zwrot;
            const luzK = (we.reczny ? 2.1 : we.ham ? 1.45 : 1.18) * a.zwrot;
            let cel = this.skret * Math.min(vs / rmin, grip / Math.max(vs, 5) * luzK) * (vp < -0.5 ? -1 : 1);
            const kat = vp > 3 ? Math.atan2(vl, vs) : 0;             // kąt poślizgu (+ = auto jedzie w lewo od nosa)
            if (Math.abs(kat) > 0.12) cel += (kat - Math.sign(kat) * 0.12) * (we.reczny ? 1.2 : 2.6);     // nos wraca za ruchem - trudniej o bączka
            this.obrot += (cel - this.obrot) * Math.min(1, dt * N.skret * 1.8);
            // tarcie boczne
            const trz = grip * (we.reczny ? 0.5 : 1) * dt;
            vl -= klamra(vl, -trz, trz);
        } else {
            this.obrot *= 1 - dt * 0.6;
            this.obrot += this.skret * dt * 0.5;
        }
        this.turbo = Math.max(0, this.turbo - dt * 7);
        this.poslizg = this.wPowietrzu ? 0 : Math.abs(vl);
        this.przod = vp;
        this.th += this.obrot * dt;
        this.vx = vp * sn + vl * cs; this.vz = vp * cs - vl * sn;
        if (!this.wPowietrzu && !we.gaz && !we.ham && Math.hypot(this.vx, this.vz) < 0.15) this.vx = this.vz = 0;
        this.x += this.vx * dt; this.z += this.vz * dt;
        this.kolizja();

        // góra-dół
        rzut(T, this.hint, this.x, this.z, r); this.hint = r.i;
        const h = this.podloze(this.x, this.z, r);
        const yl = this.y + this.vy * dt, g = this.lot > 0.08 ? G_LOT : this.naDrodze ? G_ZIEMIA : 34;
        this.vy -= g * dt;
        const yb = yl - g * dt * dt / 2;
        if (yb > h + 0.015) {
            this.y = yb; this.lot += dt;
            this.wPowietrzu = this.lot > 0.07;
        } else {
            // stopień w górę (np. bok hopy, przyczółek mostu) działa jak ściana
            if (h - this.y > 0.9) {
                this.x -= this.vx * dt * 2; this.z -= this.vz * dt * 2; this.vx *= -0.3; this.vz *= -0.3; this.uderzenie = 1;
                rzut(T, this.hint, this.x, this.z, r); this.hint = r.i;
                this.y = Math.max(this.y, this.podloze(this.x, this.z, r)); this.vy = 0;
            } else {
                const vyN = klamra((h - this.y) / dt, -40, 14);
                if (this.wPowietrzu) { this.ladowanie = Math.min(1, Math.max(0, vyN - this.vy) / 14); this.vy = this.r.odl < r.w ? Math.min(vyN, this.nachP * v) : 0; }
                else this.vy = vyN < this.vy ? vyN : this.vy + (vyN - this.vy) * 0.12;      // zawieszenie wybiera nagłe garby
                this.y = h;
            }
            this.lot = 0; this.wPowietrzu = false;
        }
        // nachylenie wzdłuż i w poprzek (grawitacja, pochylenie nadwozia)
        if (!this.wPowietrzu) {
            const e = 1.3, rr = this._r || (this._r = {});
            const wys = (dx, dz) => this.podloze(this.x + dx, this.z + dz, rzut(T, this.hint, this.x + dx, this.z + dz, rr, 4, 4));
            const p = klamra((wys(sn * e, cs * e) - wys(-sn * e, -cs * e)) / (2 * e), -0.8, 0.8);
            const l = klamra((wys(cs * 0.8, -sn * 0.8) - wys(-cs * 0.8, sn * 0.8)) / 1.6, -0.8, 0.8);
            this.nachP = p; this.nachL = l;
        }
        return this;
    }

    kolizja() {
        const a = Math.floor(this.x / 8), b = Math.floor(this.z / 8);
        for (let u = a - 1; u <= a + 1; u++) for (let v = b - 1; v <= b + 1; v++) for (const o of this.kosz.get(u * 100003 + v) || []) {
            const dx = this.x - o.x, dz = this.z - o.z, d = Math.hypot(dx, dz), R = o.r + 1.05;
            if (d >= R || this.y > o.y + (o.typ ? 1.4 * o.sk : 5)) continue;
            const nx = dx / (d || 1), nz = dz / (d || 1), vn = this.vx * nx + this.vz * nz;
            this.x = o.x + nx * R; this.z = o.z + nz * R;
            if (vn < 0) {
                this.vx = (this.vx - 1.35 * vn * nx) * 0.75; this.vz = (this.vz - 1.35 * vn * nz) * 0.75;
                this.uderzenie = Math.min(1, -vn / 14); this.obrot *= 0.5;
            }
        }
    }

    pozaTrasa() { return this.r.odl > POZA || this.y < this.r.y - 14; }
}
Auto.prototype.nachP = 0; Auto.prototype.nachL = 0;

// Kierowca testowy (testy tras w Node i tło w menu): jedzie za punktem na osi, zwalnia przed zakrętami.
export class Bot {
    constructor(auto, odwaga = 0.85) {
        this.a = auto; const T = auto.T; this.v = new Float32Array(T.n);
        for (let i = 0; i < T.n; i++) {
            const p = T.dane.pieces[T.P[i]], N = NAWIERZCHNIE[T.K[i]], g = MU * auto.a.grip * (1 - (1 - N.grip) * auto.a.teren);
            const R = p.k === 't' ? [0, 14, 22, 34, 52, 80, 125][p.g] + 1.5 : 1e4;
            this.v[i] = Math.min(90, Math.sqrt(g * R) * odwaga);
            if (p.w === 1 && T.W[i] <= WASKO + 1) this.v[i] *= 0.95;
        }
        for (let i = T.n - 2; i >= 0; i--) {
            const g = Math.min(19, MU * NAWIERZCHNIE[T.K[i]].grip * 1.25) * 0.6;
            this.v[i] = Math.min(this.v[i], Math.sqrt(this.v[i + 1] ** 2 + 2 * g * (T.S[i + 1] - T.S[i])));
        }
    }
    we() {
        const a = this.a, T = a.T, v = Math.hypot(a.vx, a.vz), p = punkt(T, a.r.s + 5 + v * 0.42);
        const kat = q => Math.atan2(Math.sin(q), Math.cos(q)), kier = Math.atan2(p.x - a.x, p.z - a.z);
        const e = kat(kier - a.th - (v > 3 ? kat(Math.atan2(a.vx, a.vz) - a.th) * 0.35 : 0));
        const cel = this.v[Math.min(T.n - 1, a.hint + Math.round(v * 0.12))];
        return { skret: klamra(e * 3.2, -1, 1), gaz: v < cel ? 1 : 0, ham: v > cel + 1.5 ? 1 : 0, reczny: false };
    }
}
