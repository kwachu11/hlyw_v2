// Rajd - dźwięk: silnik, opony, wiatr (WebAudio) i głos pilota (nagrania z audio/rajd/<głos>.mp3).
import { PILOT } from './pilot.js';

export class Dzwiek {
    constructor(urlPilota, ust) {
        this.url = urlPilota; this.ust = ust; this.kolejka = []; this.zajetyDo = 0; this.zrodla = [];
    }
    // musi być wołane z kliknięcia - przeglądarki blokują dźwięk bez gestu
    wlacz() {
        if (!this.ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            const c = this.ctx = new AC();
            this.auto = c.createGain(); this.auto.gain.value = 0; this.efekty = c.createGain(); this.glos = c.createGain();
            this.auto.connect(c.destination); this.efekty.connect(c.destination);
            // interkom rajdówki: wąskie pasmo, podbita wyrazistość, lekki przester i mocny kompresor
            const f = (typ, hz, q, db) => { const n = c.createBiquadFilter(); n.type = typ; n.frequency.value = hz; n.Q.value = q; n.gain.value = db || 0; return n; };
            const prz = c.createWaveShaper(), kr = new Float32Array(513), ko = c.createDynamicsCompressor(); for (let i = 0; i < 513; i++) kr[i] = Math.tanh((i / 256 - 1) * 1.8); prz.curve = kr;
            ko.threshold.value = -26; ko.ratio.value = 6; ko.attack.value = .003; ko.release.value = .12;
            this.wyj = c.createGain(); this.glos.connect(f('highpass', 330, .8)).connect(f('peaking', 2300, .9, 6)).connect(prz).connect(f('lowpass', 4600, .7)).connect(ko).connect(this.wyj).connect(c.destination);
            const sz = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = sz.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
            this.szumBuf = sz;
            const szum = (typ, f, q) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = sz; s.loop = true; fl.type = typ; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(this.auto); s.start(0, Math.random()); return { g: g.gain, f: fl.frequency }; };
            this.pisk = szum('bandpass', 1100, 5); this.szuter = szum('lowpass', 700, .5); this.wiatr = szum('bandpass', 500, .4);
            this.fil = c.createBiquadFilter(); this.fil.type = 'lowpass'; this.fil.Q.value = 2; this.silG = c.createGain(); this.fil.connect(this.silG).connect(this.auto);
            this.osc = [['sawtooth', 1, .3], ['square', .5, .22], ['sawtooth', 1.503, .1]].map(([t, m, v]) => { const o = c.createOscillator(), g = c.createGain(); o.type = t; g.gain.value = v; o.connect(g).connect(this.fil); o.start(); return [o, m]; });
        }
        if (this.ctx.state !== 'running') this.ctx.resume();
        this.glosnosc(); this.wczytajGlos();
    }
    wczytajGlos() {
        const g = PILOT[this.ust.glos] ? this.ust.glos : 'ekipa'; if (!this.ctx || this.ktory === g) return this.gotowy;
        this.ktory = g; this.nagranie = null; this.cisza();
        return this.gotowy = fetch(this.url[g]).then(r => r.arrayBuffer()).then(b => new Promise((ok, zle) => this.ctx.decodeAudioData(b, ok, zle))).then(b => { if (this.ktory === g) { this.nagranie = b; this.P = PILOT[g]; } }).catch(() => { this.ktory = null; });
    }
    // krótki trzask i szum włączanego mikrofonu przed komendą
    klik(t) {
        const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.szumBuf; g.gain.setValueAtTime(.16, t); g.gain.exponentialRampToValueAtTime(.001, t + .05); s.connect(g).connect(this.glos); s.start(t, Math.random()); s.stop(t + .06);
    }
    glosnosc() {
        if (!this.ctx) return;
        const v = this.ust.dzwiek / 100; this.efekty.gain.value = v * .7; this.wyj.gain.value = this.ust.pilot / 100 * 1.5;
    }
    gra(on) { if (this.ctx) this.auto.gain.setTargetAtTime(on ? this.ust.dzwiek / 100 * .5 : 0, this.ctx.currentTime, .08); if (!on) this.cisza(); }
    // stan auta -> dźwięk; zwraca bieg i obroty do licznika
    jazda(a) {
        const v = Math.abs(a.przod), G = [0, 11, 21, 32, 44, 58]; let b = 1; while (b < 5 && v > G[b]) b++;
        const o = Math.min(1.08, .28 + .72 * (v - G[b - 1] * .55) / (G[b] - G[b - 1] * .55)), obr = a.wPowietrzu && a.gazAkt ? 1.05 : Math.max(.2, o);
        this.obr = (this.obr || .2) + (obr - (this.obr || .2)) * .18;
        if (this.ctx) {
            const t = this.ctx.currentTime, s = (p, w) => p.setTargetAtTime(w, t, .04), luz = a.naw !== 'a';
            for (const [os, m] of this.osc) s(os.frequency, (38 + 128 * this.obr) * m);
            s(this.fil.frequency, 260 + 1500 * this.obr * (a.gazAkt ? 1 : .45)); s(this.silG.gain, a.gazAkt ? .62 : .34);
            s(this.pisk.g, luz || a.wPowietrzu ? 0 : Math.min(.4, Math.max(0, a.poslizg - 1.4) * .08)); s(this.pisk.f, 850 + a.poslizg * 40);
            s(this.szuter.g, a.wPowietrzu || !luz ? 0 : Math.min(.55, v * .009 + a.poslizg * .05)); s(this.szuter.f, a.naw === 'n' ? 420 : 900);
            s(this.wiatr.g, Math.min(.22, v * v * .00006 + (a.wPowietrzu ? .06 : 0)));
        }
        return { bieg: a.przod < -.5 ? 'R' : v < .5 ? 'N' : b, obr: this.obr };
    }
    ton(f, czas, typ = 'square', gl = .25, f2 = f) {
        if (!this.ctx) return; const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
        o.type = typ; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + czas); g.gain.setValueAtTime(gl, t); g.gain.exponentialRampToValueAtTime(.001, t + czas);
        o.connect(g).connect(this.efekty); o.start(); o.stop(t + czas);
    }
    huk(sila) {
        if (!this.ctx) return; const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
        s.buffer = this.szumBuf; f.type = 'lowpass'; f.frequency.value = 300 + 700 * sila; g.gain.setValueAtTime(.9 * sila, t); g.gain.exponentialRampToValueAtTime(.001, t + .35);
        s.connect(f).connect(g).connect(this.efekty); s.start(t, Math.random()); s.stop(t + .4);
    }
    // dźwięk gry także do nagrywanego filmu
    doFilmu() { if (!this.ctx || !this.ctx.createMediaStreamDestination) return null; const d = this.ctx.createMediaStreamDestination(); for (const w of [this.auto, this.efekty, this.wyj]) w.connect(d); return d; }
    koniecFilmu(d) { for (const w of [this.auto, this.efekty, this.wyj]) try { w.disconnect(d); } catch (e) { /* już odłączone */ } }
    umie(k) { return !!(this.P && this.P[k]); }      // nagrany głos może nie mieć wszystkich komentarzy
    dlugosc(slowa) { return this.P ? slowa.reduce((s, k) => s + (this.P[k] ? this.P[k][1] : 0), 0) : 0; }
    // slowa po kolei; pilne = przerywa to, co mówi
    mow(slowa, pilne = false) {
        if (!this.ctx || !this.nagranie || !this.ust.pilot) return;
        const c = this.ctx; if (pilne) this.cisza();
        let t = Math.max(c.currentTime + .01, this.zajetyDo); if (t > this.zajetyDo + .3) { this.klik(t); t += .04; }
        for (let k of slowa) {
            const wersje = [k, k + '_2', k + '_3'].filter(w => this.P[w]); if (!wersje.length) continue;
            k = wersje[Math.floor(Math.random() * wersje.length)];
            const [od, ile] = this.P[k], s = c.createBufferSource(), g = c.createGain(); s.buffer = this.nagranie;
            // MP3 potrafi przesunąć dźwięk o ok. 50 ms - bierzemy z zapasem, po bokach jest cisza
            s.connect(g).connect(this.glos); s.start(t, Math.max(0, od - .02), ile + .09); t += ile + .03;
            this.zrodla.push(s); s.onended = () => { this.zrodla = this.zrodla.filter(z => z !== s); };
        }
        this.zajetyDo = t;
    }
    zajety() { return this.ctx ? Math.max(0, this.zajetyDo - this.ctx.currentTime) : 0; }
    cisza() { for (const s of this.zrodla) { try { s.stop(); } catch (e) { /* już skończone */ } } this.zrodla = []; this.zajetyDo = 0; }
}
