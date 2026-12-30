// Rajd - geometria trasy: klocki -> oś drogi co ~1 m, wysokości, teren, notatki pilota.
// Bez three.js i bez DOM (tego samego używa fizyka, edytor i testy w Node).
//
// Klocek: {k:'s', l:metry} prosta | {k:'t', g:1-6, d:1|-1, a:stopnie} zakręt (d: 1 = lewo, -1 = prawo)
//   wspólne: y = zmiana wysokości (m), m = nawierzchnia a/g/n (asfalt/szuter/śnieg), c = checkpoint na początku klocka,
//   f = 'jump' | 'boost' | 'water' (tylko prosta), b = 1 pochylony zakręt, w = 1 wąsko
// Kierunek th: przód = (sin th, cos th) w osiach (x, z); th rośnie w lewo; lewa strona = (cos th, -sin th).
// UWAGA: promienie, długości i nawierzchnie są też w app/rajd.py (serwer sprawdza przejazdy) - zmieniać w obu miejscach.

export const PROMIENIE = [0, 14, 22, 34, 52, 80, 125];
export const NAWIERZCHNIE = {
    a: { nazwa: 'Asfalt', grip: 1, skret: 8.5, opor: 0 },
    g: { nazwa: 'Szuter', grip: 0.74, skret: 6, opor: 0.35 },
    n: { nazwa: 'Śnieg', grip: 0.5, skret: 4.4, opor: 0.3 },
    t: { nazwa: 'Pobocze', grip: 0.5, skret: 5, opor: 5 },
};
export const SZEROKOSC = 9, WASKO = 6;
export const HOPA = { start: 8, wjazd: 16, wys: 1.4, zjazd: 9 };
export const POZA = 28;            // dalej od osi drogi = wypadnięcie

const klamra = (v, a, b) => Math.max(a, Math.min(b, v));
const gladko = t => { t = klamra(t, 0, 1); return t * t * (3 - 2 * t); };
const rad = d => d * Math.PI / 180;

export function dlugosc(p) { return p.k === 't' ? PROMIENIE[p.g] * rad(p.a) : p.l; }

// pozycja po przejechaniu klocka (do edytora i dopasowania linii)
export function przejdz(poz, p) {
    if (p.k !== 't') return { x: poz.x + Math.sin(poz.th) * p.l, z: poz.z + Math.cos(poz.th) * p.l, th: poz.th };
    const R = PROMIENIE[p.g], th2 = poz.th + p.d * rad(p.a);
    // środek łuku leży po stronie skrętu
    const cx = poz.x + Math.cos(poz.th) * R * p.d, cz = poz.z - Math.sin(poz.th) * R * p.d;
    return { x: cx - Math.cos(th2) * R * p.d, z: cz + Math.sin(th2) * R * p.d, th: th2 };
}

