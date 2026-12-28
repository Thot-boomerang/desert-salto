// node test.mjs : vérifie la conduite, les figures, les chutes et le retour sur la moto.
import assert from 'node:assert/strict'
import * as THREE from './vendor/three.module.js'
import { Pilote, ARTICULATIONS, guider, multiplier } from './js/physique.js'
import { MEGAS, RAILS, OBJETS, DEPARTS, hauteur, MONTAGNES, VOITURES, placeVoiture, DECORS, TREMPLINS, CAISSES, obstacleProche, placeObjet } from './js/monde.js'

const rien = { vrille: 0, gaz: 0, frein: 0, dir: 0, pitch: 0, roll: 0, saut: false, nitro: false, pose: 0, camera: 0 }
const nouveau = () => {
  const ev = []
  const p = new Pilote((nom, d) => ev.push([nom, d]), () => ARTICULATIONS.map((_, i) => p.c.clone().add(new THREE.Vector3(Math.sin(i) * 0.3, i * 0.08, Math.cos(i) * 0.3))))
  p.ev = ev; p.immunite = 0
  return p
}
const avancer = (p, s, e, fin = () => false) => { for (let i = 0; i < s * 120; i++) { p.pas(1 / 120, typeof e === 'function' ? e(p) : { ...rien, ...e }); assert.ok(Number.isFinite(p.c.x + p.c.y + p.v.length() + p.q.w), 'NaN'); if (fin(p)) return i / 120 } return s }
const cap = (d) => Math.atan2(d.dx, d.dz)

