import * as THREE from '../vendor/three.module.js'
import * as M from './monde.js'
import { Pilote, MODES, GARDE } from './physique.js'
import { creerDecor } from './rendu.js'
import { Avatar, MOTOS, TETES } from './avatar.js'
import { Reseau, profilPropre } from './reseau.js'
import { brancher, activer, lire, souris, manette } from './commandes.js'
import { demarrerSon, Moteur, jouer, couper } from './son.js'

const $ = (id) => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const POINTS_COUP = 250, RETARD = 110 // ms de recul sur les autres joueurs, pour des mouvements fluides
const stocke = (() => { try { return JSON.parse(localStorage.getItem('desert-salto')) } catch { return null } })()
const profil = { ...profilPropre(stocke ?? { moto: Math.floor(Math.random() * 10), tete: Math.floor(Math.random() * 10) }), nom: stocke?.nom ?? '' }
const code = location.hash.slice(1).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)

let phase = 'accueil', reseau = null, depart = 0, fin = 0, dernierBip = 0, decor, moi, avatar, moteur
const autres = new Map(), objetsPris = new Map()

// ---------------------------------------------------------------- mise en place
await new Promise((r) => setTimeout(r, 30))
const canvas = $('vue')
let renderer
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }) } catch (e) { $('chargeTexte').textContent = 'Ton navigateur n’arrive pas à afficher la 3D. Essaie Chrome ou Firefox à jour.'; throw e }
let finesse = Math.min(devicePixelRatio, 1.5)
renderer.setPixelRatio(finesse); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.78; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.15, 4000)
const taille = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() }
addEventListener('resize', taille); taille()
decor = creerDecor(scene, renderer); brancher(canvas)
avatar = new Avatar(scene, { ...profil, nom: profil.nom || 'Toi' })
moi = new Pilote(signaler, () => avatar.J)
const POSE_MENU = { x: -56, z: 8, cap: 2.3 }
moi.placer(POSE_MENU.x, POSE_MENU.z, POSE_MENU.cap)
const vue = { c: moi.c.clone(), q: moi.q.clone(), ac: moi.c.clone(), aq: moi.q.clone() }

// ---------------------------------------------------------------- textes et sons
function rejouer(el) { el.classList.remove('vu'); void el.offsetWidth; el.classList.add('vu') }
function annoncer(t) { $('annonce').textContent = t; rejouer($('annonce')) }
function montrerFigure(haut, gros, bas = '', rate = false) { const f = $('figure'); f.children[0].textContent = haut; f.children[1].textContent = gros; f.children[2].textContent = bas; f.classList.toggle('rate', rate); rejouer(f) }
const pts = (n) => n.toLocaleString('fr-FR')
function signaler(nom, d = {}) {
  if (nom === 'texte') return montrerFigure('', d.gros)
  if (nom === 'figure') { montrerFigure(d.noms.join(' + '), `+${pts(d.pts)}`, d.bonus.join(' · ')); return jouer('figure', Math.min(1, d.pts / 2500)) }
  if (nom === 'chute') {
    const par = d.par && autres.get(d.par)
    montrerFigure(par ? `${par.profil.nom} t’a fait tomber` : '', 'À terre !', '', true); jouer('chute'); secousse = 0.5
    if (phase === 'jeu') reseau?.envoyer({ k: 'tombe', par: d.par ?? '', i_: reseau.id })
    return poussiere(moi.c, 24, 5)
  }
  if (nom === 'pose') { secousse = Math.max(secousse, Math.min(0.35, d.impact * 0.012)); vue.impact = d.impact; poussiere(moi.c, Math.min(26, d.impact * 1.4), 3); return jouer('pose', Math.min(1, d.impact / 18)) }
  if (nom === 'choc' || nom === 'coup') secousse = 0.25
  jouer(nom)
}
function poussiere(c, n, force) {
  const y = M.hauteur(c.x, c.z) + 0.15, g = M.dansParc(c.x, c.z) ? 'beton' : 'poussiere'
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, f = Math.random() * force; decor.souffler(c.x, y, c.z, Math.cos(a) * f, Math.random() * force * 0.5, Math.sin(a) * f, g, 0.5 + Math.random() * 0.5, 0.7 + Math.random() * 0.8) }
}

