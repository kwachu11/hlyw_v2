// Rajd - strona: lista tras, wybór auta i duchów, start przejazdu, zapis wyniku, zakładka edytora i ustawienia.
import * as THREE from 'three';
import { AUTA } from './fizyka.js';
import { Gra, czas, roznica } from './gra.js';
import { zrobAuto, sprzataj } from './auta3d.js';
import { Edytor, NOWA } from './edytor.js';
import { Dzwiek } from './dzwiek.js';
import { mozeNagrac } from './powtorka.js';

const $ = (s, o = document) => o.querySelector(s), $$ = (s, o = document) => [...o.querySelectorAll(s)];
const wrap = $('#rajd'), elGra = $('#rj-gra'), ADMIN = wrap.dataset.admin === '1';
const ENV = { las: '🌲 Las', jesien: '🍂 Jesień', zima: '❄️ Zima', pustynia: '🌵 Pustynia' }, PORA = { dzien: 'dzień', zachod: 'zachód słońca', noc: 'noc' }, NAW = { a: 'asfalt', g: 'szuter', n: 'śnieg' };
const KOLORY = ['#e5322d', '#1f4fd8', '#ffcc00', '#2f9e44', '#f2f2f2', '#1b1c20', '#ff7a1f', '#8b3fd6', '#ff4fa3'];
const pamiec = (() => { try { return JSON.parse(localStorage.getItem('hl-rajd') || '{}'); } catch (e) { return {}; } })();
const ust = Object.assign({ jakosc: 'auto', kamera: 0, dzwiek: 60, pilot: 100, glos: 'ekipa', autogaz: false, auto: 'impreza', kolor: {}, trasa: null }, pamiec);
const zapiszUst = () => { try { localStorage.setItem('hl-rajd', JSON.stringify(ust)); } catch (e) { /* tryb prywatny */ } };
const dzwiek = new Dzwiek(JSON.parse(wrap.dataset.pilot), ust);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let trasy = [], wybrana = null, gra = null, duchyWyb = new Set(), podglad = null;

function blad(t) { const b = $('.rj-blad'); b.textContent = t || ''; b.hidden = !t; if (t) b.scrollIntoView({ block: 'nearest' }); }
async function api(url, dane) {
    const r = await fetch(url, dane === undefined ? { credentials: 'same-origin' } : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dane) });
    const d = await r.json().catch(() => null); if (!r.ok || !d || !d.ok) throw new Error(d && d.error || 'Coś poszło nie tak - spróbuj jeszcze raz.'); return d;
}

// ---------- medale: złoto za czas o 15% lepszy od wzorcowego ----------
const MEDALE = [['🥇', .85], ['🥈', .93], ['🥉', 1.05]];
const medal = (t, par) => { const m = MEDALE.find(([, k]) => t <= par * k); return m ? m[0] : ''; };

