// Rajd - modele aut składane z brył (bez plików z modelami). Przód auta = +z, środek na ziemi.
import * as THREE from 'three';
import { AUTA } from './fizyka.js';

// profil z boku: [z, y] od tyłu do przodu; kabina osobno (szyby)
const BRYLY = {
    maluch: { sz: 1.42, kol: .27, os: [-.92, .95], nad: [[-1.5, .32], [-1.52, .72], [-1.3, .86], [.75, .84], [1.42, .7], [1.5, .34]], kab: [[-1.2, .84], [-.85, 1.34], [.3, 1.34], [.82, .82]] },
    poldek: { sz: 1.66, kol: .31, os: [-1.25, 1.28], nad: [[-2.05, .34], [-2.08, .9], [-1.7, .95], [.85, .88], [2.0, .68], [2.08, .34]], kab: [[-1.85, .93], [-1.0, 1.4], [.1, 1.4], [.95, .86]], spoj: [-1.95, 1.0, .1] },
    impreza: { sz: 1.76, kol: .33, os: [-1.27, 1.3], nad: [[-2.1, .32], [-2.12, .92], [-1.25, .96], [.85, .9], [1.95, .76], [2.12, .32]], kab: [[-1.35, .94], [-.8, 1.4], [.15, 1.4], [.95, .88]], spoj: [-1.95, 1.32, .4], wlot: 1 },
    foka: { sz: 1.76, kol: .33, os: [-1.2, 1.28], nad: [[-1.88, .32], [-1.9, .95], [.85, .9], [1.85, .74], [2.0, .32]], kab: [[-1.85, .93], [-1.5, 1.44], [.05, 1.44], [.95, .88]], spoj: [-1.75, 1.52, .12] },
    buggy: { sz: 1.5, kol: .44, os: [-1.15, 1.25], nad: [[-1.5, .5], [-1.4, .85], [.5, .78], [1.6, .66], [1.7, .48]], rama: 1 },
};

const numer = {};
function naklejka(n) {
    if (numer[n]) return numer[n];
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill();
    g.fillStyle = '#111'; g.font = '900 66px Arial'; g.textAlign = 'center'; g.fillText(n, 64, 76);
    g.font = '900 20px Arial'; g.fillText('HLYW', 64, 104);
    return numer[n] = new THREE.CanvasTexture(c);
}
const NUMERY = { maluch: 126, poldek: 15, impreza: 555, foka: 7, buggy: 42 };