// ---------------------------------------------------------------- menu
for (const [i, [nom, c]] of MOTOS.entries()) {
  const b = document.createElement('button'); b.type = 'button'; b.style.background = c; b.title = nom; b.setAttribute('aria-label', nom); b.onclick = () => { profil.moto = i; habiller() }; $('motos').append(b)
}
function habiller() {
  $('nomMoto').textContent = MOTOS[profil.moto][0]; $('nomTete').textContent = `${profil.tete + 1}/10`; $('teteCourante').textContent = TETES[profil.tete];
  [...$('motos').children].forEach((b, i) => b.setAttribute('aria-pressed', i === profil.moto))
  avatar.habiller({ ...profil, nom: profil.nom || 'Toi' })
}
$('tetePrec').onclick = () => { profil.tete = (profil.tete + 9) % 10; habiller() }
$('teteSuiv').onclick = () => { profil.tete = (profil.tete + 1) % 10; habiller() }
$('pseudo').value = profil.nom; $('pseudo').oninput = (e) => { profil.nom = e.target.value.trim(); habiller() }
habiller()
$('entrer').textContent = code ? 'Rejoindre le serveur' : 'Créer un serveur'
if (sessionStorage.getItem('perdu')) { sessionStorage.removeItem('perdu'); $('erreur').textContent = 'La connexion avec l’hôte est perdue : la partie s’est arrêtée.' }
$('accueil').onsubmit = async (ev) => {
  ev.preventDefault()
  Object.assign(profil, profilPropre(profil)); $('erreur').textContent = ''; $('entrer').disabled = true; $('entrer').textContent = 'Connexion…'
  try { localStorage.setItem('desert-salto', JSON.stringify(profil)) } catch { /* navigation privée : tant pis */ }
  demarrerSon(); moteur ??= new Moteur()
  const r = new Reseau(recevoir)
  try {
    if (code) { const m = await r.rejoindre(code, profil); reseau = r; majJoueurs(); if (m.phase === 'jeu') commencer(0, m.reste); else ouvrirSalon() }
    else {
      const c = await r.creer(profil, () => ({ phase: phase === 'jeu' ? 'jeu' : 'salon', reste: (fin - performance.now()) / 1000 }))
      reseau = r; history.replaceState(null, '', '#'); $('lien').value = `${location.origin}${location.pathname}#${c}`; ouvrirSalon()
    }
  } catch (e) { $('erreur').textContent = e.message; $('entrer').disabled = false; $('entrer').textContent = code ? 'Rejoindre le serveur' : 'Créer un serveur' }
}
$('copier').onclick = async () => { try { await navigator.clipboard.writeText($('lien').value) } catch { $('lien').select(); document.execCommand('copy') } $('copier').textContent = 'Copié'; setTimeout(() => { $('copier').textContent = 'Copier' }, 1500) }
$('lancer').onclick = () => { const duree = +document.querySelector('[name=duree]:checked').value; reseau.joueurs.forEach((j) => { j.score = 0 }); reseau.envoyer({ k: 'depart', duree }); commencer(3.6, duree) }

