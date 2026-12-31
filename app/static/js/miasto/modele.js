// Hlyw City - modele z klocków: sklejanie geometrii, auta, ludzie, tekstury elewacji i szyldów.
import * as THREE from 'three';
import { AUTA } from './sim.js';

export const plotno = (w, h, rys) => { const c = document.createElement('canvas'); c.width = w; c.height = h; rys(c.getContext('2d'), w, h); return c; };
export function tekstura(c, powt = true) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (powt) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

// zbiera ściany do jednej geometrii (pozycja, normalna, kolor, uv)
export class Skladak {
    constructor() { this.p = []; this.n = []; this.k = []; this.u = []; this.c = new THREE.Color(); }
    // czworokąt a,b,c,d przeciwnie do wskazówek zegara, uv = [u0,v0,u1,v1]
    czwor(a, b, c, d, kolor = '#fff', uv = [0, 0, 1, 1]) {
        const x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l); this.c.set(kolor);
        const U = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]], V = [a, b, c, d]; for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...V[i]); this.n.push(...n); this.k.push(this.c.r, this.c.g, this.c.b); this.u.push(...U[i]); }
    }
    // ostrosłup ścięty: dół w×l na wysokości y0, góra wg×lg na y1, góra przesunięta o pz
    klin(x, z, w, l, wg, lg, y0, y1, kolor, pz = 0, th = 0) {
        const s = Math.sin(th), c = Math.cos(th), P = (a, b, y) => [x + a * c + b * s, y, z - a * s + b * c], d = [[-w / 2, l / 2], [w / 2, l / 2], [w / 2, -l / 2], [-w / 2, -l / 2]], g = [[-wg / 2, lg / 2 + pz], [wg / 2, lg / 2 + pz], [wg / 2, -lg / 2 + pz], [-wg / 2, -lg / 2 + pz]];
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.czwor(P(...d[i], y0), P(...d[j], y0), P(...g[j], y1), P(...g[i], y1), kolor); }
        this.czwor(P(...g[0], y1), P(...g[1], y1), P(...g[2], y1), P(...g[3], y1), kolor); this.czwor(P(...d[3], y0), P(...d[2], y0), P(...d[1], y0), P(...d[0], y0), kolor);
    }
    pudlo(x, y, z, w, h, d, kolor, th = 0) { this.klin(x, z, w, d, w, d, y - h / 2, y + h / 2, kolor, 0, th); }
    plaska(x, z, w, d, y, kolor, sk = 0) { this.czwor([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], kolor, sk ? [(x - w / 2) / sk, (z + d / 2) / sk, (x + w / 2) / sk, (z - d / 2) / sk] : undefined); }
    // płaski wielokąt z dziurami, pierścienie [[x, z], ...]; sk = metry na jedną płytkę tekstury
    wielokat(pier, y, kolor, sk = 0) {
        const V = pier.map(r => r.map(p => new THREE.Vector2(p[0], p[1]))), w = pier.flat(), t = THREE.ShapeUtils.triangulateShape(V[0], V.slice(1)); this.c.set(kolor);
        for (const [a, b, c] of t) { const A = w[a], B = w[b], C = w[c], g = (B[1] - A[1]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[1] - A[1]) > 0; for (const p of g ? [A, B, C] : [A, C, B]) { this.p.push(p[0], y, p[1]); this.n.push(0, 1, 0); this.k.push(this.c.r, this.c.g, this.c.b); this.u.push(sk ? p[0] / sk : 0, sk ? p[1] / sk : 0); } }
    }
    // prostokąt na ziemi obrócony o th: dl wzdłuż kierunku, sz w poprzek
    pas(x, z, dl, sz, th, y, kolor, sk = 0) { const s = Math.sin(th), c = Math.cos(th), P = (u, b) => [x + s * u + c * b, y, z + c * u - s * b]; this.czwor(P(-dl / 2, -sz / 2), P(dl / 2, -sz / 2), P(dl / 2, sz / 2), P(-dl / 2, sz / 2), kolor, sk ? [0, 0, dl / sk, sz / sk] : undefined); }
    get puste() { return !this.p.length; }
    geo() { const g = new THREE.BufferGeometry(); for (const [n, a, i] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.k, 3], ['uv', this.u, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, i)); return g; }
    siatka(mat, cien = true, rzuca = true) { const m = new THREE.Mesh(this.geo(), mat); m.receiveShadow = cien; m.castShadow = rzuca; return m; }
}