function miniMapa(m) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of m) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const sk = 90 / Math.max(x1 - x0, z1 - z0, 1), P = ([x, z]) => `${(50 + ((x0 + x1) / 2 - x) * sk).toFixed(1)} ${(50 + ((z0 + z1) / 2 - z) * sk).toFixed(1)}`, k = P(m[0]).split(' ');
    return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M${m.map(P).join('L')}" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round" opacity=".8"/><circle cx="${k[0]}" cy="${k[1]}" r="6" fill="#6fd26f"/></svg>`;
}

async function wczytajListe() {
    trasy = (await api('/rajd/trasy')).tracks;
    const karta = t => `<button type="button" class="rj-karta${wybrana && wybrana.id === t.id ? ' active' : ''}" data-trasa="${t.id}">${miniMapa(t.map)}<b>${esc(t.name)}</b><small>${ENV[t.env]}, ${(t.length / 1000).toFixed(1).replace('.', ',')} km</small>${t.author ? `<small>autor: ${esc(t.author)}</small>` : ''}<small class="rj-medal">${t.best ? `${medal(t.best, t.par)} mój czas ${czas(t.best)}` : 'jeszcze nie jechane'}</small>${t.record ? `<small>rekord: ${czas(t.record.time)} ${esc(t.record.user)}</small>` : ''}</button>`;
    const of = trasy.filter(t => t.official), gr = trasy.filter(t => !t.official && t.status === 'publiczna');
    $('.rj-listy').innerHTML = `<h4>Oficjalne trasy</h4><div class="rj-karty">${of.map(karta).join('')}</div><h4>Trasy graczy</h4>` + (gr.length ? `<p class="text-muted small">Mają własne tabele czasów, ale nie dają punktów ani kasy, dopóki admin ich nie zatwierdzi.</p><div class="rj-karty">${gr.map(karta).join('')}</div>` : '<p class="text-muted">Nikt jeszcze nic nie zbudował. Zakładka „Zbuduj trasę” czeka.</p>');
}

async function wybierz(id, przewin) {
    blad(); wybrana = (await api('/rajd/trasa/' + id)).track; ust.trasa = id; zapiszUst(); $$('.rj-karta').forEach(k => k.classList.toggle('active', +k.dataset.trasa === id));
    const t = wybrana, ja = t.times.find(x => x.me); duchyWyb = new Set(); if (t.times[0]) duchyWyb.add(t.times[0].run); if (ja) duchyWyb.add(ja.run);
    rysujSzczegoly(); if (przewin && innerWidth <= 900) $('.rj-szczegoly').scrollIntoView({ behavior: 'smooth' });
}
function rysujSzczegoly() {
    const t = wybrana, el = $('.rj-szczegoly'), a = AUTA[ust.auto] || AUTA.impreza, kol = ust.kolor[ust.auto] || a.kolor, pas = (n, v, lo, hi) => `<span>${n}</span><i style="--w:${Math.round(18 + 82 * (v - lo) / (hi - lo))}%"></i>`;
    if (podglad) podglad.stop(); el.hidden = false;
    el.innerHTML = `<h3>${esc(t.name)}</h3><p>${ENV[t.env]}, ${PORA[t.time]} · ${t.length} m · ${t.surfaces.map(s => NAW[s]).join(', ')}${t.author ? ` · autor: ${esc(t.author)}` : ''}</p>
        <div class="rj-prog">${MEDALE.map(([m, k]) => `<span>${m} ${czas(Math.round(t.par * k))}</span>`).join('')}${t.official ? `<span>1000 pkt: ${czas(t.par)}</span>` : '<span>bez punktów</span>'}</div>
        <div class="rj-auta">${Object.entries(AUTA).map(([k, x]) => `<button type="button" data-auto="${k}" class="${k === ust.auto ? 'active' : ''}">${x.nazwa}</button>`).join('')}</div>
        <div class="rj-podglad"><canvas></canvas><div class="rj-kolory">${KOLORY.map(k => `<button type="button" data-kolor="${k}" class="${k === kol ? 'active' : ''}" style="background:${k}" aria-label="Kolor auta"></button>`).join('')}</div></div>
        <p>${a.opis}</p><div class="rj-paski">${pas('Prędkość', a.vmax, 52, 61)}${pas('Przyspieszenie', a.moc, 10.4, 12.2)}${pas('Trzymanie', a.grip, .92, 1.07)}${pas('Zwrotność', a.zwrot, .97, 1.2)}${pas('Poza asfaltem', -a.teren, -1.35, -.62)}</div>
        <button type="button" class="btn btn-primary rj-start">Start</button>
        ${t.times.length ? `<table class="rj-tabela"><tr><td colspan="3">Czasy</td><td><small>jedź z duchem</small></td></tr>${t.times.map((x, i) => `<tr class="${x.me ? 'ja' : ''}"><td>${['🥇', '🥈', '🥉'][i] || i + 1}</td><td><a href="/profil/${x.uid}">${esc(x.user)}</a><small>${esc(x.car)}</small></td><td class="t">${czas(x.time)}</td><td><input type="checkbox" data-duch="${x.run}" aria-label="Duch: ${esc(x.user)}" ${duchyWyb.has(x.run) ? 'checked' : ''}></td></tr>`).join('')}</table>` : '<p>Nikt jeszcze nie przejechał tej trasy. Twój czas będzie pierwszym rekordem.</p>'}
        <div class="rj-akcje">${ADMIN && !t.builtin && t.status === 'publiczna' ? `<button type="button" class="btn btn-sm btn-outline-secondary" data-akcja="oficjalna">${t.official ? 'Cofnij zatwierdzenie' : 'Zatwierdź jako oficjalną'}</button>` : ''}${!t.builtin && (ADMIN || t.mine && !t.official) ? '<button type="button" class="btn btn-sm btn-outline-danger" data-akcja="usun">Usuń trasę</button>' : ''}</div>`;
    podglad = pokazAuto($('.rj-podglad canvas', el), ust.auto, kol);
}

// obracające się auto; jeden renderer na cały czas (telefony mają mało kontekstów WebGL)
let podR = null;
function pokazAuto(cv, typ, kolor) {
    try { if (!podR) { podR = new THREE.WebGLRenderer({ antialias: true, alpha: true }); podR.setPixelRatio(Math.min(2, devicePixelRatio || 1)); } } catch (e) { return { stop() {} }; }
    cv.replaceWith(podR.domElement); const w = podR.domElement.parentElement.clientWidth, h = podR.domElement.parentElement.clientHeight; podR.setSize(w, h, false);
    const sc = new THREE.Scene(), k = new THREE.PerspectiveCamera(32, w / h, .1, 50), g = zrobAuto(typ, kolor); k.position.set(0, 2.1, 7.6); k.lookAt(0, .55, 0);
    const s = new THREE.DirectionalLight('#fff', 3); s.position.set(3, 6, 5); sc.add(g, s, new THREE.HemisphereLight('#cfe0ff', '#555', 2)); let id, on = true;
    const f = t => { if (!on) return; id = requestAnimationFrame(f); g.rotation.y = t / 1600; podR.render(sc, k); }; id = requestAnimationFrame(f);
    return { stop() { on = false; cancelAnimationFrame(id); sprzataj(g); } };
}

// ---------- przejazd ----------
const dotykowy = matchMedia('(pointer: coarse)').matches;
async function graj(t, test = false) {
    blad(); dzwiek.wlacz(); const wczyt = $('.rj-ladowanie'); wczyt.classList.remove('off'); $('span', wczyt).textContent = 'Buduję trasę…'; elGra.hidden = false; $('.rj-wynik').hidden = true;
    document.body.classList.add('rj-gra-on'); elGra.classList.toggle('rj-dotyk', dotykowy); $('.rj-trasa').textContent = t.name; if (podglad) podglad.stop();
    if (dotykowy && elGra.requestFullscreen && !document.fullscreenElement) elGra.requestFullscreen().then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
    try {
        const duchy = (await Promise.all([...duchyWyb].slice(0, 4).filter(() => !test).map(id => api('/rajd/duch/' + id).catch(() => null)))).filter(Boolean);
        // rekordzista pierwszy - z nim porównujemy międzyczasy
        duchy.sort((a, b) => a.time - b.time);
        await new Promise(r => setTimeout(r, 40));
        if (gra) gra.usun();
        zapomnijFilm(); gra = new Gra({ el: elGra, dane: t.data, nazwa: t.name, gracz: wrap.dataset.gracz, auto: ust.auto, kolor: ust.kolor[ust.auto], duchy, ust, dzwiek, zapiszUst, test, onStart: () => window.hlRun.start('rajd'), onMeta: w => meta(t, w, duchy, test), onWyjscie: () => wyjdz(test), onNowy: () => { $('.rj-wynik').hidden = true; zapomnijFilm(); } });
        window.hlRajd = gra; wczyt.classList.add('off');
    } catch (e) { console.error(e); wyjdz(test); blad(/WebGL/i.test(e.message) ? 'Ta przeglądarka nie ma włączonego WebGL, a bez niego gra 3D nie ruszy.' : 'Nie udało się uruchomić gry: ' + e.message); }
}
async function wyjdz(test) {
    if (gra) { gra.usun(); gra = null; window.hlRajd = null; } elGra.hidden = true; document.body.classList.remove('rj-gra-on'); if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    try { if (test) await wczytajSzkice(szkic.id); else { await wczytajListe(); if (wybrana) await wybierz(wybrana.id); } } catch (e) { blad(e.message); }
}
async function meta(t, w, duchy, test) {
    const el = $('.rj-wynik'), wiersze = w.splits.map((s, i) => { const d = duchy[0] && duchy[0].splits.length === w.splits.length ? s - duchy[0].splits[i] : null; return `<tr><td>Checkpoint ${i + 1}</td><td>${czas(s)}${d === null ? '' : ` (${roznica(d)})`}</td></tr>`; }).join('');
    const rysuj = (nagl, tresc) => { el.innerHTML = `<h3>${nagl}</h3><div class="duzy">${czas(w.time)}</div>${tresc}${wiersze ? `<table>${wiersze}</table>` : ''}<div class="rj-film"><button type="button" class="btn btn-outline-warning" data-w="powtorka">🎬 Powtórka</button>${mozeNagrac() ? '<button type="button" class="btn btn-outline-warning" data-w="film">⏺ Zrób film</button>' : ''}</div><button type="button" class="btn btn-primary" data-w="nowy">Jeszcze raz</button>${test ? '' : '<button type="button" class="btn btn-outline-secondary" data-w="wybor">Wybierz trasę</button>'}${test ? '<button type="button" class="btn btn-success" data-w="wybor">Wróć do edytora</button>' : ''}`; };
    rysuj('Meta', '<p>Zapisuję czas…</p>'); const moja = gra; setTimeout(() => { if (gra === moja && gra.stan === 'meta') { el.hidden = false; } }, 900);
    let d = null, err = '';
    for (let i = 0; i < 2 && !d; i++) {
        try { const r = await window.hlRun.send('/rajd/save_score', 0, { track: t.id, rev: t.rev, time: w.time, splits: w.splits, car: w.car, ghost: w.ghost }); const o = await r.json().catch(() => null); if (r.ok && o && o.ok) d = o; else { err = o && o.error || 'Serwer nie przyjął czasu.'; break; } } catch (e) { err = 'Brak połączenia - czas się nie zapisał.'; break; }
    }
    if (!gra || gra !== moja || gra.meta !== w) return;
    if (!d) { rysuj('Meta', `<p class="text-danger">${esc(err)}</p>`); return; }
    if (d.draft) { rysuj('Trasa przejezdna!', '<p>Możesz ją teraz opublikować w edytorze. Ten czas wejdzie do tabeli jako pierwszy.</p>'); return; }
    const rek = d.new_best && d.place === 1, m = medal(w.time, t.par);
    dzwiek.mow([rek ? 'rekord' : d.new_best ? 'zyciowka' : 'koniec']);
    rysuj(rek ? 'Rekord trasy!' : d.new_best ? 'Najlepszy czas!' : 'Meta', `<p>${m} ${d.place}. miejsce z ${d.players}${d.points === null ? '' : ` · ${d.points} pkt`}</p>` + (d.previous ? `<p>${d.new_best ? 'Poprzednio' : 'Twój rekord'}: ${czas(d.previous)} (${roznica(w.time - d.previous)})</p>` : '') + (!rek && d.record ? `<p>Rekord trasy: ${czas(d.record.time)}, ${esc(d.record.user)}</p>` : ''));
    if (d.new_best) zmienione = true;
}
let zmienione = false, film = null;
function zapomnijFilm() { if (film) URL.revokeObjectURL(film.url); film = null; }
function pokazFilm() {
    const el = $('.rj-wynik .rj-film'); if (!el || !film) return; const udost = navigator.canShare && navigator.canShare({ files: [film.plik] });
    el.innerHTML = `<video src="${film.url}" controls playsinline></video><a class="btn btn-warning" href="${film.url}" download="${esc(film.plik.name)}">⬇ Zapisz film</a>${udost ? '<button type="button" class="btn btn-outline-warning" data-w="wyslij">📤 Udostępnij</button>' : ''}<button type="button" class="btn btn-outline-warning" data-w="powtorka">🎬 Powtórka</button>`;
}
function powtorka(nagraj) {
    const g = gra, el = $('.rj-wynik'), wroc = () => { if (gra === g) el.hidden = false; };
    const f = nagraj ? { onKoniec: (blob, roz) => { if (gra !== g || !blob) return; zapomnijFilm(); const plik = new File([blob], `rajder-${String(g.o.nazwa || 'trasa').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}.${roz}`, { type: blob.type }); film = { plik, url: URL.createObjectURL(blob) }; pokazFilm(); } } : null;
    if (g.powtorka(f, wroc)) el.hidden = true;
}
$('.rj-pow').addEventListener('click', e => { const b = e.target.closest('[data-pow]'); if (!b || !gra || !gra.pow) return; b.blur(); if (b.dataset.pow === 'pauza') gra.pow.przelacz(); else gra.pow.koniec(); });
$('.rj-pow input').addEventListener('input', e => { if (gra && gra.pow && !gra.pow.film) gra.pow.skocz(e.target.value / 1000); });
for (const [z, v] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false]]) $('.rj-pow input').addEventListener(z, () => { if (gra && gra.pow) gra.pow.ciagnie = v; });
$('.rj-wynik').addEventListener('click', async e => {
    const b = e.target.closest('[data-w]'); if (!b || !gra) return; const test = gra.o.test;
    if (b.dataset.w === 'powtorka' || b.dataset.w === 'film') return powtorka(b.dataset.w === 'film');
    if (b.dataset.w === 'wyslij') { if (film) navigator.share({ files: [film.plik], title: 'Rajder' }).catch(() => {}); return; }
    if (b.dataset.w === 'wybor') return gra.o.onWyjscie();
    if (zmienione && !test) {      // nowy rekord = od razu można ścigać się z własnym świeżym duchem
        zmienione = false; const t = (await api('/rajd/trasa/' + wybrana.id).catch(() => null)); if (t) { const stareMoje = wybrana.times.find(x => x.me), nowe = t.track.times.find(x => x.me); if (stareMoje) duchyWyb.delete(stareMoje.run); if (nowe) duchyWyb.add(nowe.run); wybrana = t.track; const ids = new Set(wybrana.times.map(x => x.run)); duchyWyb = new Set([...duchyWyb].filter(i => ids.has(i))); return graj(wybrana); }
    }
    gra.nowy();
});

// ---------- edytor ----------
let szkic = { id: null, name: '', data: NOWA(), driven: false }, zmiany = false, edytor = null;
function stanSzkicu() { $('#rj-stan-szkicu').textContent = zmiany ? 'Niezapisane zmiany' : szkic.id ? (szkic.driven ? 'Przejechana - można publikować' : 'Zapisana. Przejedź ją, żeby opublikować.') : ''; $('#rj-publikuj').disabled = zmiany || !szkic.driven; $('#rj-usun-szkic').hidden = !szkic.id; }
async function wczytajSzkice(id) {
    if (!edytor) {
        edytor = new Edytor({ el: $('#rj-edytor'), onZmiana: d => { szkic.data = d; zmiany = true; blad(); stanSzkicu(); }, onBlad: blad });
        $('#rj-szkic').addEventListener('change', e => { if (zmiany && !confirm('Masz niezapisane zmiany. Porzucić je?')) { e.target.value = szkic.id || ''; return; } otworz(+e.target.value || null).catch(x => blad(x.message)); });
        for (const [s, k] of [['#rj-env', 'env'], ['#rj-pora', 'time']]) $(s).addEventListener('change', e => { edytor.zapamietaj(); edytor.d[k] = e.target.value; edytor.przelicz(); });
        $('#rj-nazwa').addEventListener('input', e => { szkic.name = e.target.value; zmiany = true; stanSzkicu(); });
        const akcja = (s, f) => $(s).addEventListener('click', async e => { const b = e.currentTarget; b.disabled = true; blad(); try { await f(); } catch (x) { blad(x.message); } b.disabled = false; stanSzkicu(); });
        akcja('#rj-zapisz', async () => { await zapisz(); await wczytajSzkice(szkic.id); });
        akcja('#rj-testuj', async () => { dzwiek.wlacz(); await zapisz(); const t = (await api('/rajd/trasa/' + szkic.id)).track; await graj(t, true); });
        akcja('#rj-publikuj', async () => { if (!confirm('Opublikować trasę? Potem nie da się już zmienić jej układu.')) return; const id = szkic.id; await api(`/rajd/trasa/${id}/publikuj`, {}); zmiany = false; szkic = { id: null }; await otworz(null); await wczytajListe(); zakladka('jazda'); await wybierz(id, true); });
        akcja('#rj-usun-szkic', async () => { if (!confirm('Usunąć ten szkic na zawsze?')) return; await api(`/rajd/trasa/${szkic.id}/usun`, {}); zmiany = false; await otworz(null); });
    }
    await otworz(id === undefined ? szkic.id : id);
}
async function otworz(id) {
    const moje = (await api('/rajd/trasy')).tracks.filter(t => t.status === 'szkic');
    $('#rj-szkic').innerHTML = '<option value="">+ Nowa trasa</option>' + moje.map(t => `<option value="${t.id}">${esc(t.name)}${t.driven ? ' ✓' : ''}</option>`).join('');
    if (id && moje.some(t => t.id === id)) { const t = (await api('/rajd/trasa/' + id)).track; szkic = { id, name: t.name, data: t.data, driven: t.driven }; } else szkic = { id: null, name: '', data: NOWA(), driven: false };
    $('#rj-szkic').value = szkic.id || ''; $('#rj-nazwa').value = szkic.name; $('#rj-env').value = szkic.data.env; $('#rj-pora').value = szkic.data.time; zmiany = false; edytor.wczytaj(szkic.data); stanSzkicu();
}
async function zapisz() { const d = await api('/rajd/trasa', { id: szkic.id, name: szkic.name, data: edytor.d }); szkic.id = d.id; szkic.driven = d.driven; zmiany = false; }
window.addEventListener('beforeunload', e => { if (zmiany) e.preventDefault(); });

// ---------- zakładki, ustawienia, zdarzenia ----------
function zakladka(n) { $$('.rj-zakladki button').forEach(b => b.classList.toggle('active', b.dataset.zakladka === n)); $$('[data-widok]').forEach(s => { s.hidden = s.dataset.widok !== n; }); }
$('.rj-zakladki').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; blad(); zakladka(b.dataset.zakladka); if (b.dataset.zakladka === 'edytor' && !zmiany) wczytajSzkice().catch(x => blad(x.message)); });
for (const i of $$('[data-ust]')) { const k = i.dataset.ust; if (i.type === 'checkbox') i.checked = ust[k]; else i.value = ust[k]; i.addEventListener('input', () => { ust[k] = i.type === 'checkbox' ? i.checked : i.type === 'range' || k === 'kamera' ? +i.value : i.value; zapiszUst(); dzwiek.glosnosc(); }); }
$('#rj-posluchaj').addEventListener('click', async () => { dzwiek.wlacz(); await dzwiek.gotowy; dzwiek.mow(['L3', 'zaciska', 'm100', 'P0', 'hopa'], true); });
$('.rj-listy').addEventListener('click', e => { const k = e.target.closest('[data-trasa]'); if (k) wybierz(+k.dataset.trasa, true).catch(x => blad(x.message)); });
$('.rj-szczegoly').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.auto) { ust.auto = b.dataset.auto; zapiszUst(); rysujSzczegoly(); } else if (b.dataset.kolor) { ust.kolor[ust.auto] = b.dataset.kolor; zapiszUst(); rysujSzczegoly(); }
    else if (b.classList.contains('rj-start')) { b.disabled = true; await graj(wybrana); b.disabled = false; }
    else if (b.dataset.akcja) {
        const us = b.dataset.akcja === 'usun'; if (us && !confirm('Usunąć tę trasę? Zniknie z listy razem z tabelą czasów.')) return;
        try { await api(`/rajd/trasa/${wybrana.id}/${us ? 'usun' : 'oficjalna'}`, {}); if (us) { wybrana = null; $('.rj-szczegoly').hidden = true; } await wczytajListe(); if (wybrana) await wybierz(wybrana.id); } catch (x) { blad(x.message); }
    }
});
$('.rj-szczegoly').addEventListener('change', e => { const d = +e.target.dataset.duch; if (!d) return; if (e.target.checked) { if (duchyWyb.size >= 4) { e.target.checked = false; return blad('Naraz mogą jechać najwyżej 4 duchy.'); } duchyWyb.add(d); } else duchyWyb.delete(d); });

wczytajListe().then(() => { const p = +new URLSearchParams(location.search).get('trasa'), t = trasy.find(x => x.id === (p || ust.trasa) && x.status === 'publiczna') || trasy[0]; if (t) return wybierz(t.id); }).catch(e => blad(e.message));