function ouvrirSalon(resultats = null) {
  phase = 'salon'; activer(false); $('hud').hidden = true; $('menu').hidden = false; $('accueil').hidden = true; $('salon').hidden = false; $('aide').hidden = false
  document.querySelector('h1').hidden = !!resultats
  $('invitation').hidden = $('hote').hidden = !reseau.hote; $('attente').hidden = reseau.hote
  $('lancer').textContent = resultats ? 'Rejouer' : 'Lancer la partie'
  $('pilotes').hidden = !!resultats; $('podium').hidden = !resultats; if (resultats) $('podium').replaceChildren(...resultats.map((j) => ligne(j, pts(j.score), 'b')))
  moi.placer(POSE_MENU.x, POSE_MENU.z, POSE_MENU.cap); moi.score = 0; vue.ac.copy(moi.c); vue.aq.copy(moi.q); majJoueurs()
}
function ligne(j, droite, balise) { const li = document.createElement('li'), d = document.createElement(balise); li.style.setProperty('--c', MOTOS[j.moto][1]); d.textContent = droite; li.append(j.nom, d); return li }
function majJoueurs() {
  if (!reseau) return
  const ids = new Set(reseau.joueurs.map((j) => j.id))
  for (const [id, a] of autres) if (!ids.has(id)) { a.avatar.retirer(); a.moteur?.arreter(); autres.delete(id) }
  for (const j of reseau.joueurs) {
    if (j.id === reseau.id) { if (avatar.numero !== j.numero) { avatar.numero = j.numero; avatar.habiller(profil) } continue }
    if (!autres.has(j.id)) { const a = new Avatar(scene, j, j.numero); a.racine.visible = false; autres.set(j.id, { id: j.id, profil: j, avatar: a, tampon: [], decalage: Infinity, score: j.score, c: V(), v: V(), q: new THREE.Quaternion(), pied: V(), surMoto: true, immunise: true, moteur: new Moteur() }) }
  }
  $('combien').textContent = `${reseau.joueurs.length}/6`
  $('pilotes').replaceChildren(...reseau.joueurs.map((j, i) => ligne(j, [i === 0 && 'hôte', j.id === reseau.id && 'toi'].filter(Boolean).join(', '), 'small')))
}
const T = (await navigator.keyboard?.getLayoutMap?.().catch(() => null)) ?? new Map([['KeyW', 'z'], ['KeyA', 'q'], ['KeyQ', 'a']])
const k = (c) => (T.get(c) ?? c.slice(3)).toUpperCase()
$('aide').innerHTML = '<table></table><p>La réception doit être droite, sinon tu tombes et tu perds la figure. Passer du parc aux montagnes, et l’inverse, rapporte ×1,5.</p>'
for (const [a, b] of [
  [`${k('KeyW')} ${k('KeyS')} / RT LT`, 'gaz, frein'], [`${k('KeyA')} ${k('KeyD')} / stick`, 'tourner'], [`${k('KeyS')} en l’air / stick bas`, 'backflip'], [`${k('KeyW')} en l’air / stick haut`, 'frontflip'], [`${k('KeyA')} ${k('KeyD')} en l’air / stick`, 'vrille'], [`${k('KeyQ')} ${k('KeyE')} en l’air / LB RB`, 'tonneau'],
  [`${k('KeyR')} ${k('KeyF')} ${k('KeyC')} en l’air / croix`, 'superman, sans les mains, can-can'], ['Espace / A', 'sauter (maintenir pour charger)'], ['Maj / B', 'nitro'], ['Clic gauche / X', 'coup de poing'], ['Clic droit / Y', 'coup de pied'], [`${k('KeyT')} / Select`, 'ramener la moto à toi'], ['Souris / stick droit', 'caméra'], ['M', 'couper le son']
]) { const r = $('aide').firstChild.insertRow(); r.insertCell().textContent = a; r.insertCell().textContent = b }

