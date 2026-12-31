// Hlyw City - dźwięk: silnik, opony, syrena, wybuchy i radio w aucie. Wszystko generowane (WebAudio), bez plików.
export const STACJE = [
    { nazwa: 'Hlyw FM', opis: 'nocny synth', bpm: 104, akordy: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], styl: 'synth' },
    { nazwa: 'Radio Ropucha', opis: 'disco polo non stop', bpm: 130, akordy: [[48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60]], styl: 'polo' },
    { nazwa: 'Podwórko 98,3', opis: 'bity spod trzepaka', bpm: 86, akordy: [[50, 53, 57], [50, 53, 57], [46, 50, 53], [45, 49, 52]], styl: 'hip' },
    { nazwa: 'Radio wyłączone', opis: '', bpm: 0 },
];
const hz = n => 440 * 2 ** ((n - 69) / 12);

export class Dzwiek {
    constructor(ust) { this.ust = ust; this.krokR = 0; this.graj = false; }
    wlacz() {
        if (!this.c) {
            const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.c = new A(), g = (v, d) => { const n = c.createGain(); n.gain.value = v; n.connect(d); return n; }; this.gl = g(0, c.destination); this.ef = g(.8, this.gl); this.auto = g(0, this.gl);
            const komp = c.createDynamicsCompressor(); komp.threshold.value = -20; komp.connect(this.gl); this.rad = g(0, komp); const b = this.sz = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
            const szum = (t, f, q) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), w = c.createGain(); s.buffer = b; s.loop = true; fl.type = t; fl.frequency.value = f; fl.Q.value = q; w.gain.value = 0; s.connect(fl).connect(w).connect(this.auto); s.start(); return { g: w.gain, f: fl.frequency }; }; this.pisk = szum('bandpass', 1000, 5); this.wiatr = szum('bandpass', 450, .4);
            this.fil = c.createBiquadFilter(); this.fil.type = 'lowpass'; this.fil.Q.value = 2; this.silG = g(0, this.auto); this.fil.connect(this.silG); this.osc = [['sawtooth', 1, .3], ['square', .5, .22], ['sawtooth', 1.504, .1]].map(([t, m, v]) => { const o = c.createOscillator(), w = c.createGain(); o.type = t; w.gain.value = v; o.connect(w).connect(this.fil); o.start(); return [o, m]; });
            this.syrO = c.createOscillator(); this.syrO.type = 'square'; const sf = c.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 1100; this.syrG = g(0, this.gl); this.syrO.connect(sf).connect(this.syrG); this.syrO.start(); this.hel = c.createBufferSource(); this.hel.buffer = b; this.hel.loop = true; const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 160; this.helG = g(0, this.gl); this.hel.connect(hf).connect(this.helG); this.hel.start();
        }
        if (this.c.state !== 'running') this.c.resume(); this.glosnosc();
    }
    glosnosc() { if (this.c) this.gl.gain.setTargetAtTime(this.cisza ? 0 : this.ust.dzwiek / 100, this.c.currentTime, .05); }
    pauza(p) { this.cisza = p; this.glosnosc(); }
    ton(f, ile, typ = 'square', gl = .2, f2 = f, za = 0, wy = this.ef) { if (!this.c) return; const c = this.c, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + za; o.type = typ; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + ile); g.gain.setValueAtTime(gl, t); g.gain.exponentialRampToValueAtTime(.001, t + ile); o.connect(g).connect(wy); o.start(t); o.stop(t + ile + .02); }
    szum(gl, ile, f, typ = 'lowpass', za = 0, wy = this.ef) { if (!this.c) return; const c = this.c, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + za; s.buffer = this.sz; fl.type = typ; fl.frequency.value = f; g.gain.setValueAtTime(gl, t); g.gain.exponentialRampToValueAtTime(.001, t + ile); s.connect(fl).connect(g).connect(wy); s.start(t, Math.random()); s.stop(t + ile + .02); }
    // zdarzenie z miasta; d = odległość od gracza
    zdarzenie(z, d) {
        const b = 1 / (1 + (d / 16) ** 2); if (z.typ === 'wybuch') { this.szum(1.2 * b, 1.3, 260); this.szum(.7 * b, .3, 1800); this.ton(90, .7, 'sine', .9 * b, 28); } else if (z.typ === 'huk') { if (b * z.sila > .02) { this.szum(.9 * z.sila * b, .28, 500 + 900 * z.sila); this.szum(.35 * z.sila * b, .18, 3200, 'bandpass'); } } else if (z.typ === 'lampa') { this.szum(.5 * b, .3, 2600, 'bandpass'); this.ton(320, .4, 'triangle', .25 * b, 180); }
        else if (z.typ === 'klakson') { for (const f of [392, 494]) this.ton(f, .35, 'square', .07 * b); } else if (z.typ === 'alarm') for (let i = 0; i < 8; i++) this.ton(i % 2 ? 980 : 720, .2, 'square', .08 * b, i % 2 ? 980 : 720, i * .22); else if (z.typ === 'pieszy') this.szum(.45 * b, .16, 420);
        else if (z.typ === 'cios') this.szum(z.traf ? .7 : .2, .12, z.traf ? 380 : 1400, z.traf ? 'lowpass' : 'highpass'); else if (z.typ === 'wsiadl' || z.typ === 'wysiadl') { this.szum(.4, .1, 700); this.szum(.5, .14, 320, 'lowpass', .16); } else if (z.typ === 'plusk') this.szum(.9 * b, .9, 900, 'bandpass'); else if (z.typ === 'rzut') this.szum(.2, .8, 5200, 'highpass');
        else if (z.typ === 'kasa') { if (z.ile > 0) { this.ton(988, .09, 'square', .1); this.ton(1319, .3, 'square', .1, 1319, .09); } } else if (z.typ === 'gwiazdki' && z.wiecej) { this.ton(523, .1, 'square', .1); this.ton(392, .22, 'square', .1, 392, .1); } else if (z.typ === 'punkt' || z.typ === 'puszka') { this.ton(880, .1, 'triangle', .25); this.ton(1175, .2, 'triangle', .25, 1175, .1); } else if (z.typ === 'cel') this.ton(660, .16, 'triangle', .22, 880);
        else if (z.typ === 'zaliczona') [[60, 0], [64, .13], [67, .26], [72, .39], [70, .72], [72, .9]].forEach(([n, t], i) => { for (const o of [0, 4, -12]) this.ton(hz(n + o), i > 3 ? .6 : .22, 'sawtooth', .11, hz(n + o), t); this.szum(.3, .1, 4000, 'highpass', t); }); else if (z.typ === 'nieudana' || z.typ === 'padl') [[55, 0], [54, .3], [53, .6], [48, .95]].forEach(([n, t]) => { for (const o of [0, -12]) this.ton(hz(n + o), .5, 'sawtooth', .12, hz(n + o) * .98, t); }); else if (z.typ === 'lakier') for (let i = 0; i < 5; i++) this.szum(.25, .22, 6000, 'highpass', i * .16); else if (z.typ === 'skok') this.szum(.08, .1, 900);
    }
    huk(sila) { this.szum(sila * 1.2, .5, 380); this.szum(sila * .5, .7, 5000, 'highpass', .12); }
    klakson(on) { if (!this.c) return; if (on && !this.kl) { this.kl = [370, 466].map(f => { const o = this.c.createOscillator(), g = this.c.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.value = .07; o.connect(g).connect(this.ef); o.start(); return o; }); } else if (!on && this.kl) { this.kl.forEach(o => o.stop()); this.kl = null; } }
    // co klatkę: a = auto gracza albo null, syrena = odległość najbliższego radiowozu, heli = odległość śmigłowca
    klatka(a, syrena, heli, dt) {
        if (!this.c) return; const t = this.c.currentTime, s = (p, v, k = .05) => p.setTargetAtTime(v, t, k); s(this.auto.gain, a ? .5 : 0, .08);
        if (a) { const v = Math.abs(a.przod), G = [0, 9, 17, 26, 36, 47], m = a.d.vmax / 48; let b = 1; while (b < 5 && v > G[b] * m) b++; const ob = Math.max(.2, Math.min(1.08, .3 + .7 * (v - G[b - 1] * m * .55) / ((G[b] - G[b - 1] * .55) * m))); this.ob = (this.ob || .2) + (ob - (this.ob || .2)) * Math.min(1, dt * 11); const n = a.typ === 'maluch' ? 1.35 : a.typ === 'sport' ? 1.25 : a.typ === 'blaszak' ? .72 : 1; for (const [o, q] of this.osc) s(o.frequency, (36 + 120 * this.ob) * q * n); s(this.fil.frequency, 250 + 1500 * this.ob * (a.gazAkt ? 1 : .45)); s(this.silG.gain, a.gazAkt ? .5 : .26); s(this.pisk.g, Math.min(.34, Math.max(0, a.poslizg - 2) * .07)); s(this.wiatr.g, Math.min(.2, v * v * .00007)); }
        s(this.syrG.gain, syrena < 160 ? .16 / (1 + (syrena / 22) ** 2) + .008 : 0, .15); this.syrO.frequency.setTargetAtTime(Math.floor(t * 1.7) % 2 ? 960 : 720, t, .06); s(this.helG.gain, heli < 200 ? .9 / (1 + (heli / 45) ** 2) * (.6 + .4 * Math.sin(t * 70)) : 0, .02); this.radio(!!a);
    }
    // ---------- radio: sekwencer szesnastkowy z małym wyprzedzeniem ----------
    zmien(k = 1) { this.ust.radio = (this.ust.radio + k + STACJE.length) % STACJE.length; this.krokR = 0; this.nast = 0; if (this.c) this.szum(.12, .25, 2400, 'bandpass'); return STACJE[this.ust.radio]; }
    radio(wAucie) {
        const st = STACJE[this.ust.radio], t = this.c.currentTime; this.rad.gain.setTargetAtTime(wAucie && st.bpm ? this.ust.muzyka / 100 * .55 : 0, t, .12); if (!wAucie || !st.bpm) { this.nast = 0; return; } const d = 15 / st.bpm; if (!this.nast || this.nast < t - .3) this.nast = t + .05; while (this.nast < t + .16) { this.nuta(st, this.krokR++, this.nast - t, d); this.nast += d; }
    }
    los(n) { const x = Math.sin(n * 127.1 + this.ust.radio * 311.7) * 43758.5453; return x - Math.floor(x); }
    nuta(st, k, za, d) {
        const R = this.rad, i = k % 16, takt = Math.floor(k / 16), ak = st.akordy[takt % 4], cz = Math.floor(takt / 8) % 4, T = (n, l, typ, gl, f2) => this.ton(hz(n), l, typ, gl, f2 || hz(n), za, R), S = (g, l, f, t) => this.szum(g, l, f, t, za, R), stopa = () => { this.ton(150, .22, 'sine', .8, 42, za, R); }, werbel = () => { S(.42, .16, 1900, 'highpass'); this.ton(200, .09, 'triangle', .3, 130, za, R); };
        if (st.styl === 'synth') { if (i % 4 === 0) stopa(); if (i % 8 === 4) werbel(); if (i % 2) S(.1, .04, 8000, 'highpass'); T(ak[0] - 24 + (i % 4 === 2 ? 12 : 0), d * .9, 'sawtooth', .2); if (cz) T(ak[(i * 3) % 3 + (0)] + 12 * (1 + (i % 6 > 2)), d * 1.6, 'square', .05); if (i === 0) for (const n of ak) T(n, d * 15, 'sawtooth', .045); if (cz > 1 && i % 4 === 0 && this.los(takt % 8 * 16 + i) > .35) T(ak[Math.floor(this.los(takt % 8 * 16 + i + 7) * 3)] + 24, d * 3.4, 'triangle', .16); }
        else if (st.styl === 'polo') { if (i % 4 === 0) stopa(); if (i % 8 === 4) werbel(); if (i % 4 === 2) { S(.2, .07, 7000, 'highpass'); T(ak[0] - 12, d * 1.4, 'square', .16); for (const n of ak) T(n + 12, d * .9, 'square', .035); } if (i % 4 === 0) T(ak[0] - 24, d * 1.5, 'sawtooth', .2); const q = takt % 4 * 16 + i; if (cz !== 1 && i % 2 === 0 && this.los(q) > .3) { const n = ak[Math.floor(this.los(q + 50) * 3)] + 24; T(n, d * 1.9, 'square', .085); T(n + 12, d * 1.4, 'triangle', .06); } }
        else { if (i === 0 || i === 7 || i === 10) { stopa(); T(ak[0] - 24, d * 4, 'sine', .55); } if (i === 4 || i === 12) werbel(); if (i % 2 === 0 || this.los(k % 32) > .75) S(.09, .035, 9000, 'highpass'); const q = takt % 2 * 16 + i; if (this.los(q + 3) > .72) T(ak[Math.floor(this.los(q + 90) * 3)] + 12, d * 3, 'triangle', .17); if (i === 0 && cz) for (const n of ak) T(n + 12, d * 10, 'sine', .07); }
    }
}