export function zrobAuto(typ, kolor, duch = false, noc = false) {
    const b = BRYLY[typ] || BRYLY.impreza, grupa = new THREE.Group(), nad = new THREE.Group();
    const mat = (color, o = {}) => duch
        ? new THREE.MeshBasicMaterial({ color: duch, transparent: true, opacity: .3, depthWrite: false })
        : new THREE.MeshStandardMaterial({ color, roughness: .45, metalness: .15, ...o });
    const lak = mat(kolor || AUTA[typ].kolor, { roughness: .28, metalness: .3 }), szyba = mat('#101820', { roughness: .1, metalness: .6 });
    const ciemny = mat('#17181b', { roughness: .8, metalness: 0 }), felga = mat(typ === 'impreza' ? '#d8a520' : '#c9ccd2', { metalness: .6 });
    const siatka = (geo, m, x = 0, y = 0, z = 0, g = nad) => {
        const s = new THREE.Mesh(geo, m); s.position.set(x, y, z); s.castShadow = !duch; g.add(s); return s;
    };
    const bryla = (pkt, szer, m) => {
        const k = new THREE.Shape(); pkt.forEach(([z, y], i) => i ? k.lineTo(z, y) : k.moveTo(z, y)); k.closePath();
        const g = new THREE.ExtrudeGeometry(k, { depth: szer - .12, bevelEnabled: true, bevelSize: .05, bevelThickness: .06, bevelSegments: 2 });
        g.translate(0, 0, -(szer - .12) / 2); g.rotateY(-Math.PI / 2);
        return siatka(g, m);
    };
    const pudlo = (x, y, z, m, ...p) => siatka(new THREE.BoxGeometry(x, y, z), m, ...p);

    bryla(b.nad, b.sz, lak);
    const tyl = b.nad[0][0], przod = b.nad[b.nad.length - 1][0];
    if (b.kab) {
        bryla(b.kab, b.sz - .22, szyba);
        // dach w kolorze i słupki
        const [d1, d2] = [b.kab[1], b.kab[2]];
        pudlo(b.sz - .2, .07, d2[0] - d1[0] + .12, lak, 0, d1[1] + .03, (d1[0] + d2[0]) / 2);
        for (const x of [-1, 1]) {
            pudlo(.05, d1[1] - .85, .1, lak, x * (b.sz / 2 - .13), (d1[1] + .87) / 2, (d1[0] + d2[0]) / 2 - .1);
            pudlo(.2, .13, .12, lak, x * (b.sz / 2 + .06), .98, b.kab[3][0] - .25);      // lusterka
        }
    }
    if (b.rama) {
        const rura = (a, c) => {
            const v = new THREE.Vector3().subVectors(new THREE.Vector3(...c), new THREE.Vector3(...a));
            const s = siatka(new THREE.CylinderGeometry(.045, .045, v.length(), 6), ciemny, ...a.map((q, i) => (q + c[i]) / 2));
            s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
        };
        for (const x of [-.55, .55]) { rura([x, .8, -1.1], [x, 1.55, -.5]); rura([x, 1.55, -.5], [x, 1.5, .15]); rura([x, 1.5, .15], [x, .75, .75]); }
        for (const z of [[-.5, 1.55], [.15, 1.5]]) rura([-.55, z[1], z[0]], [.55, z[1], z[0]]);
        pudlo(.9, .5, .5, ciemny, 0, 1, -.35); siatka(new THREE.SphereGeometry(.2, 10, 8), mat('#e5322d'), 0, 1.32, -.25);
        pudlo(.8, .3, .5, felga, 0, .85, -1.35);
    }
    if (b.spoj) {
        pudlo(b.sz - .05, .05, .34, lak, 0, b.spoj[1], b.spoj[0]);
        for (const x of [-.55, .55]) pudlo(.05, b.spoj[2], .2, ciemny, x, b.spoj[1] - b.spoj[2] / 2, b.spoj[0] + .05);
    }
    if (b.wlot) pudlo(.6, .1, .4, ciemny, 0, .93, 1.15);
    pudlo(b.sz - .1, .12, .1, ciemny, 0, .38, przod + .04); pudlo(b.sz - .1, .14, .1, ciemny, 0, .4, tyl - .04);
    // światła
    const swP = duch ? lak : new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff3c4', emissiveIntensity: noc ? 1.6 : .35 });
    const swT = duch ? lak : new THREE.MeshStandardMaterial({ color: '#7a0d0d', emissive: '#ff1a1a', emissiveIntensity: .25 });
    for (const x of [-1, 1]) {
        const s = siatka(new THREE.CylinderGeometry(.11, .11, .08, 12), swP, x * (b.sz / 2 - .25), .6, przod - .01); s.rotation.x = Math.PI / 2;
        pudlo(.3, .13, .06, swT, x * (b.sz / 2 - .24), .7, tyl - .04);
        if (!duch) {
            const n = siatka(new THREE.CircleGeometry(.24, 20), new THREE.MeshStandardMaterial({ map: naklejka(NUMERY[typ]), transparent: true, roughness: .6 }), x * (b.sz / 2 + .008), .64, -.12);
            n.rotation.y = x * Math.PI / 2; n.castShadow = false;
            const p = pudlo(.012, .07, (przod - tyl) * .8, mat(typ === 'impreza' ? '#ffcc00' : typ === 'maluch' ? '#fff' : '#e5322d'), x * (b.sz / 2 + .002), .42, 0);
            p.castShadow = false;
        }
    }
    // chlapacze i podniesione nadwozie - rajdowy prześwit, koła widać też z kamery za autem
    for (const x of [-1, 1]) pudlo(.26, .26, .03, mat('#c92a2a'), x * (b.sz / 2 - .08), .22, b.os[0] - b.kol - .1);
    const zaw = new THREE.Group(); zaw.position.y = .11; zaw.add(nad); grupa.add(zaw);

    const kola = [], opona = new THREE.CylinderGeometry(b.kol + .02, b.kol + .02, .25, 18), srodek = new THREE.CylinderGeometry(b.kol * .62, b.kol * .62, .265, 8);
    opona.rotateZ(Math.PI / 2); srodek.rotateZ(Math.PI / 2);
    for (const z of [b.os[1], b.os[0]]) for (const x of [1, -1]) {
        const k = new THREE.Group(), w = new THREE.Group();
        siatka(opona, ciemny, 0, 0, 0, w); siatka(srodek, felga, 0, 0, 0, w);
        k.add(w); k.position.set(x * (b.sz / 2 - .03), b.kol + .02, z); k.userData = { w, przod: z > 0, r: b.kol + .02 };
        grupa.add(k); kola.push(k);
    }
    grupa.userData = { nad, kola, swT, sz: b.sz, przod, tyl };
    return grupa;
}

export function sprzataj(ob) {
    ob.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        for (const m of [].concat(o.material || [])) { if (m.map && !Object.values(numer).includes(m.map)) m.map.dispose(); m.dispose(); }
    });
}