// ---------------------------------------------------------------- partie
function commencer(decompte, duree) {
  phase = 'jeu'; depart = performance.now() + decompte * 1000; fin = depart + duree * 1000; dernierBip = 4
  const d = M.DEPARTS[(reseau.joueurs.find((j) => j.id === reseau.id)?.numero ?? 1) - 1]
  moi.score = 0; moi.nitro = 1; moi.double = false; moi.placer(d.x, d.z, d.cap); moi.derniere = ''; vue.ac.copy(moi.c); vue.aq.copy(moi.q); cam.yaw = d.cap; cam.ox = cam.oy = 0
  for (const a of autres.values()) a.score = 0
  objetsPris.clear(); decor.objets.forEach((o) => { o.visible = true })
  $('menu').hidden = true; $('aide').hidden = true; $('hud').hidden = false; $('figure').classList.remove('vu'); document.activeElement?.blur(); activer(true); canvas.requestPointerLock?.()?.catch?.(() => {})
}
function terminer(joueurs) { jouer('fin'); ouvrirSalon([...joueurs].sort((a, b) => b.score - a.score)) }
function recevoir(m, de) {
  if (m.k === 'joueurs') return majJoueurs()
  if (m.k === 'perdu') { sessionStorage.setItem('perdu', '1'); return location.reload() }
  if (m.k === 'depart') return commencer(3.6, m.duree)
  if (m.k === 'temps') { const f = performance.now() + m.reste * 1000; if (Math.abs(f - fin) > 250) fin = f; return }
  if (m.k === 'fin') return terminer(m.joueurs)
  const a = autres.get(de); if (!a) return
  if (m.k === 's') {
    const ici = performance.now() - m.t; a.decalage = Math.min(a.decalage + 0.2, ici); a.score = m.n
    let i = a.tampon.length; while (i && a.tampon[i - 1].t > m.t) i--
    a.tampon.splice(i, 0, m); if (a.tampon.length > 30) a.tampon.shift()
  }
  if (m.k === 'coup') { a.avatar.frapper(m.g, m.c); if (m.a === reseau.id && phase === 'jeu') { moi.encaisser(de, m.g, m.d[0], m.d[1]); jouer('coup') } }
  if (m.k === 'tombe' && m.par === reseau.id && phase === 'jeu') { moi.score += POINTS_COUP; montrerFigure(`${a.profil.nom} est à terre`, `+${POINTS_COUP}`); jouer('figure', 0.4) }
  if (m.k === 'objet') prendre(m.n)
}
function prendre(n) { if (!decor.objets[n]) return; decor.objets[n].visible = false; objetsPris.set(n, performance.now() + 20000) }
let attenteCoup = 0
function frapper(genre) {
  if (attenteCoup > 0 || !moi.surMoto || moi.mode === 'monte') return
  attenteCoup = genre ? 0.9 : 0.5
  let cible = null, dmin = genre ? 3.7 : 3
  for (const a of autres.values()) { if (!a.avatar.racine.visible) continue; const d = (a.surMoto ? a.c : a.pied).distanceTo(moi.c); if (d < dmin) { dmin = d; cible = a } }
  const vers = cible ? V().copy(cible.surMoto ? cible.c : cible.pied).sub(moi.c).setY(0).normalize() : V()
  const cote = cible ? (vers.dot(V(1, 0, 0).applyQuaternion(moi.q)) >= 0 ? 1 : -1) : (moi.direction || 1) >= 0 ? 1 : -1
  avatar.frapper(genre, cote); jouer(cible ? 'coup' : 'vent')
  reseau.envoyer({ k: 'coup', a: cible?.id ?? '', g: genre, d: [vers.x, vers.z], c: cote, i_: reseau.id })
}

// ---- envoi de notre position, 20 fois par seconde ; l'hôte tient aussi le chrono
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000
let tick = 0
setInterval(() => {
  if (!reseau) return
  reseau.envoyer({ k: 's', i_: reseau.id, t: Math.round(performance.now()), m: MODES.indexOf(moi.mode), p: moi.c.toArray().map(r2), q: moi.q.toArray().map(r3), v: moi.v.toArray().map(r2), d: r2(moi.direction), o: moi.pose, r: moi.pied.toArray().map(r2), h: r2(moi.capPied), c: r2(moi.course), n: moi.score, i: moi.immunite > 0, g: r2(moi.charge), z: moi.regime > 0.5, u: moi.turbo > 0 })
  if (!reseau.hote || phase !== 'jeu') return
  const reste = (fin - performance.now()) / 1000
  if (reste < -0.4) { reseau.joueurs[0].score = moi.score; const j = reseau.joueurs; reseau.envoyer({ k: 'fin', joueurs: j }); terminer(j) } else if (++tick % 60 === 0) reseau.envoyer({ k: 'temps', reste })
}, 50)

