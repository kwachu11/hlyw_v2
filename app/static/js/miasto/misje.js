// Hlyw City - misje: zleceniodawcy, dialogi i etapy. Etap to {typ, ...}; typy: jedz, ukradnij, zawiez, zgub, zbierz, wyscig, zniszcz, pasazer.
import { mapa } from './mapa.js';

// miejsca podaje się jako (metry na wschód, metry na północ od okolic Rynku); mapa dosuwa je do najbliższej ulicy
const M = mapa(), hyp = Math.hypot, U = (e, n) => M.przy(e, n), postac = (e, n) => { const p = M.przy(e, n, 'chodnik'); return [p[0], p[1]]; }, P = (e, n) => M.parking(e, n);
const DZIUPLA = U(-275, -400), BARTEK = [130, 215];
const SKOK = (nr, s) => { const [x, z, th] = M.skoki[nr]; return [x + Math.sin(th) * 24 * s, z + Math.cos(th) * 24 * s]; };

export const POSTACIE = {
    prezes: { nazwa: 'PREZES', litera: 'P', kolor: '#ffcc00', stoi: postac(-30, -12), ubior: ['#1b1c20', '#1b1c20', '#e2b08c', '#5a3a1e'] },
    ala: { nazwa: 'Ala', litera: 'A', kolor: '#ff7ad9', stoi: postac(250, 35), ubior: ['#ff4fa3', '#30343c', '#f0c6a4', '#b98a3a'] },
    bartek: { nazwa: 'Bartek', litera: 'B', kolor: '#ff8a2a', stoi: postac(...BARTEK), ubior: ['#d9722b', '#3a4a6a', '#e2b08c', '#2a1c12'] },
    halina: { nazwa: 'Pani Halina', litera: 'H', kolor: '#6fd26f', stoi: postac(435, 235), ubior: ['#8a4fb0', '#5a4a3a', '#f0c6a4', '#c9c9c9'] },
};

