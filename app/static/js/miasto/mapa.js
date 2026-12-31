// Hlyw City - plan miasta: śródmieście Rybnika (rybnik.js z OpenStreetMap), przeszkody, rzeka i siatka ulic. Bez DOM i three.js (działa też w Node).
// Układ: x rośnie na zachód, z na północ, metry od okolic Rynku. Miejsca podaje się jako (na wschód, na północ).
import D from './rybnik.js';

export function losowe(z) { let a = z >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const klamra = (v, a, b) => v < a ? a : v > b ? b : v, kat = a => Math.atan2(Math.sin(a), Math.cos(a));
const hyp = Math.hypot, [X0, X1, Z0, Z1] = D.granice;
export const GRANICE = { x0: X0, x1: X1, z0: Z0, z1: Z1 }, RZ = 5.5;      // RZ = pół szerokości Nacyny
const JEDNO = 1, PIESZA = 2, GLOWNA = 4, BEZ_RUCHU = 8;
const pary = (t, k = 10) => { const w = []; for (let i = 0; i < t.length; i += 2) w.push([t[i] / k, t[i + 1] / k]); return w; };

// miejsca, do których odwołują się gra i misje
const LAKIERNIA = [-160, 190], KOMENDA = [-5, -790], SZPITAL = [0, -455];
const OKOLICE = [['Rynek', -30, 30, 60], ['Plac Wolności', 118, 15, 60], ['Bazylika św. Antoniego', 515, 279, 75], ['Focus Park', 62, -110, 75], ['Rybnik Plaza', -323, 103, 95], ['Dworzec PKP', 341, -699, 80], ['Teatr Ziemi Rybnickiej', 243, -2, 60], ['Okrąglak', 303, 132, 45], ['Dworzec autobusowy', -626, 669, 90], ['Kampus', -240, 350, 110], ['Targowisko Miejskie', -237, -347, 110], ['Sąd na Zamku', -138, -285, 55], ['Juliusz', 66, -479, 80], ['Plac Jana Pawła II', 435, 263, 50], ['Rondo Gliwickie', 266, 730, 50], ['Smolna', -560, -330, 260], ['Osiedle Dworek', -700, 200, 200], ['Rudzkie Przedmieście', -200, 620, 190], ['Osiedle Sławików', 560, 560, 260]];

let gotowa = null; export const mapa = () => gotowa || (gotowa = zbuduj());

function zbuduj() {
    const M = { gr: GRANICE, domy: [], przeszkody: [], kola: [], D, ulice: D.ulice };
    const bryla = (p, h, wiecej) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } if (s < 0) p.reverse(); const xs = p.map(q => q[0]), zs = p.map(q => q[1]), o = { p, h, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), pole: Math.abs(s) / 2, ...wiecej }; M.przeszkody.push(o); return o; };
    for (const [h, st, k, p, zn] of D.domy) M.domy.push(bryla(pary(p), h / 10, { styl: D.style[st], kolor: D.kolory[k], zn }));
    M.stawy = D.stawy.map(p => bryla(pary(p), .5, { staw: true }));
    // barierki mostów i zapory na końcach ulic = cienkie ścianki
    const listwa = (a, b, g, h, w) => { const l = hyp(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * g, nz = (b[0] - a[0]) / l * g; return bryla([[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]], h, w); };
    M.bariery = D.bariery.map(b => { const [p, q] = pary(b); listwa(p, q, .15, 1.1); return [p, q]; });
    M.zapory = D.zapory.map(([x, z, th, w]) => { x /= 10; z /= 10; th /= 100; w = w / 20 + 1; const c = Math.cos(th), s = Math.sin(th), P = [x - s * 2 + c * w, z - c * 2 - s * w], Q = [x - s * 2 - c * w, z - c * 2 + s * w]; listwa(P, Q, .25, 1.1); return [P, Q]; });
    const trojki = t => { const w = []; for (let i = 0; i < t.length; i += 3) w.push([t[i] / 10, t[i + 1] / 10, t[i + 2]]); return w; };
    M.drzewa = trojki(D.drzewa).map(([x, z, rodz], i) => ({ x, z, rodz, sk: .8 + i * 7 % 10 * .05, o: i * 2.4 % 6.28 })); M.lampy = trojki(D.lampy).map(([x, z, th], i) => ({ x, z, th: th / 100, i }));
    M.rampy = D.rampy.map(([x, z, th, sz, dl, h]) => ({ x: x / 10, z: z / 10, th: th / 100, sz: sz / 10, dl: dl / 10, h: h / 10 })); M.miejsca = D.miejsca.map(([x, z, th]) => [x / 10, z / 10, th / 100]); M.puszki = D.puszki.map(([x, z]) => ({ x: x / 10, z: z / 10 })); M.skoki = D.skoki.map(([x, z, th]) => [x / 10, z / 10, th / 100]);

    // szybkie szukanie przeszkód w pobliżu
    const K = 14, klucz = (a, b) => (a + 200) * 1009 + b + 200, kosz = new Map(), PUSTO = { p: [], k: [], r: [], o: [], b: [] }, k0 = v => Math.floor(v / K);
    const wstaw = (o, na, x0, z0, x1, z1) => { for (let a = k0(x0); a <= k0(x1); a++) for (let b = k0(z0); b <= k0(z1); b++) { const k = klucz(a, b); let l = kosz.get(k); if (!l) kosz.set(k, l = { p: [], k: [], r: [], o: [], b: [] }); l[na].push(o); } };
    for (const p of M.przeszkody) { wstaw(p, 'p', p.x0 - 4, p.z0 - 4, p.x1 + 4, p.z1 + 4); wstaw(p, 'b', p.x0, p.z0, p.x1, p.z1); }
    for (const d of M.drzewa) M.kola.push({ x: d.x, z: d.z, r: .35, h: 5 }); for (const l of M.lampy) M.kola.push({ x: l.x, z: l.z, r: .2, h: 6, lampa: l });
    M.kola.push({ x: 30, z: 35, r: 3.6, h: 1 });      // fontanna na Rynku
    if ([11, 0].includes(new Date().getMonth())) { M.choinka = { x: 26, z: 14 }; M.kola.push({ x: 26, z: 14, r: 1.6, h: 11 }); }      // choinka na Rynku w grudniu i styczniu
    M.kola.push({ x: -139, z: 22, r: 1.2, h: 2 });    // świnia Ryjek
    for (const k of M.kola) wstaw(k, 'k', k.x - 4, k.z - 4, k.x + 4, k.z + 4);
    M.obok = (x, z) => kosz.get(klucz(k0(x), k0(z))) || PUSTO;

    M.wolneS = (x, z, r) => !M.obok(x, z).p.some(p => { const s = styk(p, x, z); return s && s[4] < r; });

    // ---------- siatka ulic ----------
    M.wezly = pary(D.wezly).map(([x, z]) => ({ x, z, s: [], e: [], r: 0, sw: false })); M.odcinki = [];
    for (let i = 0; i < D.odcinki.length; i += 5) {
        const [a, b, w, fl, ul] = D.odcinki.slice(i, i + 5), A = M.wezly[a], B = M.wezly[b], l = hyp(B.x - A.x, B.z - A.z); if (l < .05) continue; const o = { a, b, w: w / 10, fl, ul, l, dx: (B.x - A.x) / l, dz: (B.z - A.z) / l }; M.odcinki.push(o);
        A.s.push(b); B.s.push(a); A.e.push({ b, w: o.w, fl, ul, l, dx: o.dx, dz: o.dz, wolno: !(fl & (PIESZA | BEZ_RUCHU)), pod: false }); B.e.push({ b: a, w: o.w, fl, ul, l, dx: -o.dx, dz: -o.dz, wolno: !(fl & (PIESZA | BEZ_RUCHU | JEDNO)), pod: !!(fl & JEDNO) });
        wstaw(o, 'o', Math.min(A.x, B.x) - 14, Math.min(A.z, B.z) - 14, Math.max(A.x, B.x) + 14, Math.max(A.z, B.z) + 14);
    }
    for (const w of M.wezly) if (w.s.length > 2) w.r = Math.max(...w.e.map(e => e.w)) / 2 + 1.5;
    // ruch uliczny omija ślepe ulice (nie miałby jak zawrócić)
    for (let zmiana = true; zmiana;) { zmiana = false; M.wezly.forEach((w, i) => { const do_ = w.e.filter(e => e.wolno), z = w.s.filter(q => M.wezly[q].e.some(e => e.b === i && e.wolno)); if (!do_.length && !z.length) return; if (!do_.length || !z.length || do_.length === 1 && z.length === 1 && do_[0].b === z[0]) { for (const e of w.e) e.wolno = false; for (const q of w.s) for (const e of M.wezly[q].e) if (e.b === i) e.wolno = false; zmiana = true; } }); }
    for (const o of M.odcinki) if (o.fl & PIESZA) { const A = M.wezly[o.a]; for (let u = 1; u < o.l; u += 1.5) if (!M.wolneS(A.x + o.dx * u, A.z + o.dz * u, 1.1)) { for (const w of [M.wezly[o.a], M.wezly[o.b]]) for (const e of w.e) if (e.ul === o.ul && e.l === o.l) e.waska = true; break; } }      // za wąskie dla auta
    for (const i of D.swiatla) for (const w of M.wezly) if (w.s.length > 2 && hyp(w.x - M.wezly[i].x, w.z - M.wezly[i].z) < 22) w.sw = true;
    M.maszty = []; M.wezly.forEach((w, i) => { if (w.sw) for (const q of w.s) { const e = M.wezly[q].e.find(k => k.b === i); if (e.wolno && e.l > 12 && !M.wezly[q].sw) M.maszty.push({ x: w.x - e.dx * w.r - e.dz * (e.w / 2 + .9), z: w.z - e.dz * w.r + e.dx * (e.w / 2 + .9), th: Math.atan2(-e.dx, -e.dz), o: Math.abs(e.dx) > Math.abs(e.dz) ? 'x' : 'z' }); } });
    M.najblizszy = (x, z) => { let n = 0, m = 1e9; const W = M.wezly; for (let i = 0; i < W.length; i++) { const d = (W[i].x - x) ** 2 + (W[i].z - z) ** 2; if (d < m) { m = d; n = i; } } return n; };
    M.wZasiegu = (x, z, r0, r1) => { const w = []; for (let i = 0; i < M.wezly.length; i++) { const d = hyp(M.wezly[i].x - x, M.wezly[i].z - z); if (d > r0 && d < r1) w.push(i); } return w; };
    // najkrótsza droga (Dijkstra na kopcu); deptakiem i pod prąd się da, ale niechętnie
    M.droga = (a, b) => {
        const W = M.wezly, kos = new Float32Array(W.length).fill(1e9), p = new Int16Array(W.length).fill(-1), q = [[0, a]]; kos[a] = 0; p[a] = a;
        while (q.length) {
            const [d, u] = q[0], o = q.pop(); if (q.length) { let i = 0; for (;;) { let j = i * 2 + 1; if (j >= q.length) break; if (j + 1 < q.length && q[j + 1][0] < q[j][0]) j++; if (q[j][0] >= o[0]) break; q[i] = q[j]; i = j; } q[i] = o; }
            if (u === b) break; if (d > kos[u] + 1e-3) continue;
            for (const e of W[u].e) { const n = d + e.l * (e.pod ? 3 : 1) * (e.waska ? 30 : e.fl & PIESZA ? 1.6 : 1) * (e.fl & GLOWNA ? .85 : 1); if (n < kos[e.b] - 1e-3) { kos[e.b] = n; p[e.b] = u; let i = q.length; const el = [n, e.b]; q.push(el); while (i) { const j = (i - 1) >> 1; if (q[j][0] <= n) break; q[i] = q[j]; i = j; } q[i] = el; } }
        }
        const w = [b]; if (p[b] < 0) return w; while (w[0] !== a) w.unshift(p[w[0]]); return w;
    };
    M.dlugosc = (x, z, x2, z2) => { const t = M.droga(M.najblizszy(x, z), M.najblizszy(x2, z2)), W = M.wezly; let s = hyp(W[t[0]].x - x, W[t[0]].z - z) + hyp(W[t[t.length - 1]].x - x2, W[t[t.length - 1]].z - z2); for (let i = 1; i < t.length; i++) s += hyp(W[t[i]].x - W[t[i - 1]].x, W[t[i]].z - W[t[i - 1]].z); return s; };

    // ---------- Nacyna ----------
    const R = pary(D.rzeka); M.rzeka = R; M.brzegi = D.brzegi.map(b => pary(b));
    for (let i = 1; i < R.length; i++) { const [a, b] = [R[i - 1], R[i]]; wstaw([...a, ...b], 'r', Math.min(a[0], b[0]) - 9, Math.min(a[1], b[1]) - 9, Math.max(a[0], b[0]) + 9, Math.max(a[1], b[1]) + 9); }
    const odl = (x, z, x0, z0, x1, z1) => { const dx = x1 - x0, dz = z1 - z0, t = klamra(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1), 0, 1); return hyp(x - x0 - dx * t, z - z0 - dz * t); };
    M.odlOdcinka = (o, x, z) => { const A = M.wezly[o.a], B = M.wezly[o.b]; return odl(x, z, A.x, A.z, B.x, B.z); };
    M.naUlicy = (x, z, zapas = 0) => { let n = null, m = 1e9; for (const o of M.obok(x, z).o) { const d = M.odlOdcinka(o, x, z) - o.w / 2; if (d < zapas && d < m) { m = d; n = o; } } return n; };
    M.woda = (x, z, zapas = 0) => { const l = M.obok(x, z).r; if (!l.length || !l.some(r => odl(x, z, ...r) < RZ + zapas)) return false; return !M.naUlicy(x, z, 2.4); };
    // czy między punktami jest rzeka bez mostu na tej linii
    M.zaWoda = (x0, z0, x1, z1) => { for (let i = 1; i < R.length; i++) { const [a, b] = R[i - 1], [c, d] = R[i], ex = c - a, ez = d - b, fx = x1 - x0, fz = z1 - z0, w = fx * ez - fz * ex; if (Math.abs(w) < 1e-6) continue; const t = ((a - x0) * ez - (b - z0) * ex) / w, u = ((a - x0) * fz - (b - z0) * fx) / w; if (t >= 0 && t <= 1 && u >= 0 && u <= 1 && !M.naUlicy(x0 + fx * t, z0 + fz * t, 1)) return true; } return false; };

    // ---------- promień przeciw budynkom: 0-1 = miejsce pierwszego trafienia, 1 = wolne ----------
    let znak = 0;
    M.promien = (x0, y0, z0, x1, y1, z1, minH = 0) => {
        const dx = x1 - x0, dz = z1 - z0, n = Math.max(1, Math.ceil(hyp(dx, dz) / 6)); let t = 1; znak++;
        for (let i = 0; i <= n; i++) for (const p of M.obok(x0 + dx * i / n, z0 + dz * i / n).b) {
            if (p.znak === znak || p.h < minH) continue; p.znak = znak; const q = p.p;
            for (let j = 0; j < q.length; j++) { const a = q[j], b = q[(j + 1) % q.length], ex = b[0] - a[0], ez = b[1] - a[1], w = dx * ez - dz * ex; if (Math.abs(w) < 1e-9) continue; const u = ((a[0] - x0) * ez - (a[1] - z0) * ex) / w, v = ((a[0] - x0) * dz - (a[1] - z0) * dx) / w; if (u >= 0 && u < t && v >= 0 && v <= 1 && y0 + (y1 - y0) * u < p.h) t = u; }
        }
        return t;
    };

    // ---------- miejsca: (na wschód, na północ) -> punkt przy najbliższej ulicy ----------
    M.wolne = (x, z, r) => { const b = M.obok(x, z); return !M.woda(x, z, r) && !b.p.some(p => { const s = styk(p, x, z); return s && s[4] < r; }) && !b.k.some(k => hyp(k.x - x, k.z - z) < k.r + r * .7); };
    // co: 'chodnik' = przy krawężniku, 'jezdnia' = środek prawego pasa
    M.przy = (e, n, co = 'jezdnia') => {
        const x = -e, z = n, kand = []; for (const o of M.odcinki) { const A = M.wezly[o.a], u = klamra((x - A.x) * o.dx + (z - A.z) * o.dz, 0, o.l), d = hyp(A.x + o.dx * u - x, A.z + o.dz * u - z); if (d < 90) for (const q of [0, -8, 8, -16, 16]) if (u + q >= 0 && u + q <= o.l) kand.push([d + Math.abs(q) + (o.fl & PIESZA ? 6 : 0), o, u + q]); } kand.sort((a, b) => a[0] - b[0]);
        for (const [, o, u] of kand) { const A = M.wezly[o.a], bok = (x - A.x) * -o.dz + (z - A.z) * o.dx > 0 || o.fl & JEDNO ? 1 : -1, w = co === 'chodnik' ? o.w / 2 + 1.5 : o.fl & (PIESZA | JEDNO) ? 0 : o.w / 4, p = [A.x + o.dx * u - o.dz * w * bok, A.z + o.dz * u + o.dx * w * bok]; if (M.wolne(p[0], p[1], co === 'chodnik' ? .8 : 1.6)) return Object.assign(p, { th: Math.atan2(o.dx * bok, o.dz * bok) }); }
        return Object.assign([x, z], { th: 0 });
    };
    M.parking = (e, n) => M.miejsca.reduce((a, b) => hyp(b[0] + e, b[1] - n) < hyp(a[0] + e, a[1] - n) ? b : a);
    // ściana budynku od strony ulicy: środek, kierunek na zewnątrz, szerokość
    M.fasada = (e, n) => { const x = -e, z = n, d = M.domy.reduce((a, b) => { const o = q => { const s = styk(q, x, z, 1e9); return s ? s[4] : 1e9; }; return o(b) < o(a) ? b : a; }); let naj = null, m = 1e9; d.p.forEach((a, i) => { const b = d.p[(i + 1) % d.p.length], l = hyp(b[0] - a[0], b[1] - a[1]); if (l < 5) return; const nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l, sx = (a[0] + b[0]) / 2, sz = (a[1] + b[1]) / 2; let o = 60; for (const k of M.odcinki) o = Math.min(o, M.odlOdcinka(k, sx + nx * 6, sz + nz * 6)); if (o - l * .6 < m) { m = o - l * .6; naj = { x: sx + nx * .2, z: sz + nz * .2, th: Math.atan2(nx, nz), l, h: d.h, d }; } }); return naj; };

    M.lak = (p => ({ x: p[0], z: p[1], th: p.th || 0 }))(M.przy(...LAKIERNIA)); M.komenda = M.przy(...KOMENDA, 'chodnik'); M.szpital = M.przy(...SZPITAL, 'chodnik');
    M.gdzie = (x, z) => { const o = M.naUlicy(x, z, 3); if (o && M.ulice[o.ul]) { const n = M.ulice[o.ul]; return /^(Rynek|Plac|Rondo|Pasaż|Mały|Targowisko|Saint)/.test(n) ? n : 'ul. ' + n; } let naj = 'Śródmieście', m = 1; for (const [n, e, p, r] of OKOLICE) { const d = hyp(x + e, z - p) / r; if (d < m) { m = d; naj = n; } } return naj; };
    return M;
}