function majAutre(a, dt) {
  const b = a.tampon, visible = phase === 'jeu' && b.length > 0
  a.avatar.racine.visible = visible; if (!visible) { a.surMoto = false; a.immunise = true; a.moteur?.regler(0, 0); return }
  const t = performance.now() - a.decalage - RETARD
  let i = b.length - 1; while (i > 0 && b[i].t > t) i--
  const s = b[i], n = b[i + 1], va = V(...s.v)
  if (n && t > s.t) { const f = (t - s.t) / (n.t - s.t); if (V(...s.p).distanceTo(V(...n.p)) < 12) { a.c.fromArray(s.p).lerp(V(...n.p), f); a.pied.fromArray(s.r).lerp(V(...n.r), f) } else { a.c.fromArray(n.p); a.pied.fromArray(n.r) } a.q.fromArray(s.q).normalize().slerp(new THREE.Quaternion(...n.q).normalize(), f); a.v.copy(va).lerp(V(...n.v), f) }
  else { a.c.fromArray(s.p).addScaledVector(va, M.borne((t - s.t) / 1000, 0, 0.2)); a.q.fromArray(s.q); if (a.q.lengthSq() < 0.5) a.q.identity(); a.q.normalize(); a.v.copy(va); a.pied.fromArray(s.r) }
  a.surMoto = s.m !== 3 && s.m !== 4; a.immunise = s.i; a.gaz = s.z; a.turbo = s.u; a.mode = MODES[s.m]; a.direction = s.d
  a.avatar.maj(dt, { mode: a.mode, c: a.c, q: a.q, v: a.v, direction: s.d, pose: s.o, pied: a.pied, capPied: s.h, course: s.c, charge: s.g, gaz: s.z }, camera)
  const d = a.c.distanceTo(camera.position), vers = V().copy(a.c).sub(camera.position).normalize().dot(V(1, 0, 0).applyQuaternion(camera.quaternion))
  a.moteur?.regler(a.surMoto ? M.borne((s.z ? 0.5 : 0) + a.v.length() / 70, 0, 1) : 0, a.surMoto ? 0.9 * Math.max(0, 1 - d / 110) ** 2 : 0, vers * 0.7)
}

// ---------------------------------------------------------------- caméra
const cam = { yaw: 0, ox: 0, oy: 0, c: moi.c.clone(), d: 5.4, angle: 0 }
let secousse = 0
function majCamera(dt) {
  if (phase !== 'jeu') { // menu : la moto tourne lentement à droite du panneau
    cam.angle += dt * 0.25
    const a = Math.sin(cam.angle) * 0.75 + 0.75, large = innerWidth > 820
    camera.position.set(moi.c.x + Math.sin(a) * 3.9, moi.c.y + 0.75, moi.c.z + Math.cos(a) * 3.9); camera.lookAt(moi.c.x, moi.c.y + 0.2, moi.c.z)
    if (large) camera.setViewOffset(innerWidth, innerHeight, $('aide').hidden || innerWidth < 1100 ? -220 : -5, 0, innerWidth, innerHeight)
    else camera.clearViewOffset()
    camera.fov = 48; camera.updateProjectionMatrix(); cam.c.copy(moi.c); return
  }
  if (camera.view?.enabled) camera.clearViewOffset()
  cam.ox -= souris.dx * 0.0026; cam.oy = M.borne(cam.oy + souris.dy * 0.0022, -0.55, 1.1); souris.dx = souris.dy = 0
  const aPied = !moi.surMoto, cible = V().copy(aPied ? (moi.mode === 'chute' ? moi.pantin.p[0] : V(0, 1, 0).add(moi.pied)) : vue.c), vh = Math.hypot(moi.v.x, moi.v.z)
  if (!aPied) {
    const f = V(0, 0, 1).applyQuaternion(moi.q), but = vh > 4 ? Math.atan2(moi.v.x, moi.v.z) : f.y ** 2 < 0.7 ? Math.atan2(f.x, f.z) : cam.yaw
    let e = but - cam.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); cam.yaw += e * (1 - Math.exp(-(moi.mode === 'air' ? 2.5 : 5.5) * dt))
    if (souris.depuis > 1.1) { const r = Math.exp(-3 * dt); cam.ox = Math.atan2(Math.sin(cam.ox), Math.cos(cam.ox)) * r; cam.oy *= r }
  }
  if (cam.c.distanceTo(cible) > 25) cam.c.copy(cible)
  cam.c.x = cible.x; cam.c.z = cible.z; cam.c.y += (cible.y - cam.c.y) * (1 - Math.exp(-16 * dt))
  const dv = aPied ? 5 : 5.2 + Math.min(2.2, vh * 0.045) + (moi.mode === 'air' ? 1.1 : 0); cam.d += (dv - cam.d) * (1 - Math.exp(-3 * dt))
  const yaw = cam.yaw + cam.ox, haut = 0.24 + cam.oy, p = camera.position
  p.set(cam.c.x - Math.sin(yaw) * Math.cos(haut) * cam.d, cam.c.y + 0.75 + Math.sin(haut) * cam.d, cam.c.z - Math.cos(yaw) * Math.cos(haut) * cam.d)
  // Un relief entre la caméra et le pilote : elle passe par-dessus.
  for (let i = 1; i <= 5; i++) { const s = i / 5, y = M.hauteur(M.melange(cam.c.x, p.x, s), M.melange(cam.c.z, p.z, s)) + 0.55; p.y = Math.max(p.y, cam.c.y + (y - cam.c.y) / s * (s === 1 ? 1 : 0.9)) }
  secousse *= Math.exp(-6 * dt)
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) p.add(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(secousse * 0.7))
  camera.lookAt(cam.c.x, cam.c.y + 0.7, cam.c.z)
  const fov = 62 + Math.min(16, vh * 0.32) + (moi.turbo > 0 ? 8 : 0); camera.fov += (fov - camera.fov) * (1 - Math.exp(-4 * dt)); camera.updateProjectionMatrix()
}