// czas: ile zapasu ponad spokojny przejazd (1 = zwykły, mniej = trzeba gnać); sekundy liczą się z długości trasy
const MISJE = {
    prezes: [
        { nazwa: 'Dzień dobry, Rybniku', nagroda: 500, dialog: ['Dobrze, że jesteś. Nazywają mnie PREZES. Nie pytaj, prezes czego.', 'Pod Plazą czeka walizka. Nie otwieraj, nie potrząsaj, nie wrzucaj na grupę.', 'Przywieź ją pod komendę na Placu Armii Krajowej. Tak, dobrze słyszysz. Najciemniej pod latarnią.'], etapy: [
            { typ: 'jedz', cel: U(-405, 60), opis: 'Odbierz walizkę pod Plazą' }, { typ: 'jedz', cel: U(-5, -780), czas: 1, opis: 'Zawieź walizkę pod komendę policji' }], koniec: 'Pięknie. Walizka była pusta. To był test.' },
        { nazwa: 'Auto dla prezesa', nagroda: 900, dialog: ['Prezes nie może jeździć autobusem. Zwłaszcza trzynastką.', 'Na parkingu przy teatrze stoi żółte Hlywrrari. Właściciel ogląda kabaret.', 'Odstaw je na Targowisko. Każda rysa schodzi z twojej wypłaty!'], etapy: [
            { typ: 'ukradnij', auto: 'sport', kolor: '#ffcc00', gdzie: P(255, -45), opis: 'Zabierz żółte Hlywrrari spod teatru', wina: 1.2 }, { typ: 'zawiez', cel: DZIUPLA, opis: 'Odstaw auto na Targowisko bez policji na ogonie' }], koniec: 'Żółte. Mówiłem, że wolę czarne? Nie? No to jest dobrze.' },
        { nazwa: 'Konkurencja nie śpi', nagroda: 1300, dialog: ['Jakaś firma „Hlyvv z o.o.” podrabia nasze naklejki.', 'Mają trzy blaszaki rozstawione po śródmieściu.', 'Weź petardy. I pamiętaj: ja o niczym nie wiem.'], etapy: [
            { typ: 'zniszcz', auto: 'blaszak', kolor: '#6a3d9a', miejsca: [P(-150, -60), P(330, 60), P(60, 380)], opis: 'Rozwal fioletowe blaszaki', petardy: 8 }, { typ: 'zgub', gw: 2, opis: 'Zgub policję' }], koniec: 'Słyszałem jakieś wybuchy. Pewnie Sylwester.' },
        { nazwa: 'Wielki skok', nagroda: 2000, dialog: ['Ostatnia robota. Zawsze mówię, że ostatnia.', 'Bierzesz sejf z Hlyw Banku przy Chrobrego i robi się gorąco.', 'Cztery gwiazdki, helikopter, cała orkiestra. Zgub ich i wracaj.'], etapy: [
            { typ: 'jedz', cel: U(45, -190), opis: 'Zabierz sejf z Hlyw Banku' }, { typ: 'zgub', gw: 4, opis: 'Zgub pościg! Pomoże lakiernia nad Nacyną' }, { typ: 'jedz', cel: DZIUPLA, opis: 'Zawieź sejf na Targowisko' }], koniec: 'Od dziś mówią na ciebie WICEPREZES.' },
    ],
    ala: [
        { nazwa: 'Taxi na telefon', nagroda: 450, dialog: ['Hej! Spóźnię się na własne urodziny.', 'Zawieziesz mnie na kampus przy Rudzkiej? Tylko delikatnie, mam tort.', 'Jak tort się rozwali, to idziesz na piechotę.'], etapy: [
            { typ: 'pasazer', kto: 'ala', cel: U(-190, 400), czas: 1.1, opis: 'Zawieź Alę na kampus i nie rozwal tortu' }], koniec: 'Tort cały! No, prawie. To zjesz ten kawałek z podłogi.' },
        { nazwa: 'Nocny wyścig', nagroda: 900, dialog: ['Chłopaki mówią, że najszybciej w Rybniku jeździ jakiś Seba z Paska.', 'Pokaż mu, jak się lata od ronda do ronda.', 'Punkty kontrolne masz na mapie. Czas start!'], etapy: [
            { typ: 'wyscig', punkty: [U(300, 400), U(266, 700), U(-20, 760), U(-300, 690), U(-540, 480), U(-460, 260), U(-400, -20), U(-200, -190), U(110, -200)], czas: .85, opis: 'Zalicz wszystkie punkty przed czasem' }], koniec: 'Seba płacze w Pasku. Szacun!' },
        { nazwa: 'Zakupy last minute', nagroda: 1000, dialog: ['Impreza za chwilę, a ja nie mam NIC.', 'Pięć paczek w pięciu miejscach. Zamykają, więc ciśnij.', 'I nie bierz tych chipsów o smaku koperku. Błagam.'], etapy: [
            { typ: 'zbierz', punkty: [U(125, -110), U(330, 110), U(-130, 90), U(120, 330), U(290, -200)], czas: 1.1, opis: 'Zbierz paczki ze sklepów' }, { typ: 'jedz', cel: U(250, 35), opis: 'Zawieź zakupy Ali' }], koniec: 'Są koperkowe. Naprawdę?' },
        { nazwa: 'Przez Nacynę', nagroda: 1500, dialog: ['Mosty są dla turystów.', 'Zrób trzy przeskoki nad Nacyną, a ja to nagram.', 'Pomarańczowe rampy stoją nad rzeką. Rozpęd to życie.'], etapy: [
            { typ: 'skoki', ile: 3, czas: 2.6, trasa: [SKOK(3, 1), SKOK(4, 1), SKOK(5, 1)], opis: 'Przeskocz Nacynę trzy razy' }], koniec: 'Milion wyświetleń. No dobra, czternaście. Ale milion w sercu.' },
    ],
    bartek: [
        { nazwa: 'Kebab w pół godziny', nagroda: 500, dialog: ['Siema! Kierowca mi zachorował. Znaczy zjadł kebaba.', 'Trzy adresy, trzy ostre na grubym.', 'Zimny kebab to grzech, więc migiem!'], etapy: [
            { typ: 'zbierz', punkty: [U(330, 420), U(-60, 500), U(300, -80)], czas: 1, opis: 'Rozwieź kebaby, póki ciepłe' }], koniec: 'Klient dał pięć gwiazdek. Nie takich jak twoje.' },
        { nazwa: 'Pożycz radiowóz', nagroda: 1100, dialog: ['Mam pomysł na reklamę: „Kebab, którego boi się policja”.', 'Potrzebny jest radiowóz do zdjęcia. Stoi pod komendą.', 'Oddamy. Kiedyś. Może.'], etapy: [
            { typ: 'ukradnij', auto: 'policja', kolor: '#fff', gdzie: P(-5, -800), opis: 'Zabierz radiowóz spod komendy', wina: 3 }, { typ: 'zgub', gw: 2, opis: 'Zgub policję' }, { typ: 'zawiez', cel: U(...BARTEK), opis: 'Podstaw radiowóz pod kebab', auto: 'policja' }], koniec: 'Zdjęcie wyszło rozmazane. Jeszcze raz? Żartuję. Chyba.' },
        { nazwa: 'Ostry sos', nagroda: 1200, dialog: ['Konkurencja sprzedaje kebaby bez surówki. Bez SURÓWKI!', 'Ich dwie bryki trzeba trochę... przyprawić.', 'Wrzuć petardę i w nogi.'], etapy: [
            { typ: 'zniszcz', auto: 'polonik', kolor: '#2f7d4a', miejsca: [P(-330, 330), P(330, -640)], opis: 'Rozwal zielone Poloniki', petardy: 6 }, { typ: 'jedz', cel: U(...BARTEK), czas: 1.4, opis: 'Wróć do Bartka' }], koniec: 'Ostre! Tak samo jak mój sos numer trzy.' },
    ],
    halina: [
        { nazwa: 'Kot pani Haliny', nagroda: 500, dialog: ['Synek, Mruczek zaś pitnął. Czorny taki, z charakterem.', 'Widzieli go na Sławikowie, przy cmentarzu i kole Okrąglaka.', 'Zaglądnij tam, zanim zmarznie. Dom ci na lody.'], etapy: [
            { typ: 'zbierz', punkty: [U(560, 480), U(20, 640), U(300, 90)], czas: 1.5, opis: 'Poszukaj Mruczka w trzech miejscach' }], koniec: 'Mruczek siedzioł cołki czas na szranku. Ale lody ci sie należą.' },
        { nazwa: 'Emerytka na gigancie', nagroda: 800, dialog: ['Na dworzec mi trza, synek. Pociąg do Wodzisławia nie poczeko.', 'Ino bez wygłupów, bo mom w siatce rolada i kluski.', 'Mój świętej pamięci Zdzisiek jeździł gibcij. W kapciach.'], etapy: [
            { typ: 'pasazer', kto: 'halina', cel: U(330, -680), czas: 1, opis: 'Zawieź panią Halinę na dworzec' }], koniec: 'Pociąg opóźniony 40 minut. No nic, posiedza i ponarzekom.' },
        { nazwa: 'Bingo o wysoką stawkę', nagroda: 1400, dialog: ['Ta szachrajka Krystyna wygrała w bingo Iks Piątka.', 'MOJO Iks Piątka. Stoi na Smolnej.', 'Przywieź ja na Targowisko. Auto, niy Krystyna.'], etapy: [
            { typ: 'ukradnij', auto: 'suv', kolor: '#f2f2f2', gdzie: P(-560, -330), opis: 'Zabierz białe Iks Pięć ze Smolnej', wina: 3.2 }, { typ: 'zawiez', cel: DZIUPLA, opis: 'Odstaw auto na Targowisko bez policji na ogonie' }], koniec: 'Krystyna sie zapłacze. Weź se jeszcze pierniczka.' },
    ],
};
export const ILE_MISJI = Object.values(MISJE).reduce((s, m) => s + m.length, 0);