// ---------- elewacje: 8 × 8 okien po 3 m ----------
export function elewacja(styl, r) {
    const W = 512, k = 64, okna = []; const mapa = plotno(W, W, (g) => {
        g.fillStyle = '#fff'; g.fillRect(0, 0, W, W);
        if (styl === 'magazyn') { for (let x = 0; x < W; x += 16) { g.fillStyle = x % 32 ? '#d6d6d6' : '#f4f4f4'; g.fillRect(x, 0, 16, W); } for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(110,70,40,${.05 + r() * .12})`; g.fillRect(r() * W, r() * W, 6 + r() * 14, 40 + r() * 120); } return; }
        for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${r() * .05})`; g.fillRect(r() * W, r() * W, 3, 3); }
        for (let y = 0; y < 8; y++) {
            if (styl === 'blok') { g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(0, y * k, W, 2); }
            if (styl === 'kamienica') { g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(0, y * k + 58, W, 5); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, y * k + 63, W, 1); }
            for (let x = 0; x < 8; x++) {
                const X = x * k, Y = y * k, sz = '#26323f', o = styl === 'szklo' ? [2, 3, 60, 58] : styl === 'biuro' ? [0, 16, 64, 30] : styl === 'sklep' ? [3, 8, 58, 50] : styl === 'kamienica' ? [19, 11, 26, 42] : styl === 'kosciol' ? [23, 2, 18, 60] : styl === 'dom' ? [18, 18, 28, 26] : x % 4 === 1 ? [6, 14, 52, 34] : [14, 15, 36, 28];
                if (styl === 'dom' && (y * 3 + x) % 2 || styl === 'kosciol' && (x % 2 || y % 4 > 1)) continue; if (styl === 'trybuna') continue; if (styl === 'blok') { g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(X, Y, 1, k); }
                if (styl === 'kamienica') { g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(o[0] + X - 4, o[1] + Y - 5, o[2] + 8, o[3] + 8); }
                g.fillStyle = '#f1f1f1'; if (styl !== 'szklo') g.fillRect(X + o[0] - 1, Y + o[1] - 1, o[2] + 2, o[3] + 2); const gr = g.createLinearGradient(X, Y + o[1], X + 30, Y + o[1] + o[3]); gr.addColorStop(0, styl === 'szklo' ? '#a9c9e2' : '#51677c'); gr.addColorStop(1, sz); g.fillStyle = gr; g.fillRect(X + o[0], Y + o[1], o[2], o[3]);
                if (styl !== 'szklo' && styl !== 'biuro') { g.fillStyle = '#e9e9e9'; g.fillRect(X + o[0] + o[2] / 2 - 1, Y + o[1], 2, o[3]); }
                if (styl === 'blok' && x % 4 === 1) { g.fillStyle = 'rgba(70,80,95,.9)'; g.fillRect(X + 3, Y + 44, 58, 17); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(X + 3, Y + 44, 58, 2); }
                okna.push([X + o[0], Y + o[1], o[2], styl === 'blok' && x % 4 === 1 ? 29 : o[3]]);
            }
        }
    });
    const swiatlo = plotno(W, W, g => { g.fillStyle = '#000'; g.fillRect(0, 0, W, W); const kol = styl === 'szklo' || styl === 'biuro' ? ['#cfe4ff', '#fff0c8', '#bcd4ff'] : ['#ffd27a', '#ffb95a', '#ffe2a8', '#9fc4ff']; for (const o of okna) if (r() < (styl === 'sklep' ? .95 : .4)) { g.globalAlpha = .45 + r() * .55; g.fillStyle = kol[Math.floor(r() * kol.length)]; g.fillRect(...o); } });
    return { map: tekstura(mapa), swiatlo: tekstura(swiatlo) };
}