// ---------------------------------------------------------------- affichage de jeu
const fondCarte = document.createElement('canvas'); fondCarte.width = fondCarte.height = 256
{
  const c = fondCarte.getContext('2d'), d = c.createImageData(256, 256)
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const x = i * 4 - 510, z = j * 4 - 510, h = M.hauteur(x, z), l = M.borne(0.72 + (h - M.hauteur(x - 4, z - 4)) * 0.07, 0.35, 1.2), t = M.lisse(8, 80, h), p = M.dansParc(x, z), o = (j * 256 + i) * 4; const col = p ? [150, 158, 160] : M.piste(x, z) > 0.5 ? [120, 74, 44] : [M.melange(206, 158, t), M.melange(158, 88, t), M.melange(100, 58, t)]; for (let k = 0; k < 3; k++) d.data[o + k] = col[k] * l; d.data[o + 3] = 255 }
  c.putImageData(d, 0, 0)
}
let prochainHud = 0
function majHud(t) {
  if (t < prochainHud) return; prochainHud = t + 80
  const reste = Math.max(0, Math.min(fin - t, fin - depart)) / 1000, s = Math.ceil(reste)
  $('chrono').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('chrono').classList.toggle('presse', s <= 20)
  $('vitesse').textContent = Math.round((moi.surMoto ? moi.v.length() : 0) * 3.6);
  [...$('nitros').querySelectorAll('i')].forEach((e, i) => e.classList.toggle('plein', i < moi.nitro)); $('equilibre').style.setProperty('--v', Math.max(0, moi.stabilite)); $('double').classList.toggle('vu', moi.double)
  const l = [{ ...profil, score: moi.score, moi: true }, ...[...autres.values()].map((a) => ({ ...a.profil, score: a.score }))].sort((a, b) => b.score - a.score)
  $('scores').replaceChildren(...l.map((j) => { const li = ligne(j, pts(j.score), 'b'); if (j.moi) li.className = 'moi'; return li }))
  $('conseil').textContent = moi.mode === 'debout' && moi.t > 0.6 ? `Cours jusqu’à ta moto (ou ${manette.utilisee ? 'Select' : k('KeyT')} pour la ramener)` : ''
  const c = $('carte').getContext('2d'), R = 95, e = 0.36 // px par mètre
  c.save(); c.clearRect(0, 0, 190, 190); c.beginPath(); c.arc(R, R, R, 0, 7); c.clip(); c.fillStyle = '#8a5a38'; c.fillRect(0, 0, 190, 190); c.translate(R, R); c.rotate(cam.yaw + cam.ox + Math.PI)
  const p = moi.surMoto ? moi.c : moi.pied
  c.drawImage(fondCarte, (-512 - p.x) * e, (-512 - p.z) * e, 1024 * e, 1024 * e)
  const point = (x, z, r, col) => { let dx = (x - p.x) * e, dz = (z - p.z) * e; const d = Math.hypot(dx, dz); if (r > 4 && d > 87) { dx *= 87 / d; dz *= 87 / d } c.fillStyle = col; c.beginPath(); c.arc(dx, dz, r, 0, 7); c.fill() }
  M.OBJETS.forEach((o, i) => { if (!objetsPris.has(i)) point(o.x, o.z, 2.8, o.type === 'x2' ? '#ffcf3a' : '#5ab0ff') })
  c.strokeStyle = '#fff'; c.lineWidth = 2
  for (const a of autres.values()) if (a.avatar.racine.visible) { point(a.c.x, a.c.z, 6, MOTOS[a.profil.moto][1]); c.stroke() }
  if (!moi.surMoto) { point(moi.c.x, moi.c.z, 5, '#fff') }
  c.rotate(-(cam.yaw + cam.ox + Math.PI)); c.rotate(-cam.ox); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 3); c.lineTo(-6, 7); c.fill(); c.restore()
}