export class Misje {
    constructor(sim) {
        this.s = sim; this.nr = {}; this.akt = null; this.przerwa = 0; this.seria = 0;
        for (const k in POSTACIE) { this.nr[k] = 0; const p = POSTACIE[k], [x, z] = p.stoi; sim.piesi.push({ x, z, y: 0, vx: 0, vz: 0, vy: 0, th: 0, v: 0, faza: 0, stan: 'postac', kto: k, lezy: 0, kolory: p.ubior }); }
    }
    // po całej serii misje lecą od nowa za wyższą stawkę
    nast(k) { const m = MISJE[k], n = this.nr[k]; return { ...m[n % m.length], mnoz: 1 + Math.floor(n / m.length) * .5 }; }
    // znaczniki na mapę i do świata: {x, z, kolor, litera, r}
    znaczniki() {
        if (this.akt) { const c = this.cele(); return c.map(([x, z]) => ({ x, z, kolor: '#ffcc00', r: 3.2, cel: true })); }
        return Object.entries(POSTACIE).map(([k, p]) => ({ x: p.stoi[0], z: p.stoi[1], kolor: p.kolor, litera: p.litera, r: 2.6, kto: k }));
    }
    cele() {
        const a = this.akt, e = a && a.e; if (!e || a.dialog) return [];
        if (e.typ === 'jedz' || e.typ === 'pasazer') return [e.cel]; if (e.typ === 'zawiez') return this.s.g.auto === a.auto ? [e.cel] : [[a.auto.x, a.auto.z]]; if (e.typ === 'ukradnij') return [[a.auto.x, a.auto.z]];
        if (e.typ === 'zbierz') return e.punkty.filter((_, i) => !a.mam.has(i)); if (e.typ === 'wyscig') return e.punkty.slice(a.mam.size, a.mam.size + 1); if (e.typ === 'skoki') return M.skoki.map(([x, z]) => [x, z]).sort((p, q) => hyp(p[0] - this.s.poz().x, p[1] - this.s.poz().z) - hyp(q[0] - this.s.poz().x, q[1] - this.s.poz().z)).slice(0, 2); if (e.typ === 'zniszcz') return a.auta.filter(q => !q.wrak).map(q => [q.x, q.z]); return [];
    }
    zacznij(k) { const d = this.nast(k); this.akt = { kto: k, d, nr: 0, dialog: true, mam: new Set(), auta: [] }; this.s.zdarz('dialog', { kto: k, nazwa: d.nazwa, linie: d.dialog }); }
    poDialogu() { if (!this.akt || !this.akt.dialog) return; this.akt.dialog = false; this.s.zdarz('misja', { nazwa: this.akt.d.nazwa }); this.etap(0); }
    etap(n) {
        const a = this.akt, s = this.s, e = a.d.etapy[n]; if (!e) return this.zalicz(); a.nr = n; a.e = e; a.mam = new Set(); a.czas = e.czas ? this.limit(e) : null; a.skoki = s.stat.rzeka || 0; a.byloN = 0; a.auta = []; a.byloGw = false;
        const nowe = (typ, x, z, th, kolor) => { const o = s.zrobAuto(typ, x, z, th, kolor); o.misji = true; return o; };
        if (e.typ === 'ukradnij') a.auto = nowe(e.auto, ...e.gdzie.slice(0, 3), e.kolor); if (e.typ === 'zniszcz') { a.auta = e.miejsca.map(m => Object.assign(nowe(e.auto, ...m.slice(0, 3), e.kolor), { hp: 45 })); s.g.petardy = Math.max(s.g.petardy, e.petardy); }
        if (e.typ === 'zgub' && s.gwiazdki < e.gw) s.ustawGwiazdki(e.gw); if (e.typ === 'pasazer') { a.pas = s.piesi.find(p => p.kto === e.kto); a.hp0 = null; a.wsiadl = false; }
        s.zdarz('cel', { opis: e.opis, gps: true });
    }
    // sekundy na etap: spokojne 13 m/s po trasie, mnożone przez zapas z misji
    limit(e) {
        const c = this.s.poz(), pk = e.typ === 'skoki' ? e.trasa.slice() : e.punkty ? e.punkty.slice() : [e.cel], poz = e.typ === 'pasazer' ? POSTACIE[e.kto].stoi : [c.x, c.z]; let [x, z] = poz, d = 0;
        while (pk.length) { let i = 0; if (e.typ === 'zbierz') pk.forEach((p, j) => { if (hyp(p[0] - x, p[1] - z) < hyp(pk[i][0] - x, pk[i][1] - z)) i = j; }); const [p] = pk.splice(i, 1); d += M.dlugosc(x, z, p[0], p[1]) + 25; [x, z] = p; }
        return Math.round((16 + d / 13) * e.czas / 5) * 5;
    }
    zalicz() {
        const a = this.akt, s = this.s; this.sprzatnij(); this.nr[a.kto]++; this.seria++; s.stat.misje++; const premia = 1 + Math.min(.5, (this.seria - 1) * .1), ile = Math.round(a.d.nagroda * a.d.mnoz * premia / 10) * 10; this.akt = null; this.przerwa = 2.5; s.g.petardy = Math.max(5, s.g.petardy); s.g.hp = 100;
        s.zarob(ile); s.zdarz('zaliczona', { nazwa: a.d.nazwa, ile, tekst: a.d.koniec, kto: a.kto, seria: this.seria });
    }
    przerwij(dlaczego) { const a = this.akt; if (!a) return; this.sprzatnij(); this.akt = null; this.seria = 0; this.przerwa = 3; this.s.zdarz('nieudana', { nazwa: a.d.nazwa, dlaczego }); }
    sprzatnij() { const a = this.akt; for (const q of [a.auto, ...(a.auta || [])]) if (q) q.misji = false; if (a.pas) { const p = a.pas; p.wAucie = false; [p.x, p.z] = POSTACIE[p.kto].stoi; } }
    kieruj() { /* auta misji na razie tylko stoją */ }