// powtarzalny szum terenu
function los(ix, iz, ziarno) {
    let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(ziarno, 2147483647 ^ 0x5bd1e995);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function szum(x, z, ziarno) {
    const ix = Math.floor(x), iz = Math.floor(z), u = gladko(x - ix), v = gladko(z - iz);
    const a = los(ix, iz, ziarno), b = los(ix + 1, iz, ziarno), c = los(ix, iz + 1, ziarno), d = los(ix + 1, iz + 1, ziarno);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
export function losowe(ziarno) {
    let s = ziarno >>> 0;
    return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function zbuduj(dane) {
    const kl = dane.pieces, N = kl.length;
    const X = [], Z = [], Y = [], TH = [], S = [], W = [], K = [], P = [], B = [];
    const dl = kl.map(dlugosc);
    // nachylenie na łączeniach klocków = średnia sąsiadów, dzięki temu długi podjazd nie jest „schodami”
    const nach = kl.map((p, i) => (p.y || 0) / dl[i]);
    const m = [];
    for (let i = 0; i <= N; i++) {
        const a = nach[i - 1], b = nach[i];
        m[i] = a === undefined || b === undefined || a * b <= 0 ? 0 : 2 * a * b / (a + b);
    }
    let poz = { x: 0, z: 0, th: 0 }, y0 = 0, s0 = 0;
    const start = [], bramki = [];
    kl.forEach((p, i) => {
        const L = dl[i], n = Math.max(2, Math.ceil(L)), y1 = y0 + (p.y || 0);
        start.push({ s: s0, x: poz.x, z: poz.z, th: poz.th, y: y0 });
        if (p.c && i > 0) bramki.push(s0);
        const szer = p.w ? WASKO : SZEROKOSC, wczes = i ? (kl[i - 1].w ? WASKO : SZEROKOSC) : szer;
        for (let j = i ? 1 : 0; j <= n; j++) {
            const t = j / n, u = t * L;
            const q = przejdz(poz, p.k === 't' ? { ...p, a: p.a * t } : { ...p, l: u });
            let y = (2 * t ** 3 - 3 * t * t + 1) * y0 + (t ** 3 - 2 * t * t + t) * L * m[i]
                + (3 * t * t - 2 * t ** 3) * y1 + (t ** 3 - t * t) * L * m[i + 1];
            if (p.f === 'jump') {
                const h = u - HOPA.start;
                if (h > 0 && h <= HOPA.wjazd) y += HOPA.wys * (h / HOPA.wjazd) ** 2;
                else if (h > HOPA.wjazd && h < HOPA.wjazd + HOPA.zjazd) y += HOPA.wys * (1 - gladko((h - HOPA.wjazd) / HOPA.zjazd));
            } else if (p.f === 'water') {
                const h = Math.abs(u - L / 2);
                if (h < 9) y -= 0.45 * (1 + Math.cos(h / 9 * Math.PI)) / 2;
            }
            X.push(q.x); Z.push(q.z); Y.push(y); TH.push(q.th); S.push(s0 + u); K.push(p.m || 'g'); P.push(i);
            W.push(wczes + (szer - wczes) * gladko(u / 10));
            B.push(p.k === 't' && p.b ? p.d * 0.12 * gladko(u / Math.min(25, L / 3)) * gladko((L - u) / Math.min(25, L / 3)) : 0);
        }
        poz = przejdz(poz, p); y0 = y1; s0 += L;
    });
    const T = {
        dane, n: X.length, X, Z, Y, TH, S, W, K, P, B, dl, start, bramki, dlugosc: s0,
        meta: s0 - Math.min(12, s0 * 0.1), startS: Math.min(10, s0 * 0.1), ziarno: dane.seed || 1,
    };
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < T.n; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
    T.zakres = { x0, x1, z0, z1 };
    return T;
}

export function indeks(T, s) {
    let a = 0, b = T.n - 1;
    while (b - a > 1) { const c = (a + b) >> 1; if (T.S[c] <= s) a = c; else b = c; }
    return a;
}

// miejsce na drodze o dystansie s
export function punkt(T, s) {
    s = klamra(s, 0, T.dlugosc);
    const i = Math.min(indeks(T, s), T.n - 2), t = klamra((s - T.S[i]) / (T.S[i + 1] - T.S[i] || 1), 0, 1);
    const l = A => A[i] + (A[i + 1] - A[i]) * t;
    return { i, x: l(T.X), y: l(T.Y), z: l(T.Z), th: l(T.TH), w: l(T.W) };
}

// najbliższy punkt osi w oknie wokół poprzedniego indeksu (skrzyżowania i mosty nie mylą auta z innym kawałkiem trasy)
export function rzut(T, hint, x, z, wyn = {}, wstecz = 30, wprzod = 70) {
    const a = Math.max(0, hint - wstecz), b = Math.min(T.n - 2, hint + wprzod);
    let naj = Infinity, bi = hint;
    for (let i = a; i <= b; i++) {
        const dx = x - T.X[i], dz = z - T.Z[i], d = dx * dx + dz * dz;
        if (d < naj) { naj = d; bi = i; }
    }
    let best = Infinity;
    for (let i = Math.max(0, bi - 1); i <= Math.min(T.n - 2, bi); i++) {
        const ex = T.X[i + 1] - T.X[i], ez = T.Z[i + 1] - T.Z[i], L2 = ex * ex + ez * ez || 1;
        const t = klamra(((x - T.X[i]) * ex + (z - T.Z[i]) * ez) / L2, 0, 1);
        const dx = x - T.X[i] - ex * t, dz = z - T.Z[i] - ez * t, d = dx * dx + dz * dz;
        if (d < best) {
            best = d; wyn.i = i; wyn.t = t;
            wyn.th = T.TH[i] + (T.TH[i + 1] - T.TH[i]) * t;
            wyn.lat = dx * Math.cos(wyn.th) - dz * Math.sin(wyn.th);      // + = po lewej od osi
            wyn.odl = Math.sqrt(d);
            wyn.s = T.S[i] + (T.S[i + 1] - T.S[i]) * t;
            wyn.y = T.Y[i] + (T.Y[i + 1] - T.Y[i]) * t;
            wyn.w = T.W[i] + (T.W[i + 1] - T.W[i]) * t;
            wyn.b = T.B[i] + (T.B[i + 1] - T.B[i]) * t;
        }
    }
    return wyn;
}

// zewnętrzna krawędź pochylonego zakrętu idzie w górę, wewnętrzna zostaje (teren nie musi się obniżać)
export function pochylenie(b, lat, w) {
    if (!b) return 0;
    const u = b > 0 ? w / 2 - lat : lat + w / 2;
    return Math.abs(b) * klamra(u, 0, w);
}

// ---------- teren: siatka wysokości z nasypami i wykopami dopasowanymi do drogi ----------
export function teren(T, maks = 42000) {
    const M = 110, z = T.zakres, W = z.x1 - z.x0 + 2 * M, H = z.z1 - z.z0 + 2 * M;
    const kom = Math.max(4, Math.sqrt(W * H / maks)), nx = Math.ceil(W / kom) + 1, nz = Math.ceil(H / kom) + 1;
    const ox = z.x0 - M, oz = z.z0 - M, h = new Float32Array(nx * nz), blisko = new Float32Array(nx * nz).fill(99);
    const gora = new Float32Array(nx * nz).fill(Infinity), dol = new Float32Array(nx * nz).fill(-Infinity);
    const zasieg = 34, kr = Math.ceil(zasieg / kom);
    for (let i = 0; i < T.n; i += 2) {
        const gx = Math.round((T.X[i] - ox) / kom), gz = Math.round((T.Z[i] - oz) / kom), kraw = T.W[i] / 2 + kom * 0.75 + 0.6;
        // na hopie teren trzyma się drogi bez najazdu - inaczej wzgórek szedłby w bok
        const p = T.dane.pieces[T.P[i]], y = (p.f === 'jump' ? bezHopy(T, i, p) : T.Y[i]) - 0.22;
        for (let a = Math.max(0, gx - kr); a <= Math.min(nx - 1, gx + kr); a++) for (let b = Math.max(0, gz - kr); b <= Math.min(nz - 1, gz + kr); b++) {
            const d = Math.hypot(ox + a * kom - T.X[i], oz + b * kom - T.Z[i]);
            if (d > zasieg) continue;
            const k = b * nx + a, e = Math.max(0, d - kraw);
            if (d < blisko[k]) blisko[k] = d;
            gora[k] = Math.min(gora[k], y + e * 0.55); dol[k] = Math.max(dol[k], y - e * 0.6);
        }
    }
    const rzadkie = [];
    for (let i = 0; i < T.n; i += Math.max(30, Math.ceil(T.n / 70))) rzadkie.push(i);
    const amp = T.dane.env === 'pustynia' ? 9 : 15;
    for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) {
        const x = ox + a * kom, zz = oz + b * kom, k = b * nx + a;
        let sw = 0, sy = 0;
        for (const i of rzadkie) { const q = 1 / (400 + (x - T.X[i]) ** 2 + (zz - T.Z[i]) ** 2); const q2 = q * q; sw += q2; sy += q2 * T.Y[i]; }
        let y = sy / sw - 4 + amp * (szum(x / 90, zz / 90, T.ziarno) - 0.35) + 3 * (szum(x / 22, zz / 22, T.ziarno + 7) - 0.5);
        if (dol[k] > -Infinity) y = Math.min(Math.max(y, dol[k]), gora[k]);
        h[k] = y;
    }
    const G = { kom, nx, nz, ox, oz, h, blisko };
    // wysokość dokładnie jak na trójkątach siatki (auto nie wisi ani nie tonie)
    G.wys = (x, zz) => {
        const u = klamra((x - ox) / kom, 0, nx - 1.001), v = klamra((zz - oz) / kom, 0, nz - 1.001);
        const a = Math.floor(u), b = Math.floor(v), fu = u - a, fv = v - b, k = b * nx + a;
        const h00 = h[k], h10 = h[k + 1], h01 = h[k + nx], h11 = h[k + nx + 1];
        return fu + fv <= 1 ? h00 + (h10 - h00) * fu + (h01 - h00) * fv : h11 + (h01 - h11) * (1 - fu) + (h10 - h11) * (1 - fv);
    };
    return G;
}
function bezHopy(T, i, p) {
    const h = T.S[i] - T.start[T.P[i]].s - HOPA.start;
    if (h <= 0 || h >= HOPA.wjazd + HOPA.zjazd) return T.Y[i];
    return T.Y[i] - HOPA.wys * (h <= HOPA.wjazd ? (h / HOPA.wjazd) ** 2 : 1 - gladko((h - HOPA.wjazd) / HOPA.zjazd));
}

// drzewa i skały poza drogą: [{x, z, y, r, typ, sk}]
export function przeszkody(T, G, ile) {
    const r = losowe(T.ziarno * 7919 + 13), wyn = [], z = T.zakres, M = 80;
    const gest = T.dane.env === 'pustynia' ? 0.35 : 1;
    for (let i = 0; i < ile * 4 && wyn.length < ile * gest; i++) {
        let x, zz;
        if (i % 3) {      // większość przy trasie - tam je widać
            const j = Math.floor(r() * T.n), d = (T.W[j] / 2 + 4 + r() * r() * 40) * (r() < 0.5 ? -1 : 1);
            x = T.X[j] + Math.cos(T.TH[j]) * d; zz = T.Z[j] - Math.sin(T.TH[j]) * d;
        } else { x = z.x0 - M + r() * (z.x1 - z.x0 + 2 * M); zz = z.z0 - M + r() * (z.z1 - z.z0 + 2 * M); }
        const typ = r() < 0.13 ? 1 : 0, sk = 0.75 + r() * 0.75, obrot = r() * 6.28;
        wyn.push({ x, z: zz, y: 0, r: typ ? 0.9 * sk : 0.55, typ, sk, obrot });
    }
    // z dala od każdego kawałka drogi (także innego niż ten, przy którym losowaliśmy)
    const kosz = new Map(), K = 12, klucz = (a, b) => a * 100003 + b;
    for (let i = 0; i < T.n; i += 2) {
        const k = klucz(Math.floor(T.X[i] / K), Math.floor(T.Z[i] / K));
        if (!kosz.has(k)) kosz.set(k, []);
        kosz.get(k).push(i);
    }
    return wyn.filter(o => {
        const a = Math.floor(o.x / K), b = Math.floor(o.z / K);
        for (let u = a - 1; u <= a + 1; u++) for (let v = b - 1; v <= b + 1; v++)
            for (const i of kosz.get(klucz(u, v)) || []) if (Math.hypot(o.x - T.X[i], o.z - T.Z[i]) < T.W[i] / 2 + 3.2) return false;
        o.y = G.wys(o.x, o.z);
        return true;
    });
}

// miejsca, gdzie droga idzie nad/pod sobą za nisko na przejazd (różnica 0,9-5 m)
export function kolizje(T) {
    const kosz = new Map(), K = 10, zle = new Set(), klucz = (a, b) => a * 100003 + b;
    for (let i = 0; i < T.n; i += 3) {
        const a = Math.floor(T.X[i] / K), b = Math.floor(T.Z[i] / K);
        for (let u = a - 1; u <= a + 1; u++) for (let v = b - 1; v <= b + 1; v++) for (const j of kosz.get(klucz(u, v)) || []) {
            if (T.S[i] - T.S[j] < 30) continue;
            const dy = Math.abs(T.Y[i] - T.Y[j]);
            if (Math.hypot(T.X[i] - T.X[j], T.Z[i] - T.Z[j]) < (T.W[i] + T.W[j]) / 2 && dy > 0.9 && dy < 5) { zle.add(T.P[i]); zle.add(T.P[j]); }
        }
        const k = klucz(a, b);
        if (!kosz.has(k)) kosz.set(k, []);
        kosz.get(k).push(i);
    }
    return zle;
}

// ---------- notatki pilota: [{s, slowa:[komendy], g, d, tekst}] ----------
export function notatki(T) {
    const kl = T.dane.pieces, out = [];
    let i = 0, naw = kl[0].m || 'g', wasko = kl[0].w || 0;
    const nazwaG = g => ['nawrót', 'jeden', 'dwa', 'trzy', 'cztery', 'pięć', 'sześć'][g];
    while (i < kl.length) {
        const p = kl[i], s = T.start[i].s, slowa = [];
        let g = null, d = 0, j = i + 1, tekst = '', znak = '';
        if (p.k === 't') {
            // kilka klocków w tę samą stronę = jeden zakręt; zmiana promienia = zaciska / otwiera
            let kat = p.a, ost = p.g, dopisek = '';
            while (j < kl.length && kl[j].k === 't' && kl[j].d === p.d) {
                if (!dopisek && kl[j].g < ost) dopisek = 'zaciska';
                if (!dopisek && kl[j].g > ost) dopisek = 'otwiera';
                ost = kl[j].g; kat += kl[j].a; j++;
            }
            d = p.d; g = p.g <= 1 && kat >= 135 ? 0 : p.g;
            slowa.push((d > 0 ? 'L' : 'P') + g);
            tekst = (d > 0 ? 'Lewy ' : 'Prawy ') + nazwaG(g);
            const dlug = T.start[j - 1].s + T.dl[j - 1] - s;
            if (dopisek) { slowa.push(dopisek); tekst += ', ' + dopisek; }
            else if (g && (kat >= 100 || dlug > 95)) { slowa.push('dlugi'); tekst += ' długi'; }
            else if (g && g < 6 && kat <= 30) { slowa.push('krotki'); tekst += ' krótki'; }
        } else if (p.f) {
            const [k, t, e] = { jump: ['hopa', 'Hopa!', '⤴'], water: ['woda', 'Uwaga, woda!', '≈'], boost: ['turbo', 'Przyspieszacz', '»'] }[p.f];
            slowa.push(k); tekst = t; znak = e;
        }
        for (let q = i; q < j; q++) {      // zmiana nawierzchni i zwężenie w środku zakrętu też trzeba zapowiedzieć
            const m = kl[q].m || 'g';
            if (m !== naw) { slowa.push({ a: 'asfalt', g: 'szuter', n: 'snieg' }[m]); tekst += (tekst ? ', ' : '') + NAWIERZCHNIE[m].nazwa.toLowerCase(); naw = m; }
            if ((kl[q].w || 0) !== wasko) { wasko = kl[q].w || 0; if (wasko) { slowa.push('wasko'); tekst += (tekst ? ', ' : '') + 'wąsko'; } }
        }
        if (p.k === 's' && !p.f && (p.y || 0) / T.dl[i] <= -0.09) { slowa.push('zjazd'); tekst += (tekst ? ', ' : '') + 'ostro w dół'; }
        // odległość do następnego zakrętu
        let prosta = 0, q = j;
        if (p.k === 't') while (q < kl.length && kl[q].k === 's' && !kl[q].f) prosta += T.dl[q++];
        const m = prosta >= 280 ? 300 : prosta >= 180 ? 200 : prosta >= 130 ? 150 : prosta >= 85 ? 100 : prosta >= 45 ? 50 : 0;
        if (m && q < kl.length) { slowa.push('m' + m); tekst += ', ' + m; }
        if (slowa.length) out.push({ s, slowa, g, d, tekst: tekst[0].toUpperCase() + tekst.slice(1), znak });
        i = j;
    }
    out.push({ s: T.meta, slowa: ['do_mety'], g: null, d: 0, tekst: 'Do mety!', znak: '⚑' });
    return out;
}

// ---------- narysowana linia -> klocki (przeszukiwanie wiązką: kilka najlepszych wersji naraz) ----------
export function zLinii(linia, start, opcje = {}) {
    // równe punkty co 5 m, wygładzone (drżenie ręki)
    let pkt = rowno(linia, 5);
    if (pkt.length < 6) return [];
    for (let k = 0; k < 4; k++) pkt = pkt.map((p, i) => i && i < pkt.length - 1
        ? { x: (pkt[i - 1].x + 2 * p.x + pkt[i + 1].x) / 4, z: (pkt[i - 1].z + 2 * p.z + pkt[i + 1].z) / 4 } : p);
    pkt = rowno(pkt, 5);
    const kand = [{ k: 's', l: 20 }, { k: 's', l: 40 }];
    for (const g of [1, 2, 3, 4, 5, 6]) for (const a of g < 3 ? [30, 45, 60, 90] : g < 5 ? [15, 30, 45, 60] : [15, 30]) for (const d of [1, -1]) kand.push({ k: 't', g, d, a });
    const koniec = (pkt.length - 1) * 5;
    let wiazka = [{ poz: start, u: 0, koszt: 0, sr: 0, lista: null, ost: null }], naj = null;
    for (let krok = 0; krok < 400 && wiazka.length; krok++) {
        const nowe = [];
        for (const w of wiazka) for (const p of kand) {
            const L = dlugosc(p), n = Math.max(2, Math.round(L / 6));
            let blad = 0, i0 = Math.floor(w.u / 5), q;
            for (let j = 1; j <= n; j++) {
                q = przejdz(w.poz, p.k === 't' ? { ...p, a: p.a * j / n } : { ...p, l: L * j / n });
                let m = Infinity, mi = i0;
                for (let i = i0; i <= Math.min(pkt.length - 1, i0 + 4); i++) {
                    const d = (q.x - pkt[i].x) ** 2 + (q.z - pkt[i].z) ** 2;
                    if (d < m) { m = d; mi = i; }
                }
                i0 = mi; blad += m;
                if (m > 900) { blad = Infinity; break; }
            }
            if (blad === Infinity || i0 * 5 <= w.u) continue;
            const a = pkt[Math.max(0, i0 - 1)], b = pkt[Math.min(pkt.length - 1, i0 + 1)];
            const dth = Math.atan2(Math.sin(q.th - Math.atan2(b.x - a.x, b.z - a.z)), Math.cos(q.th - Math.atan2(b.x - a.x, b.z - a.z)));
            let kara = 14;      // mniej, prostszych klocków
            if (p.k === 't') kara += (p.g < 3 ? 14 : 4) + (p.a <= 15 ? 12 : 0);
            if (w.ost && w.ost.k === 't' && p.k === 't') kara += w.ost.d !== p.d ? 16 : w.ost.g !== p.g ? 14 : 0;
            const koszt = w.koszt + blad / n * L / 10 + kara;
            nowe.push({ poz: q, u: i0 * 5, koszt, sr: (koszt + dth * dth * 900) / (i0 * 5) * 100, lista: { p, w: w.lista }, ost: p });
        }
        const dalej = nowe.filter(w => w.u < koniec - 12);
        for (const w of nowe) if (w.u >= koniec - 12 && (!naj || w.sr < naj.sr)) naj = w;
        // z każdego odcinka linii zostaje kilka najlepszych - inaczej krótkie klocki wypierałyby długie
        const poU = new Map();
        dalej.sort((a, b) => a.sr - b.sr);
        wiazka = [];
        for (const w of dalej) {
            const c = poU.get(w.u) || 0;
            if (c < 5) { poU.set(w.u, c + 1); wiazka.push(w); }
            if (wiazka.length >= 60) break;
        }
        if (naj && wiazka.length && wiazka[0].u / Math.max(1, krok) < 1) break;
    }
    if (!naj) return [];
    const lista = [];
    for (let e = naj.lista; e; e = e.w) lista.unshift({ ...e.p });
    // sklej proste i łuki o tym samym promieniu; checkpoint co ~300 m
    const wyn = [];
    let odCp = 0;
    for (const p of lista) {
        const o = wyn[wyn.length - 1];
        if (o && o.k === 's' && p.k === 's' && o.l + p.l <= 120) { o.l += p.l; continue; }
        if (o && o.k === 't' && p.k === 't' && o.g === p.g && o.d === p.d && o.a + p.a <= 180) { o.a += p.a; continue; }
        wyn.push(p);
    }
    let zostalo = wyn.reduce((s, p) => s + dlugosc(p), 0);
    for (const p of wyn) {
        if (opcje.m) p.m = opcje.m;
        zostalo -= dlugosc(p);
        if (odCp > 280 && zostalo > 80 && p.k === 's') { p.c = 1; odCp = 0; }
        odCp += dlugosc(p);
    }
    return wyn;
}
function rowno(l, krok) {
    if (l.length < 2) return l;
    const out = [{ x: l[0].x, z: l[0].z }];
    let zap = krok;
    for (let i = 1; i < l.length; i++) {
        let ax = l[i - 1].x, az = l[i - 1].z;
        const bx = l[i].x, bz = l[i].z;
        let d = Math.hypot(bx - ax, bz - az);
        while (d >= zap) {
            const t = zap / d; ax += (bx - ax) * t; az += (bz - az) * t;
            out.push({ x: ax, z: az }); d -= zap; zap = krok;
        }
        zap -= d;
    }
    return out;
}