{ // à plat : ça accélère et ça reste au sol
  const p = nouveau(); p.placer(-58, -7, Math.PI / 2); avancer(p, 1.5, { gaz: 1 })
  assert.equal(p.mode, 'roule'); assert.ok(p.v.length() > 15, `vitesse ${p.v.length()}`)
}
for (const [i, m] of MEGAS.entries()) { // chaque méga tremplin envoie loin, et se pose
  const p = nouveau(); p.placer(m.x + m.dx * 2, m.z + m.dz * 2, cap(m))
  avancer(p, 12, { gaz: 1 }, () => p.mode === 'air' && p.c.y < m.T * 0.6 && Math.hypot(p.c.x - m.x, p.c.z - m.z) > 80)
  const vol = avancer(p, 12, { gaz: 1 }, () => p.mode !== 'air')
  console.log(`méga ${i} : vol ${vol.toFixed(1)} s, ${p.v.length().toFixed(0)} m/s, ${p.mode}, ${p.ev.map(([n, d]) => n + (d?.pts ?? '')).join(' ')}`)
  assert.ok(vol > 2.5); assert.equal(p.mode, 'roule')
}
for (const [nom, e, attendu] of [['arrière', { pitch: -1 }, 'Backflip'], ['avant', { pitch: 1 }, 'Frontflip'], ['vrille', { vrille: 1 }, 'Vrille 360'], ['tonneau', { roll: 1 }, 'Tonneau'], ['superman', { pose: 1 }, 'Superman'], ['poirier', { pose: 4 }, 'Poirier'], ['style', { style: true }, 'Superman'], ['stick de côté', { stickY: 1 }, 'Vrille 360']]) {
  const p = nouveau(), m = MEGAS[1]; p.placer(m.x + m.dx * 2, m.z + m.dz * 2, cap(m))
  avancer(p, 12, { gaz: 1 }, () => p.mode === 'air' && Math.hypot(p.c.x - m.x, p.c.z - m.z) > 90)
  avancer(p, 0.1, {}); avancer(p, 1.3, e); avancer(p, 8, {}, () => p.mode !== 'air')
  const f = p.ev.filter(([n]) => n === 'figure').at(-1)?.[1]
  console.log(nom, p.mode, f); assert.ok(f?.noms.includes(attendu), nom); assert.ok(p.score >= f.pts)
}
{ // mal posé = chute, aucun point ; puis debout, à pied, et de nouveau en selle
  const p = nouveau(); p.placer(-58, -7, Math.PI / 2); p.c.y += 1; p.v.set(15, 0, 0); p.q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 3)); p.mode = 'air'; p.debutVol()
  avancer(p, 3, {}, () => p.mode !== 'air')
  const versMoto = (p) => ({ ...rien, gaz: 1, camera: Math.atan2(p.c.x - p.pied.x, p.c.z - p.pied.z) })
  assert.equal(p.mode, 'chute'); assert.equal(p.score, 0)
  avancer(p, 8, rien, () => p.mode === 'debout'); assert.equal(p.mode, 'debout')
  const s = avancer(p, 20, versMoto, () => p.mode === 'roule'); assert.equal(p.mode, 'roule'); console.log(`remonté en ${s.toFixed(1)} s`)
  avancer(p, 2, { gaz: 1 }); assert.ok(p.v.length() > 8)
}
{ // deux coups de pied font tomber, un seul non, et l'auteur est connu
  const p = nouveau(); p.placer(0, 30, 0); p.immunite = 0; p.encaisser('b', 1, 1, 0); assert.equal(p.mode, 'roule')
  p.encaisser('b', 1, 1, 0); assert.equal(p.mode, 'chute'); assert.equal(p.ev.at(-1)[1].par, 'b')
}
{ // choc : le plus lent tombe, le plus rapide reste
  const lent = nouveau(); lent.placer(0, 30, 0); lent.immunite = 0
  lent.pas(1 / 120, rien, [{ id: 'r', surMoto: true, c: lent.c.clone().add(new THREE.Vector3(1, 0, 0)), v: new THREE.Vector3(-25, 0, 0) }]); assert.equal(lent.mode, 'chute')
  const vite = nouveau(); vite.placer(0, 30, Math.PI / 2); vite.immunite = 0; vite.v.set(25, 0, 0)
  vite.pas(1 / 120, rien, [{ id: 'r', surMoto: true, c: vite.c.clone().add(new THREE.Vector3(1, 0, 0)), v: new THREE.Vector3() }]); assert.equal(vite.mode, 'roule')
}
for (const [i, r] of RAILS.entries()) { // chaque rail s'accroche et paie
  const p = nouveau(), d = new THREE.Vector3(...r.b).sub(new THREE.Vector3(...r.a)).normalize()
  p.placer(r.a[0], r.a[2], Math.atan2(d.x, d.z)); p.c.set(...r.a).addScaledVector(d, 1); p.c.y += 1.2; p.v.copy(d).multiplyScalar(14); p.mode = 'air'; p.debutVol()
  avancer(p, 1, {}, () => p.mode === 'grind'); assert.equal(p.mode, 'grind', `rail ${i}`)
  avancer(p, 12, {}, () => p.mode === 'roule' || p.mode === 'chute'); assert.ok(p.ev.some(([n, d]) => n === 'figure' && d.noms.includes('Grind')), `rail ${i} ${p.mode}`)
}
for (const [i, M] of MONTAGNES.entries()) { // on arrive en haut de chaque montagne par la route
  const u = [Math.cos(M.a), Math.sin(M.a)], p = nouveau(); p.placer(u[0] * 140 - u[1] * 24, u[1] * 140 + u[0] * 24, Math.atan2(u[0], u[1]))
  const s = avancer(p, 30, { gaz: 1 }, () => Math.hypot(p.c.x, p.c.z) > 262); console.log(`montagne ${i} : ${s.toFixed(1)} s, y=${p.c.y.toFixed(0)}/${M.H}`)
  assert.ok(s < 30 && p.c.y > M.H * 0.85, `montagne ${i}`)
}
{ // conduite au hasard : ni NaN, ni passage sous le sol
  let r = 1; const h = () => (r = (r * 16807) % 2147483647) / 2147483647
  for (const d of DEPARTS) {
    const p = nouveau(); p.placer(d.x, d.z, d.cap); let e = rien
    avancer(p, 90, (p) => { if (h() < 0.02) e = { ...rien, gaz: h() < 0.85 ? 1 : 0, dir: h() < 0.4 ? h() * 2 - 1 : 0, vrille: h() < 0.2 ? 1 : 0, roll: h() < 0.2 ? 1 : 0, pitch: h() < 0.3 ? h() * 2 - 1 : 0, saut: h() < 0.3, nitro: h() < 0.1, pose: h() < 0.1 ? 4 : 0 }; assert.ok(p.c.y > hauteur(p.c.x, p.c.z) - 1.2, `sous le sol ${p.c.y} ${hauteur(p.c.x, p.c.z)} ${p.mode}`); return p.mode === 'debout' ? { ...rien, gaz: 1, camera: Math.atan2(p.c.x - p.pied.x, p.c.z - p.pied.z) } : e })
    console.log('hasard', p.score, p.ev.filter(([n]) => n === 'chute').length, 'chutes')
  }
}
{ // Furie : lancée au début d'un très gros saut elle paie ; lancée trop tard, c'est la chute et zéro point ; elle ne change pas la trajectoire
  const { FURIES, scene, DUREE_FURIE } = await import('./js/furies.js')
  const saut = (attente, mana = 1) => {
    const p = nouveau(), m = MEGAS[1]; p.placer(m.x + m.dx * 2, m.z + m.dz * 2, cap(m)); p.mana = mana
    avancer(p, 12, { gaz: 1 }, () => p.mode === 'air' && Math.hypot(p.c.x - m.x, p.c.z - m.z) > 90); avancer(p, attente, {}); const prevu = p.tempsDeVol(); avancer(p, 0.05, { saut: true }); const n = p.furie?.n; avancer(p, 1, {}); const c = p.c.clone(); avancer(p, 8, {}, () => p.mode !== 'air')
    return { p, c, n, prevu, f: p.ev.filter(([k]) => k === 'figure').at(-1)?.[1] }
  }
  const bon = saut(0.15), sans = saut(0.15, 0), tard = saut(1.6)
  assert.ok(bon.prevu > DUREE_FURIE); assert.equal(bon.p.mode, 'roule'); assert.ok(bon.f.furie && bon.f.pts >= 5000 && bon.p.mana === 0); assert.ok(bon.c.distanceTo(sans.c) < 0.3, 'la Furie change le saut'); assert.ok(!sans.f?.furie)
  assert.equal(tard.p.mode, 'chute'); assert.equal(tard.p.score, 0); assert.ok(tard.p.ev.some(([k, d]) => k === 'chute' && d.furie))
  const p = nouveau(), vues = new Set(); let avant = 0; for (let k = 0; k < 200; k++) { p.lancerFurie(); assert.notEqual(p.furie.n, avant); avant = p.furie.n; vues.add(avant) } assert.equal(vues.size, FURIES.length)
  for (let n = 1; n <= FURIES.length; n++) for (const t of [0, 1]) { const o = scene(n, t); for (const m of [o.tout, o.moto, o.pilote]) assert.ok(m.p.length() < 1e-6 && Math.abs(m.q.w) > 0.9999, `Furie ${n} : pas en selle à ${t}`) }
  console.log('Furies : bon,', bon.prevu.toFixed(1), 's de vol')
}
{ // une voiture renverse ; hors de la route, non
  const p = nouveau(), a = placeVoiture(VOITURES[0], 3, {}); p.temps = 0; p.placer(a.x, a.z, 0); p.immunite = 0
  avancer(p, 2.5, rien); assert.equal(p.mode, 'roule'); avancer(p, 1, rien, () => p.mode === 'chute'); assert.equal(p.mode, 'chute')
}
for (const d of DECORS) assert.ok(TREMPLINS.every((t) => Math.hypot(t.x - d.x, t.z - d.z) > 9), 'tremplin dans un décor')
for (const c of CAISSES) assert.ok(Number.isFinite(c.y))
assert.ok(OBJETS.every((o) => Number.isFinite(o.y) && !obstacleProche(o.x, o.y, o.z, 0.8)), 'objet dans un obstacle')
{ // armes : 8 balles d'affilée ou une roquette font tomber, 4 balles non ; à terre on ne se fait pas mitrailler
  for (const [genre, nb, mode] of [[2, 4, 'roule'], [2, 9, 'chute'], [3, 1, 'chute']]) { const p = nouveau(); p.placer(-58, 0, 0); p.immunite = 0; for (let i = 0; i < nb; i++) { p.encaisser('x', genre, 1, 0); avancer(p, 0.09, {}) } assert.equal(p.mode, mode, `${nb} coups de genre ${genre}`) }
  const p = nouveau(); p.mode = 'debout'; p.immunite = 0; p.encaisser('x', 2, 1, 0); assert.equal(p.mode, 'debout')
}
{ // le stick poussé en avant AVANT le décollage lance quand même le salto avant ; la touche des gaz tenue, non
  for (const [avant, e, attendu] of [[{ gaz: 1, stick: 1 }, { stick: 1 }, 'Frontflip'], [{ gaz: 1, stick: -1 }, { stick: -1 }, 'Backflip'], [{ gaz: 1, pitch: 1 }, { gaz: 1, pitch: 1 }, null]]) {
    const p = nouveau(), m = MEGAS[1]; p.placer(m.x + m.dx * 70, m.z + m.dz * 70, cap(m)); p.v.set(m.dx * 36, 0, m.dz * 36)
    avancer(p, 5, avant, () => p.mode === 'air' && Math.hypot(p.c.x - m.x, p.c.z - m.z) > 90); avancer(p, 1.4, e); avancer(p, 8, {}, () => p.mode !== 'air')
    const f = p.ev.filter(([n]) => n === 'figure').at(-1)?.[1]; assert.equal(p.mode, 'roule'); assert.equal(f.noms.find((x) => x.endsWith('flip')) ?? null, attendu)
  }
}
{ // combos : plus il y a de figures, plus chacune rapporte ; ça s'enchaîne d'un saut à l'autre et une chute casse tout
  assert.deepEqual([1, 2, 3, 4, 20].map(multiplier), [1, 1.5, 2, 2.5, 5])
  const sauter = (p, e) => { const m = MEGAS[1]; p.placer(m.x + m.dx * 2, m.z + m.dz * 2, cap(m)); avancer(p, 12, { gaz: 1 }, () => p.mode === 'air' && Math.hypot(p.c.x - m.x, p.c.z - m.z) > 90); avancer(p, 0.1, {}); avancer(p, 1.3, e); avancer(p, 8, {}, () => p.mode !== 'air'); return p.ev.filter(([n]) => n === 'figure').at(-1)[1] }
  const seul = sauter(nouveau(), { pitch: -1 }), p = nouveau(), mele = sauter(p, { pitch: -1, pose: 1 })
  console.log(seul.pts, mele.pts, mele.noms, mele.bonus); assert.ok(mele.noms.includes('Backflip') && mele.noms.includes('Superman')); assert.ok(mele.pts > seul.pts * 1.7)
  assert.equal(p.chaine, 2); p.tours = { x: 0, y: 6.3, z: 0 }; p.tPose.fill(0); assert.equal(p.bilan().total, 3); p.tours = { x: -6.3, y: 0, z: 0 }; assert.equal(p.bilan().total, 2, 'refaire la même chose')
  avancer(p, 4, {}); assert.equal(p.chaine, 0, 'retombe'); p.chaine = 4; p.tomber(); assert.equal(p.chaine, 0)
}
{ // rampes, rails et poteaux sont solides
  const essai = (x, z, cap, v, t = 1.2) => { const p = nouveau(); p.placer(x, z, cap); p.v.set(Math.sin(cap) * v, 0, Math.cos(cap) * v); let haut = 0; avancer(p, t, { gaz: 1 }, () => { haut = Math.max(haut, p.c.y); return p.mode === 'chute' }); return Object.assign(p, { haut }) }
  assert.ok(essai(54, -10, Math.PI / 2, 8).c.x < 62, 'rail traversé'); assert.equal(essai(54, -10, Math.PI / 2, 25).mode, 'chute', 'rail à fond')
  const dos = essai(24, -25, -Math.PI / 2, 9); assert.ok(dos.c.x > 16.9 && dos.haut < 2, 'dos du tremplin traversé')
  assert.ok(essai(7.5, 58, 0, 9).c.z < 66, 'poteau traversé'); assert.ok(essai(-58, -7, Math.PI / 2, 20).mode !== 'chute', 'une rampe normale se monte')
}
{ // figure de style : une autre à chaque appui, et tenue avant le décollage elle ne part pas
  const p = nouveau(); p.placer(-58, 0, 0); p.mode = 'air'; p.debutVol(); p.c.y += 60; const vues = []
  avancer(p, 0.3, { style: true }); assert.equal(p.pose, 0); for (let i = 0; i < 3; i++) { avancer(p, 0.1, {}); avancer(p, 0.2, { style: true }); vues.push(p.pose) } assert.deepEqual(vues, [1, 2, 3])
}
{ // roquette guidée : elle touche qui roule tout droit, un écart au dernier moment l'esquive
  const tirer = (esquive) => {
    const p = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(0, 0, 50), c = new THREE.Vector3(6, 1, 55), vc = new THREE.Vector3(0, 0, 24); let min = 1e9
    for (let i = 0; i < 480 && v.dot(c.clone().sub(p)) > 0; i++) { guider(v, p, c, 1.1, 1 / 120); p.addScaledVector(v, 1 / 120); if (esquive && c.distanceTo(p) < 24) vc.applyAxisAngle(new THREE.Vector3(0, 1, 0), 2.2 / 120); c.addScaledVector(vc, 1 / 120); min = Math.min(min, c.distanceTo(p)) } return min
  }
  console.log('roquette', tirer(false).toFixed(2), tirer(true).toFixed(2)); assert.ok(tirer(false) < 1.6); assert.ok(tirer(true) > 2)
}
console.log('tout est bon')

