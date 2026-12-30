// Rajd - świat 3D: droga, teren, drzewa, bramki, tabliczki, kibice, światło i pogoda.
import * as THREE from 'three';
import { losowe, punkt, pochylenie, HOPA } from './trasa.js';
import { sprzataj } from './auta3d.js';

const SRODOWISKO = {
    las: { ziemia: ['#4c7a34', '#6b9444', '#3c6430'], skarpa: '#7a6244', drzewa: ['#2e6b34', '#3d7f3a', '#24572c'], pien: '#5b4230', skala: '#8b8d8c' },
    jesien: { ziemia: ['#8a8339', '#a39245', '#6f7434'], skarpa: '#7d5f3c', drzewa: ['#d9722b', '#e0a52c', '#b8432a', '#8f9a35'], pien: '#4d3828', skala: '#8a8580' },
    zima: { ziemia: ['#e9eff6', '#f8fbff', '#d6e1ec'], skarpa: '#aab4bd', drzewa: ['#3e6455', '#55786a', '#d9e6ee'], pien: '#4b3b30', skala: '#9aa5b0' },
    pustynia: { ziemia: ['#d9ac6a', '#e6c081', '#c78f52'], skarpa: '#b8753f', drzewa: ['#4f8a4a', '#5f9950'], pien: '#5f9950', skala: '#b5653a' },
};
const PORA = {
    dzien: { niebo: ['#3f8fdc', '#cfe6f7'], slonce: '#fff4dc', sila: 3, otocz: 2.6, kier: [-55, 85, -50], mgla: [180, 620] },
    zachod: { niebo: ['#33407e', '#ff9d5c'], slonce: '#ffb070', sila: 3.4, otocz: 2.7, kier: [-90, 42, 28], mgla: [150, 560] },
    noc: { niebo: ['#04060f', '#1b2542'], slonce: '#8fa8e8', sila: .9, otocz: 1.1, kier: [40, 80, -50], mgla: [70, 330] },
};

function plotno(w, h, rys) { const c = document.createElement('canvas'); c.width = w; c.height = h; rys(c.getContext('2d'), w, h); return c; }
function tekstura(c, powt) {
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (powt) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
}
function ziarno(g, w, h, ile, kolory, r) { for (let i = 0; i < ile; i++) { g.fillStyle = kolory[i % kolory.length]; const s = 1 + r() * 2.2; g.fillRect(r() * w, r() * h, s, s); } }

function teksturaDrogi(m, r) {
    return tekstura(plotno(256, 256, (g, w, h) => {
        if (m === 'a') {
            g.fillStyle = '#45474c'; g.fillRect(0, 0, w, h); ziarno(g, w, h, 5000, ['#3b3d42', '#51545a', '#494b50'], r);
            g.fillStyle = 'rgba(20,20,22,.22)'; g.fillRect(56, 0, 34, h); g.fillRect(166, 0, 34, h);
            g.fillStyle = '#f0f0ea'; g.fillRect(8, 0, 7, h); g.fillRect(w - 15, 0, 7, h); g.fillRect(w / 2 - 3, 0, 6, h / 2);
        } else {
            const [t, k, sl] = m === 'g' ? ['#a08058', ['#8a6c48', '#b69468', '#947551', '#c2a47a'], 'rgba(92,68,42,.35)']
                : ['#cfdce8', ['#bccddc', '#e6eff7', '#c5d4e1', '#f4f9fd'], 'rgba(120,145,170,.4)'];
            g.fillStyle = t; g.fillRect(0, 0, w, h); ziarno(g, w, h, 7000, k, r);
            g.fillStyle = sl; g.fillRect(54, 0, 38, h); g.fillRect(164, 0, 38, h);
            const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, sl); q.addColorStop(.09, 'rgba(0,0,0,0)'); q.addColorStop(.91, 'rgba(0,0,0,0)'); q.addColorStop(1, sl);
            g.fillStyle = q; g.fillRect(0, 0, w, h);
        }
    }), true);
}

