// Rajder - fajerwerki: na mecie zawsze, a w Sylwestra i Nowy Rok przez cały przejazd. Tylko grafika, na jazdę nie wpływa.
import * as THREE from 'three';

const KOLORY = ['#ff3b30', '#ffcc00', '#34d1ff', '#5cff7a', '#ff5fc4', '#b98bff', '#ff8a2a', '#fff2cc'].map(k => new THREE.Color(k));
export const nowyRok = (d = new Date()) => d.getMonth() === 11 && d.getDate() === 31 || d.getMonth() === 0 && d.getDate() === 1;

export class Fajerwerki {
    constructor(scena, jakosc, noc, huk) {
        const n = this.n = [500, 1300, 2600][jakosc]; this.ile = [45, 80, 120][jakosc]; this.huk = huk; this.i = 0; this.rakiety = []; this.kolejka = [];
        this.v = new Float32Array(n * 3); this.zyj = new Float32Array(n); this.czas = new Float32Array(n).fill(1);
        const g = this.g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('kolor', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('moc', new THREE.BufferAttribute(new Float32Array(n), 1));
        this.mat = new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, blending: noc ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { sk: { value: 600 } },
            vertexShader: 'attribute vec3 kolor; attribute float moc; varying vec3 k; varying float a; uniform float sk; void main(){ k=kolor; a=moc; vec4 p=modelViewMatrix*vec4(position,1.); gl_PointSize=moc<=0.?0.:clamp(1.9*sk/max(1.,-p.z),2.5,42.); gl_Position=projectionMatrix*p; }',
            fragmentShader: 'varying vec3 k; varying float a; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard; gl_FragColor=vec4(mix(k,vec3(1.),smoothstep(.45,0.,d)*.8),a*smoothstep(1.,.25,d));\n#include <colorspace_fragment>\n}',
        });
        this.ob = new THREE.Points(g, this.mat); this.ob.frustumCulled = false; this.ob.visible = false; scena.add(this.ob);
    }
    iskra(x, y, z, vx, vy, vz, k, czas) {
        const i = this.i = (this.i + 1) % this.n, A = this.g.attributes;
        A.position.setXYZ(i, x, y, z); A.kolor.setXYZ(i, k.r, k.g, k.b); A.kolor.needsUpdate = true; this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz; this.zyj[i] = this.czas[i] = czas;
    }
    // glosnosc 0..1; za = opóźnienie w sekundach
    odpal(x, y, z, glosnosc = .3, za = 0) { this.kolejka.push({ za, x, y, z, vy: 46 + Math.random() * 16, t: 1.15 + Math.random() * .35, gl: glosnosc, k: KOLORY[Math.floor(Math.random() * KOLORY.length)] }); }
    // salwa dookoła punktu
    salwa(x, y, z, ile, przez) { for (let i = 0; i < ile; i++) { const q = Math.random() * 6.28, d = 70 + Math.random() * 70; this.odpal(x + Math.sin(q) * d, y, z + Math.cos(q) * d, .32, i / ile * przez); } }
    // jedna rakieta przed autem, z boku drogi
    przed(x, y, z, th) { const q = th + (Math.random() < .5 ? -1 : 1) * (.12 + Math.random() * .5), d = 170 + Math.random() * 90; this.odpal(x + Math.sin(q) * d, y, z + Math.cos(q) * d, .12); }
    wybuch(r) {
        const k2 = KOLORY[Math.floor(Math.random() * KOLORY.length)], typ = Math.random(), s = 19 + Math.random() * 11;
        for (let i = 0; i < this.ile; i++) {
            const u = Math.random() * 2 - 1, q = Math.random() * 6.283, w = Math.sqrt(1 - u * u), m = typ < .3 ? s : typ < .6 ? (i % 2 ? s : s * .5) : s * Math.cbrt(Math.random());      // kula, podwójna kula, wypełniona
            this.iskra(r.x, r.y, r.z, w * Math.cos(q) * m, u * m, w * Math.sin(q) * m, i % 2 ? r.k : k2, 1.5 + Math.random() * .9);
        }
        this.huk(r.gl);
    }
    krok(dt, wysPx, kam) {
        for (const r of this.kolejka) r.za -= dt;
        if (this.kolejka.some(r => r.za <= 0)) { this.rakiety.push(...this.kolejka.filter(r => r.za <= 0)); this.kolejka = this.kolejka.filter(r => r.za > 0); }
        for (const r of this.rakiety) { r.t -= dt; r.y += r.vy * dt; r.vy -= 12 * dt; this.iskra(r.x, r.y, r.z, (Math.random() - .5) * 2, -6, (Math.random() - .5) * 2, KOLORY[7], .35); if (r.t <= 0) this.wybuch(r); }
        this.rakiety = this.rakiety.filter(r => r.t > 0);
        const A = this.g.attributes, P = A.position.array, M = A.moc.array, h = 1 - Math.min(.9, dt * 1.35); let zywe = 0;
        // im większe zbliżenie kamery, tym większe iskry
        this.mat.uniforms.sk.value = wysPx / 2 / Math.tan(kam.fov * Math.PI / 360);
        for (let i = 0; i < this.n; i++) {
            if (this.zyj[i] <= 0) { M[i] = 0; continue; }
            zywe++; this.zyj[i] -= dt; const j = i * 3, f = Math.max(0, this.zyj[i] / this.czas[i]);
            P[j] += this.v[j] * dt; P[j + 1] += this.v[j + 1] * dt; P[j + 2] += this.v[j + 2] * dt; this.v[j] *= h; this.v[j + 1] = this.v[j + 1] * h - 7 * dt; this.v[j + 2] *= h;
            M[i] = Math.min(1, f * 1.7) * (f < .4 ? .55 + Math.random() * .45 : 1);
        }
        this.ob.visible = zywe > 0; if (zywe) A.position.needsUpdate = A.moc.needsUpdate = true;
    }
    czysc() { this.zyj.fill(0); this.rakiety = []; this.kolejka = []; this.ob.visible = false; }
}