// atlas szyldów: napis -> [v0, v1]
export function szyldy(lista) {
    const u = [...new Map(lista.map(s => [s.napis + s.tlo, s])).values()], H = 64, w = Math.max(1, u.length), c = plotno(512, H * w, g => u.forEach((s, i) => { const y = i * H; g.fillStyle = s.tlo; g.fillRect(0, y, 512, H); g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 4; g.strokeRect(5, y + 5, 502, H - 10); g.fillStyle = s.kolor; g.font = '900 40px "Barlow", "Arial Black", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.napis, 256, y + H / 2 + 2, 480); }));
    const gdzie = {}; u.forEach((s, i) => { gdzie[s.napis + s.tlo] = [1 - (i + 1) / w, 1 - i / w]; }); return { map: tekstura(c, false), gdzie };
}

// ---------- auta ----------
//              y dołu, wys. karoserii, kabina: [środek z, dół dł., góra dł., wys.], przesunięcie góry, promień koła, osie
const KSZTALT = {
    maluch: { y: .26, h: .5, kab: [-.12, 2.05, 1.2, .52], pz: -.08, kolo: .27, os: 1.02 }, polonik: { y: .28, h: .52, kab: [-.3, 2.5, 1.5, .52], pz: -.12, kolo: .31, os: 1.35 },
    pasek: { y: .26, h: .55, kab: [-.28, 2.7, 1.6, .5], pz: -.1, kolo: .33, os: 1.45 }, suv: { y: .36, h: .68, kab: [-.3, 3.1, 2.3, .62], pz: -.15, kolo: .4, os: 1.45 },
    sport: { y: .2, h: .46, kab: [-.3, 2.3, 1, .4], pz: -.15, kolo: .34, os: 1.35 }, blaszak: { y: .32, h: .75, kab: [-.35, 4.7, 4.2, 1.1], pz: -.22, kolo: .36, os: 1.75, van: true },
    taxi: { y: .26, h: .55, kab: [-.28, 2.7, 1.6, .5], pz: -.1, kolo: .33, os: 1.45 }, policja: { y: .26, h: .55, kab: [-.28, 2.7, 1.6, .5], pz: -.1, kolo: .33, os: 1.45 },
};
export function modelAuta(typ) {
    const d = AUTA[typ], k = KSZTALT[typ], lak = new Skladak(), re = new Skladak(), sw = new Skladak(), w = d.sz, l = d.dl, g = k.y + k.h, [kz, kd, kg, kh] = k.kab;
    // karoseria: szeroki pas, wyżej lekko węższa; maska niżej niż tył w aucie sportowym
    lak.klin(0, 0, w * .96, l * .97, w, l, k.y, k.y + k.h * .55, '#fff'); lak.klin(0, 0, w, l, w * .93, l * .95, k.y + k.h * .55, g, '#fff');
    if (k.van) { lak.klin(0, kz - .25, w * .95, kd - .6, w * .9, kg - .3, g, g + kh, '#fff'); re.klin(0, kz + kd / 2 - .35, w * .9, .7, w * .82, .2, g, g + kh * .75, '#18212b', -.2); }
    else { re.klin(0, kz, w * .88, kd, w * .74, kg, g, g + kh, '#18212b', k.pz); lak.klin(0, kz + k.pz, w * .76, kg + .06, w * .72, kg - .06, g + kh - .03, g + kh + .04, '#fff'); for (const s of [-1, 1]) lak.pudlo(s * w * .405, g + kh * .48, kz + k.pz * .6, .05, kh, .09, '#fff'); }
    re.pudlo(0, k.y + .1, l / 2, w * .94, .18, .12, '#23262b'); re.pudlo(0, k.y + .1, -l / 2, w * .94, .18, .12, '#23262b'); re.pudlo(0, k.y + .02, 0, w * .9, .1, l * .9, '#111');
    for (const s of [-1, 1]) { re.pudlo(s * (w / 2 + .07), g + .1, kz + kd / 2 - .55, .16, .12, .1, '#23262b'); for (const z of [-k.os, k.os]) re.pudlo(s * (w / 2 - .02), k.y + .12, z, .08, .34, k.kolo * 2.3, '#0d0d0f'); sw.pudlo(s * w * .34, k.y + k.h * .58, l / 2, .34, .14, .05, '#fff6d8'); sw.pudlo(s * w * .36, k.y + k.h * .62, -l / 2, .3, .13, .05, '#d31616'); }
    re.pudlo(0, k.y + .3, -l / 2 - .01, .5, .12, .03, '#e8e8e8'); re.pudlo(0, k.y + .24, l / 2 + .01, .5, .12, .03, '#e8e8e8');
    if (typ === 'sport') { lak.pudlo(0, g + .26, -l / 2 + .25, w * .92, .05, .34, '#fff'); for (const s of [-1, 1]) re.pudlo(s * .6, g + .12, -l / 2 + .25, .06, .26, .2, '#111'); re.pudlo(0, g + .005, .1, .26, .02, l * .94, '#1b1c20'); }
    if (typ === 'suv') for (const s of [-1, 1]) re.pudlo(s * w * .34, g + kh + .08, kz + k.pz, .05, .05, kg, '#2a2d33');
    if (typ === 'taxi') { re.pudlo(0, g + kh + .14, kz, .7, .2, .26, '#ffcc00'); for (const s of [-1, 1]) for (let i = -7; i < 7; i++) re.pudlo(s * (w / 2 + .005), k.y + .36 + (i & 1) * .08, i * .26, .02, .08, .26, '#ffcc00'); }
    if (typ === 'policja') { for (const s of [-1, 1]) { re.pudlo(s * (w / 2 + .006), k.y + .33, 0, .02, .2, l * .9, '#1f4fd8'); } re.pudlo(0, g + .012, l / 2 - .7, w * .6, .02, .5, '#1f4fd8'); re.pudlo(0, g + kh + .07, kz + k.pz, w * .66, .07, .3, '#15171c'); }
    return { lak: lak.geo(), re: re.geo(), sw: sw.geo(), k, kogutY: g + kh + .16, kogutZ: kz + k.pz };
}

// ---------- ludzie: jedna siatka na część ciała dla wszystkich ----------
export class Ludzie {
    constructor(scena, ile, cien) {
        const g = (w, h, d, y) => new THREE.BoxGeometry(w, h, d).translate(0, y, 0), mat = () => new THREE.MeshLambertMaterial({ color: '#fff' }); this.ile = ile;
        this.cz = { tors: g(.46, .58, .25, .29), biodra: g(.4, .18, .24, 0), glowa: new THREE.SphereGeometry(.155, 10, 8).scale(1, 1.15, 1), wlosy: new THREE.SphereGeometry(.172, 10, 6, 0, 6.3, 0, 1.75).scale(1, 1.1, 1.05), reka: g(.12, .56, .14, -.26), dlon: g(.11, .12, .12, -.58), noga: g(.17, .78, .19, -.38), but: g(.17, .1, .3, -.8).translate(0, 0, .05) };
        this.m = {}; for (const k in this.cz) { const n = ['reka', 'dlon', 'noga', 'but'].includes(k) ? ile * 2 : ile, m = this.m[k] = new THREE.InstancedMesh(this.cz[k], mat(), n); m.frustumCulled = false; m.castShadow = cien; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color('#fff')); scena.add(m); }
        this.B = new THREE.Matrix4(); this.L = new THREE.Matrix4(); this.R = new THREE.Matrix4(); this.E = new THREE.Euler(0, 0, 0, 'YXZ'); this.K = new THREE.Color();
    }
    start() { this.n = 0; }
    czesc(k, i, x, y, z, rx, kolor, rz = 0) { this.E.set(rx, 0, rz); this.L.makeRotationFromEuler(this.E).setPosition(x, y, z); this.R.multiplyMatrices(this.B, this.L); this.m[k].setMatrixAt(i, this.R); this.m[k].setColorAt(i, this.K.set(kolor)); }
    // o: {x,y,z,th,faza,v,lezy,cios,skok,kolory:[koszulka, spodnie, skóra, włosy]}
    dodaj(o) {
        const i = this.n; if (i >= this.ile) return; this.n++; const lez = o.lezy > .5 ? 1 : (o.lezy || 0) * 2, bieg = Math.min(1, o.v / 6), am = Math.min(1, o.v / 1.6) * (.45 + bieg * .55), s = Math.sin(o.faza * (o.v > 3.4 ? 1.25 : 1.9)) * am, [ko, sp, sk, wl] = o.kolory, pod = Math.abs(Math.cos(o.faza * (o.v > 3.4 ? 1.25 : 1.9))) * am * .05;
        this.E.set(-lez * 1.5 + bieg * .14, o.th, 0); this.B.makeRotationFromEuler(this.E).setPosition(o.x, o.y + .06 + pod + lez * .18, o.z);
        this.czesc('tors', i, 0, .92, 0, 0, ko); this.czesc('biodra', i, 0, .88, 0, 0, sp); this.czesc('glowa', i, 0, 1.68, .01, 0, sk); this.czesc('wlosy', i, 0, 1.7, -.012, -.12, wl);
        for (const b of [0, 1]) { const zn = b ? 1 : -1, j = i * 2 + b, bok = lez ? zn * .9 : zn * .06, r = o.cios > 0 && b ? -1.5 : o.skok ? -.9 : s * zn * (1 + bieg * .3), n = o.skok ? zn * .5 : -s * zn; this.czesc('reka', j, zn * .283, 1.45, 0, r, ko, bok); this.czesc('dlon', j, zn * .283, 1.45, 0, r, sk, bok); this.czesc('noga', j, zn * .11, .86, 0, n, sp, lez * zn * .15); this.czesc('but', j, zn * .11, .86, 0, n, '#1a1a1d', lez * zn * .15); }
    }
    koniec() { for (const k in this.m) { const m = this.m[k]; m.count = ['reka', 'dlon', 'noga', 'but'].includes(k) ? this.n * 2 : this.n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
}