for (let t = 0; t < 9; t++) { // les objets réapparaissent ailleurs, jamais deux au même endroit
  const vus = new Set(OBJETS.map((_, n) => placeObjet(n, t))); assert.equal(vus.size, OBJETS.length); if (t) OBJETS.forEach((_, n) => assert.notEqual(placeObjet(n, t), placeObjet(n, t + 1)))
}
{ // bouclier, étoile, foudre, ressort
  const neuf = () => { const p = nouveau(); p.placer(-58, 0, Math.PI / 2); p.immunite = 0; return p }
  let p = neuf(); p.bouclier = 25; p.encaisser('x', 3, 1, 0); assert.equal(p.mode, 'roule'); p.immunite = 0; p.encaisser('x', 3, 1, 0); assert.equal(p.mode, 'chute')
  p = neuf(); p.etoile = 8; p.encaisser('x', 4, 0, 0); assert.equal(p.mode, 'roule')
  p = neuf(); p.ralenti = 9; avancer(p, 2, { gaz: 1 }); assert.ok(p.v.length() < 12)
  p = neuf(); assert.ok(p.bondir()); avancer(p, 0.5, {}); assert.equal(p.mode, 'air'); avancer(p, 4, {}, () => p.mode !== 'air'); assert.equal(p.mode, 'roule')
}
console.log('pouvoirs : bon')
{ // les bots : ils roulent, sautent, marquent, réagissent aux coups, et ne restent pas coincés
  const { Bot } = await import('./js/bots.js'), { OBJETS, DEPARTS } = await import('./js/monde.js'), dits = []
  const bots = [2, 3, 4].map((n) => { const b = new Bot(`bot-${n}`, n, { joints: () => ARTICULATIONS.map((_, i) => (b?.p.c ?? new THREE.Vector3()).clone().add(new THREE.Vector3(0, i * 0.08, 0))), dire: (m) => dits.push(m.k), libre: () => true, objets: () => OBJETS, ramasser: () => {}, pieges: new Map(), depieger: () => {} }); return b })
  const loin = bots.map(() => 0); let volent = 0
  for (let i = 0; i < 90 * 30; i++) bots.forEach((b, k) => { b.avancer(1 / 30, 1 / 120, 4, []); const d = DEPARTS[b.numero - 1]; loin[k] = Math.max(loin[k], Math.hypot(b.p.c.x - d.x, b.p.c.z - d.z)); volent += b.p.mode === 'air'; assert.ok(Number.isFinite(b.p.c.x + b.p.score)) })
  assert.ok(loin.every((l) => l > 60), 'un bot ne bouge pas'); assert.ok(volent > 300); assert.ok(bots.some((b) => b.p.score > 500))
  const b = bots[0]; b.demarrer(); b.p.immunite = 0; b.entendre({ k: 'coup', a: 'bot-2', g: 3, d: [1, 0] }, 'x'); assert.equal(b.p.mode, 'chute'); b.entendre({ k: 'tombe', par: 'bot-2' }, 'x'); assert.equal(b.p.score, 250)
  console.log('bots : bon')
}