// najbliższy punkt obrysu: [x, z, normalna x, normalna z, odległość]; w środku odległość ujemna; null = dalej niż zasięg
export function styk(o, x, z, zasieg = 4) {
    if (x < o.x0 - zasieg || x > o.x1 + zasieg || z < o.z0 - zasieg || z > o.z1 + zasieg) return null;
    const p = o.p; let m = 1e18, cx = 0, cz = 0, nx = 0, nz = 0, w = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [ax, az] = p[j], [bx, bz] = p[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; if (az > z !== bz > z && x < dx * (z - az) / dz + ax) w = !w;
        const t = klamra(((x - ax) * dx + (z - az) * dz) / (l2 || 1), 0, 1), qx = ax + dx * t, qz = az + dz * t, d = (x - qx) ** 2 + (z - qz) ** 2; if (d < m) { m = d; cx = qx; cz = qz; const l = Math.sqrt(l2) || 1; nx = dz / l; nz = -dx / l; }
    }
    const d = Math.sqrt(m); if (w) return [cx, cz, nx, nz, -d]; return d > zasieg ? null : d > 1e-4 ? [cx, cz, (x - cx) / d, (z - cz) / d, d] : [cx, cz, nx, nz, d];
}
export const wRzece = (x, z, zapas = 0) => mapa().woda(x, z, zapas);
// wysokość gruntu; rampy to kliny rosnące w kierunku th
export function grunt(M, x, z) {
    for (const p of M.rampy) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx) > 8 || Math.abs(dz) > 8) continue; const s = Math.sin(p.th), c = Math.cos(p.th), u = dx * s + dz * c, b = dx * c - dz * s; if (Math.abs(u) <= p.dl / 2 && Math.abs(b) <= p.sz / 2) return (u / p.dl + .5) * p.h; }
    return M.woda(x, z) ? -6 : 0;
}
// czy linia między punktami jest wolna od budynków
export const widac = (M, x0, z0, x1, z1) => M.promien(x0, 1.5, z0, x1, 1.5, z1, 3) >= 1;