    krok(c) {
        const s = this.s, a = this.akt; if (this.przerwa > 0) this.przerwa -= 1 / 60;
        if (!a) { if (this.przerwa > 0 || s.padnie || s.gwiazdki) { if (s.gwiazdki) for (const k in POSTACIE) { const [x, z] = POSTACIE[k].stoi; if (hyp(x - c.x, z - c.z) < 4 && (this.ostrz || 0) < s.t) { this.ostrz = s.t + 6; s.zdarz('napis', { t: 'Najpierw zgub policję!' }); } } return; } for (const k in POSTACIE) { const [x, z] = POSTACIE[k].stoi; if (hyp(x - c.x, z - c.z) < (s.g.auto ? 7.5 : 2.8) && (!s.g.auto || s.g.auto.v() < 3)) return this.zacznij(k); } return; }
        if (a.dialog || s.padnie) return; const e = a.e, g = s.g, blisko = (x, z, r) => hyp(x - c.x, z - c.z) < r;
        if (a.czas !== null && !(e.typ === 'pasazer' && !a.wsiadl)) { a.czas -= 1 / 60; if (a.czas <= 0) return this.przerwij('Za wolno!'); }
        if (a.auto && a.auto.wrak || a.auto && a.auto.usun) return this.przerwij('Auto poszło na złom');
        if (e.typ === 'jedz') { if (blisko(...e.cel, 4) && (!g.auto || g.auto.v() < 6)) this.etap(a.nr + 1); }
        else if (e.typ === 'ukradnij') { if (g.auto === a.auto) { s.przewina(e.wina || 0); a.czyste = a.auto.hp; this.etap(a.nr + 1); } }
        else if (e.typ === 'zawiez') {
            if (blisko(...e.cel, 5) && g.auto === a.auto && a.auto.v() < 3) { if (s.gwiazdki) { if ((this.ostrz || 0) < s.t) { this.ostrz = s.t + 5; s.zdarz('napis', { t: 'Nie z policją na ogonie!' }); } } else { const q = a.auto; g.auto = null; g.x = q.x + 2.2; g.z = q.z; g.th = 0; q.misji = false; q.spi = false; const cale = q.hp / q.d.hp; if (cale > .9) s.zarob(250, 'Bez ryski!'); this.etap(a.nr + 1); } }
        } else if (e.typ === 'zgub') { if (s.gwiazdki === 0) this.etap(a.nr + 1); }
        else if (e.typ === 'zbierz') { e.punkty.forEach(([x, z], i) => { if (!a.mam.has(i) && blisko(x, z, 4)) { a.mam.add(i); s.zdarz('punkt', { n: a.mam.size, z: e.punkty.length }); } }); if (a.mam.size === e.punkty.length) this.etap(a.nr + 1); }
        else if (e.typ === 'wyscig') { const [x, z] = e.punkty[a.mam.size]; if (blisko(x, z, 8)) { a.mam.add(a.mam.size); s.zdarz('punkt', { n: a.mam.size, z: e.punkty.length }); if (a.mam.size === e.punkty.length) this.etap(a.nr + 1); } }
        else if (e.typ === 'skoki') { const n = (s.stat.rzeka || 0) - a.skoki; if (n > a.byloN) { a.byloN = n; s.zdarz('punkt', { n, z: e.ile }); } if (n >= e.ile) this.etap(a.nr + 1); }
        else if (e.typ === 'zniszcz') { const n = a.auta.filter(q => q.wrak).length; if (n > (a.byloN || 0)) { a.byloN = n; s.zdarz('punkt', { n, z: a.auta.length }); } if (n === a.auta.length) this.etap(a.nr + 1); }
        else if (e.typ === 'pasazer') {
            const p = a.pas; if (!a.wsiadl) { if (g.auto && hyp(p.x - c.x, p.z - c.z) < 8 && g.auto.v() < 2) { a.wsiadl = true; p.wAucie = true; a.auto = g.auto; a.hp0 = g.auto.hp; s.zdarz('cel', { opis: e.opis, gps: true }); } else if ((this.ostrz || 0) < s.t) { this.ostrz = s.t + 7; s.zdarz('napis', { t: 'Podjedź autem po pasażera' }); } }
            else { p.x = c.x; p.z = c.z; if (g.auto !== a.auto && !g.blok) { if ((this.ostrz || 0) < s.t) { this.ostrz = s.t + 6; s.zdarz('napis', { t: 'Wracaj do auta, pasażer czeka!' }); } p.x = a.auto.x; p.z = a.auto.z; } else if (a.hp0 - a.auto.hp > a.auto.d.hp * .45) return this.przerwij('Pasażer wysiadł. Trzeba było delikatniej!'); if (g.auto === a.auto && blisko(...e.cel, 5) && g.auto.v() < 3) this.etap(a.nr + 1); }
        }
    }
    // tekst postępu do HUD
    licznik() { const a = this.akt; if (!a || a.dialog || !a.e) return ''; const e = a.e; return e.typ === 'skoki' ? `${a.byloN}/${e.ile}` : e.typ === 'zbierz' || e.typ === 'wyscig' ? `${a.mam.size}/${e.punkty.length}` : e.typ === 'zniszcz' ? `${a.auta.filter(q => q.wrak).length}/${a.auta.length}` : ''; }
}