// ---------------------------------------------------------------- effets
let resteP = 0
function traces(dt, p) { // poussière sous les roues, flammes de nitro, étincelles de grind
  const vh = p.v.length(), ar = V(0, 0, -0.75).applyQuaternion(p.q).add(p.c)
  if (p.mode === 'roule' && vh > 5 && Math.random() < dt * Math.min(75, vh * 2.6) * (M.dansParc(p.c.x, p.c.z) ? 0.25 : 1)) decor.souffler(ar.x + (Math.random() - 0.5) * 0.3, M.hauteur(ar.x, ar.z) + 0.15, ar.z + (Math.random() - 0.5) * 0.3, p.v.x * 0.18 + Math.random() - 0.5, 0.7 + Math.random() * 1.4, p.v.z * 0.18 + Math.random() - 0.5, M.dansParc(p.c.x, p.c.z) ? 'beton' : 'poussiere', 0.45 + Math.random() * 0.5, 0.8 + Math.random() * 0.9)
  if (p.turbo > 0 || p.turbo === true) for (let i = 0; i < 2; i++) { const o = V(-0.13, 0.17, -0.88).applyQuaternion(p.q).add(p.c), d = V(0, 0.05, -1).applyQuaternion(p.q); decor.souffler(o.x, o.y, o.z, p.v.x + d.x * 7 + Math.random() - 0.5, p.v.y + d.y * 7 + Math.random() - 0.5, p.v.z + d.z * 7 + Math.random() - 0.5, i ? 'bleu' : 'feu', 0.28, 0.16 + Math.random() * 0.12) }
  if (p.mode === 'grind') for (let i = 0; i < 3; i++) decor.souffler(p.c.x, p.c.y - 0.6, p.c.z, p.v.x * 0.4 + (Math.random() - 0.5) * 4, Math.random() * 3, p.v.z * 0.4 + (Math.random() - 0.5) * 4, 'etincelle', 0.09, 0.35)
}