// łączenie prostych brył w jedną geometrię z kolorami (drzewo, kibic...)
function zlep(czesci) {
    const poz = [], nor = [], kol = [];
    for (const [geo, kolor] of czesci) {
        const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(kolor);
        g.computeVertexNormals();
        poz.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
        for (let i = 0; i < g.attributes.position.count; i++) kol.push(c.r, c.g, c.b);
        geo.dispose(); g.dispose();
    }
    const w = new THREE.BufferGeometry();
    w.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3));
    w.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    w.setAttribute('color', new THREE.Float32BufferAttribute(kol, 3));
    return w;
}

export class Swiat {
    constructor(T, G, przeszkody, jakosc = 2) {
        this.T = T; this.G = G; this.jakosc = jakosc; this.czas = 0;
        const E = this.E = SRODOWISKO[T.dane.env] || SRODOWISKO.las, D = this.D = PORA[T.dane.time] || PORA.dzien;
        this.noc = T.dane.time === 'noc';
        const sc = this.scena = new THREE.Scene(), r = losowe(T.ziarno + 5);
        this.r = r;
        sc.fog = new THREE.Fog(D.niebo[1], ...D.mgla);
        // niebo: kopuła z gradientem jedzie razem z kamerą
        this.niebo = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), new THREE.ShaderMaterial({
            side: THREE.BackSide, depthWrite: false, fog: false,
            uniforms: { a: { value: new THREE.Color(D.niebo[0]) }, b: { value: new THREE.Color(D.niebo[1]) }, s: { value: new THREE.Vector3(...D.kier).normalize() }, c: { value: new THREE.Color(D.slonce) }, n: { value: this.noc ? 1 : 0 } },
            vertexShader: 'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
            fragmentShader: `varying vec3 p; uniform vec3 a,b,s,c; uniform float n;
                float h(vec3 q){ return fract(sin(dot(q,vec3(12.9898,78.233,37.719)))*43758.5453); }
                void main(){ vec3 d=normalize(p); vec3 k=mix(b,a,smoothstep(-.02,.5,d.y)); float q=max(dot(d,s),0.);
                k+=c*(pow(q,${this.noc ? '1500.' : '700.'})*1.4+pow(q,9.)*.22*(1.-n*.7)); if(n>.5&&d.y>.04){ vec3 g=floor(d*170.); if(h(g)>.9965) k+=vec3(.75); }
                gl_FragColor=vec4(k,1.);
#include <colorspace_fragment>
                }`,
        }));
        this.niebo.renderOrder = -1; this.niebo.frustumCulled = false; sc.add(this.niebo);
        sc.add(new THREE.HemisphereLight(D.niebo[0], E.ziemia[0], D.otocz), new THREE.AmbientLight('#ffffff', this.noc ? .3 : .75));
        const sl = this.slonce = new THREE.DirectionalLight(D.slonce, D.sila);
        sl.castShadow = jakosc > 0; sl.shadow.mapSize.setScalar(jakosc > 1 ? 2048 : 1024);
        Object.assign(sl.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 10, far: 260 });
        sl.shadow.bias = -.0006; sl.shadow.normalBias = .04;
        sc.add(sl, sl.target);
        this.ruchome = [];
        this.zrobTeren(); this.zrobDroge(); this.zrobDrzewa(przeszkody); this.zrobBramki(); this.zrobDodatki();
    }

    zrobTeren() {
        const { G, E, T } = this, geo = new THREE.BufferGeometry(), n = G.nx * G.nz;
        const poz = new Float32Array(n * 3), kol = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = new Uint32Array((G.nx - 1) * (G.nz - 1) * 6);
        const K = E.ziemia.map(c => new THREE.Color(c)), sk = new THREE.Color(E.skarpa), c = new THREE.Color();
        for (let b = 0; b < G.nz; b++) for (let a = 0; a < G.nx; a++) {
            const k = b * G.nx + a, x = G.ox + a * G.kom, z = G.oz + b * G.kom;
            poz.set([x, G.h[k], z], k * 3); uv.set([x / 9, z / 9], k * 2);
            const dx = (G.h[Math.min(k + 1, n - 1)] - G.h[Math.max(0, k - 1)]) / (2 * G.kom), dz = (G.h[Math.min(k + G.nx, n - 1)] - G.h[Math.max(0, k - G.nx)]) / (2 * G.kom);
            const v = (Math.sin(x * .05 + 1.3 * Math.sin(z * .031)) + Math.cos(z * .043)) / 4 + .5;
            c.copy(K[0]).lerp(v > .5 ? K[1] : K[2], Math.abs(v - .5) * 1.6);
            c.lerp(sk, Math.min(1, Math.max(0, Math.hypot(dx, dz) - .32) * 2.6));
            c.toArray(kol, k * 3);
        }
        let i = 0;
        for (let b = 0; b < G.nz - 1; b++) for (let a = 0; a < G.nx - 1; a++) { const k = b * G.nx + a; idx.set([k, k + G.nx, k + 1, k + 1, k + G.nx, k + G.nx + 1], i); i += 6; }
        geo.setAttribute('position', new THREE.BufferAttribute(poz, 3)); geo.setAttribute('color', new THREE.BufferAttribute(kol, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals();
        const map = tekstura(plotno(128, 128, (g, w, h) => { g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, w, h); ziarno(g, w, h, 2600, ['#cfcfcf', '#ffffff', '#d9d9d9', '#bdbdbd'], this.r); }), true);
        const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, map })); m.receiveShadow = true;
        this.scena.add(m);
    }

    // punkt na drodze: dystans i odsunięcie od osi (+ = lewo)
    pkt(i, lat, dy = 0) {
        const T = this.T, w = T.W[i];
        return [T.X[i] + Math.cos(T.TH[i]) * lat, T.Y[i] + pochylenie(T.B[i], Math.max(-w / 2, Math.min(w / 2, lat)), w) + dy, T.Z[i] - Math.sin(T.TH[i]) * lat];
    }
    // pas na drodze między indeksami; szer(i) = [lewy brzeg, prawy brzeg]
    pas(i0, i1, szer, dy, mat, dlTex, cien = true) {
        const poz = [], uv = [], idx = [];
        for (let i = i0; i <= i1; i++) {
            const [l, p] = szer(i);
            for (let j = 0; j <= 2; j++) { poz.push(...this.pkt(i, l + (p - l) * j / 2, dy)); uv.push(j / 2, (this.T.S[i] - this.T.S[i0]) / dlTex); }
            if (i < i1) { const k = (i - i0) * 3; for (const j of [0, 1]) idx.push(k + j, k + j + 1, k + j + 3, k + j + 1, k + j + 4, k + j + 3); }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
        const m = new THREE.Mesh(g, mat); m.receiveShadow = cien; this.scena.add(m);
        return m;
    }

    zrobDroge() {
        const T = this.T, mat = {}, pol = i => [T.W[i] / 2, -T.W[i] / 2];
        const nal = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
        for (let a = 0; a < T.n - 1;) {
            let b = a; while (b < T.n - 1 && T.K[b + 1] === T.K[a] && b - a < 160) b++;
            b = Math.min(T.n - 1, Math.max(b, a + 1) + (T.K[b + 1] !== undefined && T.K[b + 1] !== T.K[a] ? 1 : 0));
            const k = T.K[a];
            mat[k] = mat[k] || new THREE.MeshStandardMaterial({ map: teksturaDrogi(k, this.r), roughness: k === 'n' ? .55 : .95, side: THREE.DoubleSide });
            // długość tekstury 8 m - początek kawałka musi trafić w jej wielokrotność
            const m = this.pas(a, b, pol, 0, mat[k], 8), uv = m.geometry.attributes.uv;
            for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) + (T.S[a] / 8) % 1);
            a = b;
        }
        // boki nasypu / mostu
        const poz = [], idx = [];
        for (let i = 0; i < T.n; i++) for (const s of [1, -1]) { poz.push(...this.pkt(i, s * T.W[i] / 2, 0), ...this.pkt(i, s * T.W[i] / 2, -.9)); }
        for (let i = 0; i < T.n - 1; i++) { const k = i * 4, n = k + 4; idx.push(k, k + 1, n, n, k + 1, n + 1, k + 2, n + 2, k + 3, n + 2, n + 3, k + 3, k + 1, k + 3, n + 1, n + 1, k + 3, n + 3); }
        const bok = new THREE.BufferGeometry(); bok.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3)); bok.setIndex(idx); bok.computeVertexNormals();
        this.scena.add(new THREE.Mesh(bok, new THREE.MeshLambertMaterial({ color: this.E.skarpa, side: THREE.DoubleSide })));
        // filary mostów i barierki
        const fil = [], bar = [];
        for (let i = 0; i < T.n; i += 2) {
            const d = T.Y[i] - this.G.wys(T.X[i], T.Z[i]);
            if (d < 2.4) continue;
            if (i % 14 === 0 && this.G.wys(T.X[i], T.Z[i]) < T.Y[i] - 2.4 && !this.drogaPod(i)) fil.push([i, d]);
            for (const s of [1, -1]) bar.push([i, s]);
        }
        const M = new THREE.Matrix4(), q = new THREE.Quaternion(), O = new THREE.Vector3(0, 1, 0);
        if (fil.length) {
            const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 1, 1.4), new THREE.MeshLambertMaterial({ color: '#8d9094' }), fil.length);
            fil.forEach(([i, d], j) => im.setMatrixAt(j, M.compose(new THREE.Vector3(T.X[i], T.Y[i] - d / 2 - .6, T.Z[i]), q.setFromAxisAngle(O, T.TH[i]), new THREE.Vector3(1, d + .6, 1))));
            im.castShadow = true; this.scena.add(im);
        }
        if (bar.length) {     // niskie, tylko do orientacji - z mostu można spaść
            const im = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, .3, .9), new THREE.MeshLambertMaterial({ color: '#e5322d' }), bar.length);
            bar.forEach(([i, s], j) => im.setMatrixAt(j, M.compose(new THREE.Vector3(...this.pkt(i, s * (T.W[i] / 2 - .08), .15)), q.setFromAxisAngle(O, T.TH[i]), new THREE.Vector3(1, 1, 1))));
            this.scena.add(im);
        }
        // przyspieszacze, woda, znaki na hopach
        let tTurbo, tHopa;
        T.dane.pieces.forEach((p, n) => {
            if (!p.f) return;
            const zn = d => { let i = 0; while (i < T.n - 1 && T.S[i] < T.start[n].s + d) i++; return i; };
            if (p.f === 'boost') {
                tTurbo = tTurbo || new THREE.MeshBasicMaterial({ transparent: true, ...nal, side: THREE.DoubleSide, map: tekstura(plotno(128, 128, (g, w, h) => {
                    g.fillStyle = '#7a1500'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffcc00'; g.lineWidth = 18; g.lineJoin = 'miter';
                    for (const y of [40, 104]) { g.beginPath(); g.moveTo(14, y + 26); g.lineTo(w / 2, y - 22); g.lineTo(w - 14, y + 26); g.stroke(); }
                }), true) });
                this.turboMap = tTurbo.map;
                this.pas(zn(4), zn(26), i => [T.W[i] / 2 - 1.2, -T.W[i] / 2 + 1.2], .035, tTurbo, 5, false);
            } else if (p.f === 'jump') {
                tHopa = tHopa || new THREE.MeshStandardMaterial({ ...nal, side: THREE.DoubleSide, map: tekstura(plotno(128, 64, (g, w, h) => {
                    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#e5322d' : '#fff'; g.fillRect(i * w / 8, 0, w / 8, h); }
                }), true) });
                this.pas(zn(HOPA.start + HOPA.wjazd - 1.6), zn(HOPA.start + HOPA.wjazd), pol, .03, tHopa, 2);
            } else {
                const s = punkt(T, T.start[n].s + p.l / 2), w = new THREE.Mesh(new THREE.PlaneGeometry(s.w + 5, 15), new THREE.MeshStandardMaterial({ color: '#3f86ad', transparent: true, opacity: .72, roughness: .08, metalness: .5 }));
                w.rotation.set(-Math.PI / 2, 0, s.th, 'YXZ'); w.rotation.order = 'YXZ'; w.rotation.set(-Math.PI / 2, s.th, 0);
                w.position.set(s.x, s.y + .27, s.z); this.scena.add(w);
            }
        });
    }
    drogaPod(i) {
        const T = this.T;
        for (let j = 0; j < T.n; j += 3) if (Math.abs(T.S[j] - T.S[i]) > 25 && T.Y[j] < T.Y[i] - 1 && Math.hypot(T.X[j] - T.X[i], T.Z[j] - T.Z[i]) < T.W[j] / 2 + 1.6) return true;
        return false;
    }

    zrobDrzewa(P) {
        const E = this.E, env = this.T.dane.env, lis = env === 'jesien', kaktus = env === 'pustynia', M = new THREE.Matrix4(), q = new THREE.Quaternion(), O = new THREE.Vector3(0, 1, 0);
        const odm = E.drzewa.map((k, i) => {
            const cz = [], st = (g, x, y, z) => (g.translate(x, y, z), g);
            if (kaktus) {
                cz.push([st(new THREE.CylinderGeometry(.28, .33, 3.2, 7), 0, 1.5, 0), k], [st(new THREE.CylinderGeometry(.17, .17, 1.2, 6), .72, 2.1, 0), k], [st(new THREE.BoxGeometry(.7, .26, .26), .42, 1.6, 0), k]);
                if (i) cz.push([st(new THREE.CylinderGeometry(.16, .16, .9, 6), -.65, 1.6, 0), k], [st(new THREE.BoxGeometry(.6, .24, .24), -.38, 1.25, 0), k]);
            } else if (lis) {
                cz.push([st(new THREE.CylinderGeometry(.16, .26, 2.4, 6), 0, 1.1, 0), E.pien], [st(new THREE.IcosahedronGeometry(1.7, 0), 0, 3.6, 0), k], [st(new THREE.IcosahedronGeometry(1.15, 0), .9, 2.9, .5), k], [st(new THREE.IcosahedronGeometry(1.1, 0), -.7, 4.3, -.4), k]);
            } else {
                cz.push([st(new THREE.CylinderGeometry(.16, .24, 1.6, 6), 0, .7, 0), E.pien]);
                [[1.75, 2.5, 2.3], [1.35, 2.2, 3.7], [.9, 1.9, 5]].forEach(([a, h, y], j) => cz.push([st(new THREE.ConeGeometry(a, h, 7), 0, y, 0), env === 'zima' && j ? '#eef4f9' : k]));
            }
            return zlep(cz);
        });
        const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
        const drz = P.filter(o => !o.typ), sk = P.filter(o => o.typ);
        odm.forEach((g, i) => {
            const moje = drz.filter((_, j) => j % odm.length === i);
            // osobne kawałki trasy = to, co poza kadrem, nie jest rysowane
            moje.sort((a, b) => Math.floor(a.x / 220) - Math.floor(b.x / 220) || a.z - b.z);
            for (let a = 0; a < moje.length; a += 60) {
                const cz = moje.slice(a, a + 60), im = new THREE.InstancedMesh(g, mat, cz.length);
                cz.forEach((o, j) => im.setMatrixAt(j, M.compose(new THREE.Vector3(o.x, o.y - .15, o.z), q.setFromAxisAngle(O, o.obrot), new THREE.Vector3(o.sk, o.sk * (.85 + (o.obrot % 1) * .4), o.sk))));
                im.castShadow = this.jakosc > 0; im.computeBoundingSphere(); this.scena.add(im);
            }
        });
        if (sk.length) {
            const g = new THREE.IcosahedronGeometry(1, 0), im = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: E.skala, flatShading: true }), sk.length);
            sk.forEach((o, j) => im.setMatrixAt(j, M.compose(new THREE.Vector3(o.x, o.y + .2 * o.sk, o.z), q.setFromAxisAngle(O, o.obrot), new THREE.Vector3(1.05 * o.sk, .95 * o.sk, .95 * o.sk))));
            im.castShadow = this.jakosc > 0; this.scena.add(im);
        }
    }

    zrobBramki() {
        const T = this.T;
        const bramka = (s, napis, kolor, szach) => {
            const p = punkt(T, s), g = new THREE.Group(), sz = p.w + 2.4, mat = new THREE.MeshStandardMaterial({ color: kolor, roughness: .6 });
            const slup = new THREE.CylinderGeometry(.22, .28, 6.4, 10);
            for (const x of [-1, 1]) { const m = new THREE.Mesh(slup, mat); m.position.set(x * sz / 2, 2.2, 0); m.castShadow = true; g.add(m); }
            const map = tekstura(plotno(1024, 128, (c, w, h) => {
                c.fillStyle = kolor; c.fillRect(0, 0, w, h);
                if (szach) for (let i = 0; i < 64; i++) for (const y of [0, 1, 6, 7]) { c.fillStyle = (i + y) % 2 ? '#fff' : '#111'; c.fillRect(i * 16, y * 16, 16, 16); }
                c.fillStyle = szach ? '#fff' : '#111'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 ${szach ? 58 : 84}px Arial Black, Arial`; c.fillText(napis, w / 2, h / 2 + 3);
            }));
            const b = new THREE.Mesh(new THREE.BoxGeometry(sz + .5, 1.25, .3), [mat, mat, mat, mat, 0, 0].map((m, i) => m || new THREE.MeshStandardMaterial({ map, roughness: .7, emissive: '#fff', emissiveMap: map, emissiveIntensity: this.noc ? .55 : .12 })));
            b.position.y = 5.2; b.castShadow = true; g.add(b);
            g.position.set(p.x, p.y, p.z); g.rotation.y = p.th; this.scena.add(g);
            return g;
        };
        bramka(T.startS + 3, 'HLYW RALLY  •  START', '#1a1a1f', true);
        this.bramki = T.bramki.map((s, i) => bramka(s, `CHECKPOINT ${i + 1}`, '#ffcc00'));
        bramka(T.meta, 'HLYW RALLY  •  META', '#b3140f', true);
    }

    zrobDodatki() {
        const T = this.T, M = new THREE.Matrix4(), q = new THREE.Quaternion(), O = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(1, 1, 1);
        const wolne = (i, lat) => {      // czy obok nie biegnie inny kawałek drogi
            const [x, , z] = this.pkt(i, lat);
            for (let j = 0; j < T.n; j += 3) if (Math.abs(j - i) > 25 && Math.hypot(T.X[j] - x, T.Z[j] - z) < T.W[j] / 2 + 1.5) return false;
            return [x, this.G.wys(x, z), z];
        };
        // tabliczki ze strzałkami na zewnętrznej ciasnych zakrętów
        const tab = { 1: [], '-1': [] };
        T.dane.pieces.forEach((p, n) => {
            if (p.k !== 't' || p.g > 4) return;
            for (let i = 0; i < T.n; i++) if (T.P[i] === n && Math.round(T.S[i] - T.start[n].s) % 9 === 4) {
                const w = wolne(i, -p.d * (T.W[i] / 2 + 2.2));
                if (w) tab[p.d].push([w, T.TH[i] + p.d * .35]);
            }
        });
        for (const d of [1, -1]) if (tab[d].length) {
            const map = tekstura(plotno(128, 64, (g, w, h) => {
                g.fillStyle = '#e5322d'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 13;
                for (const x of [18, 58, 98]) { g.beginPath(); const a = d > 0 ? 22 : 0; g.moveTo(x + a, 6); g.lineTo(x + 22 - a, 32); g.lineTo(x + a, 58); g.stroke(); }
            }));
            // auto widzi tylną ścianę (-z), a tam oś u idzie w drugą stronę - dlatego obrót o 180°
            const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.3, 1.15), new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, emissive: '#fff', emissiveMap: map, emissiveIntensity: this.noc ? .4 : .1 }), tab[d].length);
            tab[d].forEach(([w, th], j) => im.setMatrixAt(j, M.compose(new THREE.Vector3(w[0], w[1] + 1.15, w[2]), q.setFromAxisAngle(O, th + Math.PI), V)));
            this.scena.add(im);
        }
        // słupki przy drodze - dają poczucie prędkości
        const slp = [];
        for (let i = 12; i < T.n; i += 22) for (const s of [1, -1]) { const w = wolne(i, s * (T.W[i] / 2 + 1)); if (w) slp.push(w); }
        const sl = new THREE.InstancedMesh(zlep([[new THREE.CylinderGeometry(.06, .06, 1, 5).translate(0, .45, 0), '#f5f5f5'], [new THREE.CylinderGeometry(.065, .065, .22, 5).translate(0, .78, 0), '#e5322d']]), new THREE.MeshLambertMaterial({ vertexColors: true }), slp.length);
        slp.forEach((w, j) => sl.setMatrixAt(j, M.compose(new THREE.Vector3(...w), q.identity(), V))); this.scena.add(sl);
        // kibice przy hopach, starcie i mecie
        const kib = [], tlum = (s, ile) => {
            for (let k = 0; k < ile; k++) {
                const i = Math.max(0, Math.min(T.n - 1, punkt(T, s + (this.r() - .5) * 34).i)), w = wolne(i, (this.r() < .5 ? 1 : -1) * (T.W[i] / 2 + 3.4 + this.r() * 4));
                if (w && T.Y[i] - w[1] < 2) kib.push([w, T.TH[i] + this.r() * 6]);
            }
        };
        tlum(T.startS + 6, 26); tlum(T.meta - 6, 40);
        T.dane.pieces.forEach((p, n) => { if (p.f === 'jump') tlum(T.start[n].s + 40, 22); });
        const kolory = ['#e5322d', '#ffcc00', '#5ab0f2', '#6fd26f', '#ffffff', '#ff7ad9'];
        for (const f of [0, 1]) {
            const cz = kib.filter((_, i) => i % 2 === f); if (!cz.length) continue;
            const im = new THREE.InstancedMesh(zlep([[new THREE.BoxGeometry(.46, .75, .28).translate(0, 1.1, 0), '#ffffff'], [new THREE.BoxGeometry(.4, .75, .26).translate(0, .37, 0), '#30343c'], [new THREE.SphereGeometry(.17, 7, 6).translate(0, 1.66, 0), '#e2b08c'],
                [new THREE.BoxGeometry(.1, .6, .1).translate(.3, 1.6, 0), '#ffffff'], [new THREE.BoxGeometry(.1, .6, .1).translate(-.3, 1.6, 0), '#ffffff']]), new THREE.MeshLambertMaterial({ vertexColors: true }), cz.length);
            cz.forEach(([w, th], j) => { im.setMatrixAt(j, M.compose(new THREE.Vector3(...w), q.setFromAxisAngle(O, th), V)); im.setColorAt(j, new THREE.Color(kolory[Math.floor(this.r() * kolory.length)])); });
            im.castShadow = this.jakosc > 1; this.scena.add(im); this.ruchome.push([im, f * 2.2]);
        }
    }

    odswiez(dt, x, y, z, kamera) {
        this.czas += dt;
        const k = this.D.kier; this.slonce.target.position.set(x, y, z); this.slonce.position.set(x + k[0], y + k[1], z + k[2]);
        this.niebo.position.copy(kamera.position);
        if (this.turboMap) this.turboMap.offset.y = -this.czas * 1.8 % 1;
        for (const [m, f] of this.ruchome) m.position.y = Math.abs(Math.sin(this.czas * 5 + f)) * .22;
    }
    usun() { sprzataj(this.scena); this.scena.clear(); }
}

// ---------- kurz, śnieg spod kół, dym, chlapanie ----------
export class Czastki {
    constructor(scena, ile = 260) {
        this.n = ile; this.i = 0; this.zyj = new Float32Array(ile); this.v = new Float32Array(ile * 3); this.czas = new Float32Array(ile).fill(1);
        const g = this.g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ile * 3), 3)); g.setAttribute('kolor', new THREE.BufferAttribute(new Float32Array(ile * 3), 3)); g.setAttribute('wa', new THREE.BufferAttribute(new Float32Array(ile * 2), 2));
        this.mat = new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, uniforms: { sk: { value: 600 } },
            vertexShader: 'attribute vec3 kolor; attribute vec2 wa; varying vec3 k; varying float a; uniform float sk; void main(){ k=kolor; a=wa.y; vec4 p=modelViewMatrix*vec4(position,1.); gl_PointSize=min(220.,wa.x*sk/max(.5,-p.z)); gl_Position=projectionMatrix*p; }',
            fragmentShader: 'varying vec3 k; varying float a; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(k,a*smoothstep(1.,.1,d));\n#include <colorspace_fragment>\n}',
        });
        this.ob = new THREE.Points(g, this.mat); this.ob.frustumCulled = false; scena.add(this.ob);
    }
    dodaj(x, y, z, vx, vy, vz, kolor, czas, sila = .5) {
        const i = this.i = (this.i + 1) % this.n, A = this.g.attributes;
        A.position.setXYZ(i, x, y, z); A.kolor.setXYZ(i, kolor.r, kolor.g, kolor.b); this.v.set([vx, vy, vz], i * 3);
        this.zyj[i] = this.czas[i] = czas; A.wa.setXY(i, .5, sila); this.sila = this.sila || new Float32Array(this.n); this.sila[i] = sila;
        A.kolor.needsUpdate = true;
    }
    krok(dt, wysPx) {
        const A = this.g.attributes; this.mat.uniforms.sk.value = wysPx * .8;
        for (let i = 0; i < this.n; i++) {
            if (this.zyj[i] <= 0) { if (A.wa.getY(i)) A.wa.setY(i, 0); continue; }
            this.zyj[i] -= dt;
            const t = 1 - this.zyj[i] / this.czas[i];
            A.position.setXYZ(i, A.position.getX(i) + this.v[i * 3] * dt, A.position.getY(i) + this.v[i * 3 + 1] * dt, A.position.getZ(i) + this.v[i * 3 + 2] * dt);
            for (let j = 0; j < 3; j++) this.v[i * 3 + j] *= 1 - dt * 1.8;
            A.wa.setXY(i, .5 + t * 2.4, Math.max(0, this.sila[i] * (1 - t)));
        }
        A.position.needsUpdate = A.wa.needsUpdate = true;
    }
    czysc() { this.zyj.fill(0); }
}

// ślady opon - jeden bufor w kółko
export class Slady {
    constructor(scena, ile = 700) {
        this.n = ile; this.i = 0; this.ost = [null, null];
        const g = this.g = new THREE.BufferGeometry(), idx = [];
        for (let i = 0; i < ile; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ile * 12), 3)); g.setIndex(idx);
        this.ob = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#0c0a08', transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
        this.ob.frustumCulled = false; scena.add(this.ob);
    }
    dodaj(kolo, x, y, z, th) {
        const c = Math.cos(th) * .11, s = Math.sin(th) * .11, n = [x + c, y, z - s, x - c, y, z + s], o = this.ost[kolo];
        if (o && Math.hypot(o[0] - n[0], o[2] - n[2]) < .5) return;
        if (o && Math.hypot(o[0] - n[0], o[2] - n[2]) < 3) { this.g.attributes.position.array.set([...o, ...n], this.i * 12); this.i = (this.i + 1) % this.n; this.g.attributes.position.needsUpdate = true; }
        this.ost[kolo] = n;
    }
    przerwa() { this.ost = [null, null]; }
}