// ---------------------------------------------------------------- boucle
const PAS = 1 / 120, RIEN = { gaz: 0, frein: 0, dir: 0, pitch: 0, roll: 0, saut: false, nitro: false, pose: 0, camera: 0 }
let avant = performance.now(), accu = 0, mesure = { t: 0, n: 0 }
function image(t) {
  const dt = Math.min(0.1, Math.max(0.0001, (t - avant) / 1000)); avant = t
  const jeu = phase === 'jeu', e = lire(dt, !moi.surMoto), lance = jeu && t >= depart && t < fin
  if (jeu) {
    const c = Math.ceil((depart - t) / 1000); if (c !== dernierBip && c <= 3 && c >= 0) { dernierBip = c; annoncer(c || 'Go !'); jouer(c ? 'bip' : 'go') }
    if (e.muet) montrerFigure('', couper() ? 'Son coupé' : 'Son remis'); if (e.aide) $('aide').hidden = !$('aide').hidden
    attenteCoup -= dt
    if (lance) { if (e.poing) frapper(0); if (e.pied) frapper(1); if (e.reprendre) moi.recuperer() }
    const entrees = lance ? { ...e, camera: cam.yaw + cam.ox } : { ...RIEN }, rivaux = [...autres.values()]
    accu += dt
    while (accu >= PAS) { accu -= PAS; vue.ac.copy(moi.c); vue.aq.copy(moi.q); moi.pas(PAS, entrees, rivaux); entrees.nitro = false }
    const f = accu / PAS
    if (vue.ac.distanceTo(moi.c) > 3) { vue.ac.copy(moi.c); vue.aq.copy(moi.q) }
    vue.c.lerpVectors(vue.ac, moi.c, f); vue.q.slerpQuaternions(vue.aq, moi.q, f)
    const pos = moi.surMoto ? moi.c : moi.pied
    if (lance) M.OBJETS.forEach((o, i) => {
      if (objetsPris.has(i) || (moi.surMoto ? 2.3 : 1.6) < Math.hypot(pos.x - o.x, pos.y - o.y + (moi.surMoto ? 0.2 : 1), pos.z - o.z)) return
      if (o.type === 'nitro') { if (moi.nitro >= 3) return; moi.nitro++; montrerFigure('', '+1 nitro') } else { if (moi.double) return; moi.double = true; montrerFigure('', 'Prochaine figure ×2') }
      prendre(i); jouer('objet'); reseau.envoyer({ k: 'objet', n: i, i_: reseau.id })
    })
    for (const [i, quand] of objetsPris) if (t > quand) { objetsPris.delete(i); decor.objets[i].visible = true }
    traces(dt, moi); for (const a of autres.values()) if (a.avatar.racine.visible) traces(dt, a)
  } else { vue.c.copy(moi.c); vue.q.copy(moi.q) }
  avatar.maj(dt, { mode: moi.mode, c: vue.c, q: vue.q, v: moi.v, direction: moi.direction, pose: moi.pose, pied: moi.pied, capPied: moi.capPied, course: moi.course, pantin: moi.mode === 'chute' ? moi.pantin : null, charge: moi.charge, gaz: e.gaz, impact: vue.impact, repos: !jeu }, camera)
  for (const a of autres.values()) majAutre(a, dt)
  moteur?.regler(moi.regime, jeu ? (moi.surMoto ? 0.8 : 0.15) : 0)
  majCamera(dt); decor.maj(dt, camera, moi.surMoto ? moi.c : moi.pied); if (jeu) majHud(t)
  renderer.render(scene, camera)
  // Ordinateur à la peine : on baisse un peu la finesse de l'image, puis les ombres.
  mesure.t += dt; if (++mesure.n >= 90) {
    const ips = mesure.n / mesure.t; mesure = { t: 0, n: 0 }
    if (ips < 48 && !document.hidden) { if (finesse > 0.65) { finesse = Math.max(0.6, finesse * 0.82); renderer.setPixelRatio(finesse); taille() } else if (ips < 30) renderer.shadowMap.autoUpdate = false }
  }
}
renderer.compile(scene, camera)
renderer.setAnimationLoop(image)
$('menu').hidden = false; $('chargement').style.opacity = 0; setTimeout(() => $('chargement').remove(), 500)
if (!profil.nom) $('pseudo').focus()
addEventListener('pagehide', () => { if (reseau) { reseau.fini = true; reseau.peer.destroy() } }) // les autres voient tout de suite qu'on est parti
window.salto = { moi, autres, get phase() { return phase }, renderer, get reseau() { return reseau }, camera } // pour déboguer depuis la console
