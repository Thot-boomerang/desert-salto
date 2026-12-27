import * as THREE from '../vendor/three.module.js'
import * as M from './monde.js'
import { Pilote, MODES, POSES } from './physique.js'
import { creerDecor } from './rendu.js'
import { Avatar, MOTOS, TETES } from './avatar.js'
import { creerExtras } from './extras.js'
import { creerArmes, arret, POUVOIRS } from './armes.js'
import { icone } from './icones.js'
import { creerPost } from './post.js'
import { Reseau, profilPropre } from './reseau.js'
import { brancher, activer, lire, souris, manette, surPause } from './commandes.js'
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
try { renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' }) } catch (e) { $('chargeTexte').textContent = 'Ton navigateur n’arrive pas à afficher la 3D. Essaie Chrome ou Firefox à jour.'; throw e }
let finesse = Math.min(devicePixelRatio, 1.5)
renderer.setPixelRatio(finesse); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.15, 4000)
const post = creerPost(renderer, scene, camera)
const taille = () => { renderer.setSize(innerWidth, innerHeight, false); post.taille(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() }
addEventListener('resize', taille); taille()
decor = creerDecor(scene, renderer); const extras = creerExtras(scene, decor), armes = creerArmes(scene, decor); brancher(canvas)
avatar = new Avatar(scene, { ...profil, nom: profil.nom || 'Toi' })
moi = new Pilote(signaler, () => avatar.J)
const POSE_MENU = { x: -56, z: 8, cap: 2.3 }
moi.placer(POSE_MENU.x, POSE_MENU.z, POSE_MENU.cap)
const vue = { c: moi.c.clone(), q: moi.q.clone(), ac: moi.c.clone(), aq: moi.q.clone() }

// ---------------------------------------------------------------- textes et sons
function rejouer(el) { el.classList.remove('vu'); void el.offsetWidth; el.classList.add('vu') }
function annoncer(t) { $('annonce').textContent = t; rejouer($('annonce')) }
function montrerFigure(haut, gros, bas = '', rate = false) { const f = $('figure'); f.classList.remove('furie'); f.children[0].textContent = haut; f.children[1].textContent = gros; f.children[2].textContent = bas; f.classList.toggle('rate', rate); rejouer(f) }
const pts = (n) => n.toLocaleString('fr-FR')
function signaler(nom, d = {}) {
  if (nom === 'texte') return montrerFigure('', d.gros)
  if (nom === 'figure') { montrerFigure(d.noms.join(' + '), `+${pts(d.pts)}`, d.bonus.join(' · ')); $('figure').classList.toggle('furie', d.furie); return jouer('figure', Math.min(1, d.pts / 2500)) }
  if (nom === 'furie') { montrerFigure('Furie !', d.nom); $('figure').classList.add('furie'); secousse = 0.4; return jouer('furie') }
  if (nom === 'pleine') { montrerFigure('Jauge pleine', 'Furie prête'); return jouer('pleine') }
  if (nom === 'chute') {
    const par = d.par && autres.get(d.par)
    montrerFigure(d.voiture ? 'Une voiture t’a renversé' : par ? `${par.profil.nom} t’a fait tomber` : '', 'À terre !', '', true); jouer('chute'); secousse = 0.5
    if (phase === 'jeu') reseau?.envoyer({ k: 'tombe', par: d.par ?? '', i_: reseau.id })
    return poussiere(moi.c, 24, 5)
  }
  if (nom === 'pose') { secousse = Math.max(secousse, Math.min(0.35, d.impact * 0.012)); vue.impact = d.impact; poussiere(moi.c, Math.min(26, d.impact * 1.4), 3); return jouer('pose', Math.min(1, d.impact / 18)) }
  if (nom === 'bouclier') { montrerFigure('', 'Bouclier brisé'); secousse = 0.3; return jouer('bouclier') }
  if (nom === 'choc' || nom === 'coup') secousse = 0.25
  jouer(nom)
}
function poussiere(c, n, force) {
  const y = M.hauteur(c.x, c.z) + 0.15, g = M.dansParc(c.x, c.z) ? 'beton' : 'poussiere'
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, f = Math.random() * force; decor.souffler(c.x, y, c.z, Math.cos(a) * f, Math.random() * force * 0.5, Math.sin(a) * f, g, 0.5 + Math.random() * 0.5, 0.7 + Math.random() * 0.8) }
}

// ---- pouvoirs : un en main, un en réserve ; les boîtes « ? » en tirent un au hasard
const arme = { type: '', balles: 0, attente: 0, relacher: false, reserve: '' }
let tirage = null // la case qui défile : { t, pas, final }
function banniere(type) {
  const p = POUVOIRS[type], pad = manette.utilisee, e = $('pouvoir')
  const effet = type === 'nitro' ? `${pad ? 'B / Rond' : 'Maj'} pour accélérer à fond` : type === 'x2' ? 'Ta prochaine figure rapporte le double' : p.effet.replace('@', pad ? 'X / Carré' : 'clic gauche')
  e.style.setProperty('--c', p.couleur); e.children[0].textContent = p.nom; e.children[1].textContent = effet[0].toUpperCase() + effet.slice(1); rejouer(e); secousse = Math.max(secousse, 0.15)
}
function donner(type) {
  if (arme.balles && arme.type !== type) arme.reserve = type
  else Object.assign(arme, { type, balles: POUVOIRS[type].balles, attente: 0.25, relacher: true })
  banniere(type)
}
function tirer1() { // plus on est loin derrière, plus c'est fort
  const l = [moi.score, ...[...autres.values()].map((a) => a.score)].sort((x, y) => y - x), rang = l.length > 1 ? l.indexOf(moi.score) / (l.length - 1) : 0.5
  const choix = Object.entries(POUVOIRS).filter(([, p]) => p.poids && (autres.size || !p.rivaux)).map(([t, p]) => [t, M.melange(...p.poids, rang)])
  let x = Math.random() * choix.reduce((q, c) => q + c[1], 0); return (choix.find((c) => (x -= c[1]) < 0) ?? choix[0])[0]
}
const DEFILE = Object.keys(POUVOIRS).filter((t) => POUVOIRS[t].poids)
function defiler(dt) {
  if (!tirage) return
  tirage.t -= dt; tirage.pas -= dt
  if (tirage.t <= 0) { const f = tirage.final; tirage = null; jouer('gagne'); return donner(f) }
  if (tirage.pas <= 0) { tirage.pas = 0.05 + 0.14 * (1 - tirage.t / 1.7) ** 2; tirage.i = (tirage.i + 1) % DEFILE.length; $('case').innerHTML = icone(DEFILE[tirage.i]); jouer('defile') }
}
function prendrePouvoir(type) { // renvoie faux si on n'a pas la place : l'objet reste là pour les autres
  if (type === 'nitro') { if (moi.nitro >= 3) return false; moi.nitro++; banniere(type) }
  else if (type === 'x2') { if (moi.double) return false; moi.double = true; banniere(type) }
  else if (type === 'mystere') { if (tirage || (arme.balles && arme.reserve)) return false; tirage = { t: 1.7, pas: 0, i: Math.floor(Math.random() * DEFILE.length), final: tirer1() } }
  else { if (arme.balles && arme.type !== type && (arme.reserve || tirage)) return false; if (arme.type === type && arme.balles >= POUVOIRS[type].balles) return false; donner(type) }
  jouer('objet'); return true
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
    if (code) { const m = await r.rejoindre(code, profil); reseau = r; majJoueurs(); if (m.phase === 'jeu') { commencer(0, m.reste); m.tours.forEach((g, i) => { if (g && lieux[i]) { tours[i] = g; lieux[i] = M.placeObjet(i, g); armes.remettre(i, lieux[i]) } }) } else ouvrirSalon() }
    else {
      const c = await r.creer(profil, () => ({ phase: phase === 'jeu' ? 'jeu' : 'salon', reste: (fin - performance.now()) / 1000, tours }))
      reseau = r; history.replaceState(null, '', '#'); $('lien').value = `${location.origin}${location.pathname}#${c}`; ouvrirSalon()
    }
  } catch (e) { $('erreur').textContent = e.message; $('entrer').disabled = false; $('entrer').textContent = code ? 'Rejoindre le serveur' : 'Créer un serveur' }
}
$('copier').onclick = async () => { try { await navigator.clipboard.writeText($('lien').value) } catch { $('lien').select(); document.execCommand('copy') } $('copier').textContent = 'Copié'; setTimeout(() => { $('copier').textContent = 'Copier' }, 1500) }
$('lancer').onclick = () => { const duree = +document.querySelector('[name=duree]:checked').value; reseau.joueurs.forEach((j) => { j.score = 0 }); reseau.envoyer({ k: 'depart', duree }); commencer(3.6, duree) }

function ouvrirSalon(resultats = null) {
  phase = 'salon'; activer(false); $('pause').hidden = true; $('hud').hidden = true; $('menu').hidden = false; $('accueil').hidden = true; $('salon').hidden = false; $('aide').hidden = false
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
  for (const [id, a] of autres) if (!ids.has(id)) { a.avatar.retirer(); armes.retirer(id); a.moteur?.arreter(); autres.delete(id) }
  for (const j of reseau.joueurs) {
    if (j.id === reseau.id) { if (avatar.numero !== j.numero) { avatar.numero = j.numero; avatar.habiller(profil) } continue }
    if (!autres.has(j.id)) { const a = new Avatar(scene, j, j.numero); a.racine.visible = false; autres.set(j.id, { id: j.id, profil: j, avatar: a, tampon: [], decalage: Infinity, score: j.score, c: V(), v: V(), q: new THREE.Quaternion(), pied: V(), surMoto: true, immunise: true, moteur: new Moteur() }) }
  }
  $('combien').textContent = `${reseau.joueurs.length}/6`
  $('pilotes').replaceChildren(...reseau.joueurs.map((j, i) => ligne(j, [i === 0 && 'hôte', j.id === reseau.id && 'toi'].filter(Boolean).join(', '), 'small')))
}
const T = (await navigator.keyboard?.getLayoutMap?.().catch(() => null)) ?? new Map([['KeyW', 'z'], ['KeyA', 'q'], ['KeyQ', 'a']])
const k = (c) => (T.get(c) ?? c.slice(3)).toUpperCase()
const GESTES = [
  ['En roulant'],
  ['Gaz, frein', `${k('KeyW')} ${k('KeyS')}`, 'R2, L2'], ['Tourner', `${k('KeyA')} ${k('KeyD')}`, 'Stick gauche'], ['Sauter (maintenir pour charger)', 'Espace', 'A / Croix'], ['Nitro', 'Maj', 'B / Rond'],
  ['Coup de poing, coup de pied', 'Clic gauche, clic droit', 'X / Carré, Y / Triangle', '250 si l’autre tombe'], ['Utiliser le pouvoir ramassé', 'Clic gauche', 'X / Carré, au sol', '250 si l’autre tombe'], ['Ramener la moto', k('KeyT'), 'Select / Share'], ['Caméra', 'Souris', 'Stick droit'],
  ['En l’air'],
  ['Salto arrière, salto avant', `${k('KeyS')}, ${k('KeyW')}`, 'Stick bas, stick haut', '500, 600'], ['Se pencher sur le côté', `${k('KeyA')} ${k('KeyD')}`, 'Stick gauche ou droite', '170 / s'],
  ['Vrille à gauche, à droite', `${k('KeyQ')}, ${k('KeyE')}`, 'L1, R1', '420 le tour'], ['Tonneau à gauche, à droite', 'Clic gauche, clic droit', 'L2, R2', '550'],
  ['Superman, sans les mains, can-can', `${k('KeyR')}, ${k('KeyF')}, ${k('KeyC')}`, 'X, Y, B', '360 à 420 / s'], ['Risqué : poirier, surf, sieste', `${k('KeyV')}, ${k('KeyG')}, ${k('KeyB')}`, 'Croix haut, gauche, droite', '700 à 850 / s'],
  ['Furie (jauge pleine), avec ou sans direction', 'Espace', 'A / Croix', '5 000']
]
$('aide').innerHTML = '<table></table><p>Lâche tout avant d’atterrir : la moto se remet droite. Mal posé, tu tombes et tu perds la figure. Alterner parc et montagnes rapporte ×1,5.</p>'
for (const [nom, clavier, pad, pts] of GESTES) {
  const r = $('touches').insertRow(); if (!clavier) { r.className = 'titre'; const c = r.insertCell(); c.colSpan = 4; c.textContent = nom; continue }
  for (const t of [nom, clavier, pad, pts ?? '']) r.insertCell().textContent = t
  const q = $('aide').firstChild.insertRow(); q.insertCell().textContent = clavier; q.insertCell().textContent = nom
}
function pause(oui) { if (phase !== 'jeu') return; $('pause').hidden = !oui; if (oui) { document.exitPointerLock?.(); $('reprendre').focus() } else { document.activeElement?.blur(); canvas.requestPointerLock?.()?.catch?.(() => {}) } }
surPause(() => pause(true)); $('reprendre').onclick = () => pause(false); $('quitter').onclick = () => { reseau.fini = true; location.href = location.pathname }
$('muet').onclick = () => { $('muet').textContent = couper() ? 'Remettre le son' : 'Couper le son' }

// ---------------------------------------------------------------- partie
function commencer(decompte, duree) {
  phase = 'jeu'; depart = performance.now() + decompte * 1000; fin = depart + duree * 1000; dernierBip = 4
  const d = M.DEPARTS[(reseau.joueurs.find((j) => j.id === reseau.id)?.numero ?? 1) - 1]
  moi.score = 0; moi.nitro = 1; tours = M.OBJETS.map(() => 0); lieux = [...M.OBJETS]; tirage = null; arme.reserve = ''; moi.double = false; moi.placer(d.x, d.z, d.cap); moi.derniere = ''; vue.ac.copy(moi.c); vue.aq.copy(moi.q); cam.yaw = d.cap; cam.ox = cam.oy = 0
  for (const a of autres.values()) a.score = 0
  objetsPris.clear(); arme.balles = 0; armes.vider(); $('pouvoir').classList.remove('vu'); armes.objets.forEach((o, i) => armes.remettre(i, lieux[i]))
  $('menu').hidden = true; $('aide').hidden = $('pause').hidden = true; moi.mana = 0; moi.temps = tempsRoute(); extras.remettre(); $('hud').hidden = false; $('figure').classList.remove('vu'); document.activeElement?.blur(); activer(true); canvas.requestPointerLock?.()?.catch?.(() => {})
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
  if (m.k === 'tir') tirRecu(m, a, de)
  if (m.k === 'coup') { if (m.g < 2) a.avatar.frapper(m.g, m.c); if (m.a === reseau.id && phase === 'jeu') { moi.encaisser(de, m.g, m.d[0], m.d[1]); jouer('coup') } }
  if (m.k === 'tombe' && m.par === reseau.id && phase === 'jeu') { moi.score += POINTS_COUP; montrerFigure(`${a.profil.nom} est à terre`, `+${POINTS_COUP}`); jouer('figure', 0.4) }
  if (m.k === 'objet') prendre(m.n, a.v, m.g)
  if (phase !== 'jeu') return
  if (m.k === 'piege') armes.pieger(m.n, de, V(...m.p))
  if (m.k === 'finpiege') armes.depieger(m.n)
  if (m.k === 'effet') {
    if (m.g === 0) { eclairer(); jouer('foudre') }
    if (moi.immunite > 0 || moi.etoile > 0 || moi.parer(99)) return
    if (m.g === 0) { moi.ralenti = 5; moi.turbo = 0; secousse = 0.6; montrerFigure(`${a.profil.nom} a lancé la foudre`, 'Ralenti 5 s', '', true) } else { rejouer($('encre')); jouer('encre'); montrerFigure('', `Encre de ${a.profil.nom}`, '', true) }
  }
}
const tempsRoute = () => 5000 - (fin - performance.now()) / 1000 // le même pour tous : il part de la fin de la partie
let tours = M.OBJETS.map(() => 0), lieux = [...M.OBJETS] // où est chaque objet en ce moment
function prendre(n, v = V(), tour = 0) {
  if (n >= 500) { const G = extras.casser(n - 500, v); if (!G) return null; const c = M.CAISSES[n - 500], p = V(c.x, c.y + 0.6, c.z); jouer(G.son, loin(p)); if (G.explose) { armes.exploserA(p); jouer('boum', loin(p)) } return G }
  if (!armes.objets[n] || tour <= tours[n]) return
  tours[n] = tour; armes.prendre(n); objetsPris.set(n, performance.now() + 3000)
}
function casser(i, v) { // cassé par nous : des points, et les autres le voient
  const G = prendre(500 + i, v); if (!G) return null
  const c = M.CAISSES[i]; moi.score += G.pts; moi.remplir(0.012); reseau.envoyer({ k: 'objet', n: 500 + i, i_: reseau.id }); montrerFigure('', `+${G.pts}`)
  if (G.explose) souffleSur(V(c.x, c.y + 0.6, c.z), 5)
  return G
}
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

// ---- armes : celui qui tire décide de ce qu'il touche, et prévient les autres
const loin = (p) => Math.max(0, 1 - camera.position.distanceTo(p) / 160) ** 2, corpsDe = (a) => (a.surMoto ? a.c : V(0, 0.9, 0).add(a.pied))
function viser() { // le centre du viseur, ou le rival le plus proche de la ligne de mire
  const de = armes.bouche(avatar.moto), dir = V(0, 0.4, 0.5).unproject(camera).sub(camera.position).normalize(); let cible = null, mieux = 0.986
  for (const a of autres.values()) {
    if (!a.avatar.racine.visible || a.immunise || a.mode === 'chute') continue
    const c = corpsDe(a), l = V().copy(c).sub(camera.position), d = l.length(), s = l.divideScalar(d).dot(dir)
    if (d < 140 && s > mieux && arret(de, V().copy(c).sub(de).normalize(), d).distanceTo(de) > de.distanceTo(c) - 1.5) { mieux = s; cible = a }
  }
  return { de, dir, cible }
}
function lancerFusee(de, d, g, cible = '') { armes.roquette(reseau.id, de, d, g, cible); jouer('fusee'); secousse = Math.max(secousse, 0.25); reseau.envoyer({ k: 'tir', a: cible, g, p: de.toArray(), v: d.toArray(), i_: reseau.id }) }
const avantMoto = () => V(0, 0, 1).applyQuaternion(moi.q)
const POUVOIR = { // renvoie faux si ce n'est pas possible maintenant : le pouvoir est gardé
  mitrailleuse(v) {
    const vers = v.cible ? corpsDe(v.cible) : arret(camera.position.clone().addScaledVector(v.dir, 8), v.dir); let casse = -1, pres = 1e9; const l = V().copy(vers).sub(v.de), long = l.length(); l.divideScalar(long)
    vers.add(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(long * 0.008))
    M.CAISSES.forEach((c, i) => { const q = V(c.x, c.y + c.t * 0.5, c.z).sub(v.de), k = q.dot(l); if (k > 0 && k < Math.min(pres, long) && q.addScaledVector(l, -k).length() < 0.7 && extras.entiere(i)) { pres = k; casse = i } })
    if (casse >= 0) { vers.copy(v.de).addScaledVector(l, pres); v.cible = null; casser(casse, V().copy(l).multiplyScalar(7)) }
    armes.balle('moi', v.de, vers, v.cible); jouer('tir'); secousse = Math.max(secousse, 0.06)
    reseau.envoyer({ k: 'tir', a: v.cible?.id ?? '', g: 0, p: v.de.toArray().map(r2), v: vers.toArray().map(r2), i_: reseau.id })
  },
  roquette(v) { const vers = v.cible ? corpsDe(v.cible).clone().addScaledVector(v.cible.v, v.de.distanceTo(v.cible.c) / 65) : arret(camera.position.clone().addScaledVector(v.dir, 8), v.dir); lancerFusee(v.de, vers.sub(v.de).normalize(), 1) },
  bombe(v) { const d = V().copy(v.dir).setY(0).normalize().multiplyScalar(v.cible ? M.borne(Math.sqrt(16 * v.de.distanceTo(v.cible.c)), 9, 30) : 19).addScaledVector(V().copy(moi.v).setY(0), 0.7); d.y = (v.cible ? M.borne(v.de.distanceTo(v.cible.c) * 0.42, 4, 13) : 8) + Math.max(0, moi.v.y * 0.5); lancerFusee(v.de, d, 4) },
  chercheuse(v) { const c = rivaux().sort((x, y) => x.c.distanceTo(moi.c) - y.c.distanceTo(moi.c))[0]; if (!c) return false; lancerFusee(v.de, avantMoto(), 2, c.id) },
  premier(v) { const c = rivaux().sort((x, y) => y.score - x.score)[0]; if (!c) return false; lancerFusee(v.de, avantMoto().add(V(0, 1, 0)).normalize(), 3, c.id) },
  banane() { const p = avantMoto().multiplyScalar(-2.2).add(moi.c); p.y = M.hauteur(p.x, p.z); const n = 1 + Math.floor(Math.random() * 9e6); armes.pieger(n, reseau.id, p); jouer('vent'); reseau.envoyer({ k: 'piege', n, p: p.toArray().map(r2), i_: reseau.id }) },
  etoile() { moi.etoile = 8; moi.ralenti = 0; jouer('etoile') },
  bouclier() { moi.bouclier = 25; jouer('bouclier') },
  turbo3() { moi.turbo = 2; jouer('nitro') },
  ressort: () => moi.bondir(),
  foudre() { eclairer(); jouer('foudre'); reseau.envoyer({ k: 'effet', g: 0, i_: reseau.id }) },
  encre() { jouer('encre'); reseau.envoyer({ k: 'effet', g: 1, i_: reseau.id }) }
}
const rivaux = () => [...autres.values()].filter((a) => a.avatar.racine.visible), eclairer = () => rejouer($('eclair'))
function utiliser(v) {
  const p = POUVOIRS[arme.type]; if (POUVOIR[arme.type](v) === false) return
  arme.attente = arme.type === 'mitrailleuse' ? 0.09 : 0.45; arme.relacher = arme.type !== 'mitrailleuse'
  if (--arme.balles) return
  if (arme.reserve) { const r = arme.reserve; arme.reserve = ''; Object.assign(arme, { type: r, balles: POUVOIRS[r].balles, relacher: true }) }
}
function tirRecu(m, a, de) {
  const p = V(...m.p), v = V(...m.v); if (phase !== 'jeu' || !a.avatar.racine.visible) return
  if (m.g) { if (v.lengthSq() < 0.5) return; if (m.g !== 4) v.normalize(); else v.clampLength(0, 60); if (m.a === reseau.id) montrerFigure('Attention', 'Missile sur toi !', '', true); armes.roquette(de, p, v, m.g, m.a); return jouer('fusee', loin(p)) }
  armes.balle(de, p, v, m.a); jouer('tir', loin(p))
  if (m.a === reseau.id) { const d = v.sub(p).setY(0).normalize(); moi.encaisser(de, 2, d.x, d.z) }
}
function souffleSur(p, portee) { // notre explosion renverse les rivaux proches
  for (const a of rivaux()) { const d = corpsDe(a).clone().sub(p); if (d.length() > portee) continue; d.setY(0).normalize(); reseau.envoyer({ k: 'coup', a: a.id, g: 3, d: [d.x, d.z], c: 1, i_: reseau.id }) }
}
function exploser(p, par, portee) {
  jouer('boum', loin(p)); secousse = Math.max(secousse, 0.7 * Math.max(0, 1 - (moi.surMoto ? moi.c : moi.pied).distanceTo(p) / 30)); if (par !== reseau.id) return
  souffleSur(p, portee); M.CAISSES.forEach((c, i) => { if (Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) < portee * 0.8 && extras.entiere(i)) casser(i, V(c.x - p.x, 3, c.z - p.z).setLength(6)) })
}
let pasEtoile = 0
function dangers(dt) { // bananes sous nos roues, et rivaux bousculés avec l'étoile
  const pos = moi.surMoto ? moi.c : moi.pied; pasEtoile -= dt
  for (const [n, q] of armes.pieges) if (moi.mode === 'roule' && Math.hypot(pos.x - q.p.x, pos.z - q.p.z) < 1.1 && Math.abs(pos.y - 0.75 - q.p.y) < 1 && (q.par !== reseau.id || q.vie < 58.5)) {
    armes.depieger(n); reseau.envoyer({ k: 'finpiege', n, i_: reseau.id }); jouer('glisse'); moi.encaisser(q.par === reseau.id ? null : q.par, 4, 0, 0)
  }
  if (moi.etoile > 0 && pasEtoile <= 0 && moi.surMoto) for (const a of rivaux()) if (!a.immunise && corpsDe(a).distanceTo(moi.c) < 2.4) { pasEtoile = 0.5; const d = V().copy(a.c).sub(moi.c).setY(0).normalize(); jouer('coup'); reseau.envoyer({ k: 'coup', a: a.id, g: 3, d: [d.x, d.z], c: 1, i_: reseau.id }) }
}

// ---- envoi de notre position, 20 fois par seconde ; l'hôte tient aussi le chrono
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000
let tick = 0
setInterval(() => {
  if (!reseau) return
  reseau.envoyer({ k: 's', i_: reseau.id, t: Math.round(performance.now()), m: MODES.indexOf(moi.mode), p: moi.c.toArray().map(r2), q: moi.q.toArray().map(r3), v: moi.v.toArray().map(r2), d: r2(moi.direction), o: moi.pose, f: !!moi.furie, r: moi.pied.toArray().map(r2), h: r2(moi.capPied), c: r2(moi.course), n: moi.score, i: moi.immunite > 0, g: r2(moi.charge), z: moi.regime > 0.5, u: moi.turbo > 0, w: arme.balles > 0 ? (POUVOIRS[arme.type].genre ?? -1) + 1 : 0, y: (moi.etoile > 0 ? 1 : 0) | (moi.bouclier > 0 ? 2 : 0) | (moi.ralenti > 0 ? 4 : 0) })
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
  a.surMoto = s.m !== 3 && s.m !== 4; a.immunise = s.i || !!(s.y & 1); a.gaz = s.z; a.turbo = s.u; a.furie = s.f; a.mode = MODES[s.m]; a.direction = s.d
  a.avatar.maj(dt, { mode: a.mode, c: a.c, q: a.q, v: a.v, direction: s.d, pose: s.o, pied: a.pied, capPied: s.h, course: s.c, charge: s.g, gaz: s.z }, camera)
  armes.porter(a.id, a.avatar, s.w - 1); armes.aura(a.id, a.avatar, s.y, corpsDe(a))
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
  const cle = tirage ? '?' : `${arme.balles ? arme.type : ''}${arme.reserve}` // on ne redessine la case que si elle change
  if (cle !== $('cases').dataset.cle) { $('cases').dataset.cle = cle; $('case').classList.toggle('defile', !!tirage); if (!tirage) $('case').innerHTML = arme.balles ? icone(arme.type) : ''; $('case').style.setProperty('--c', arme.balles && !tirage ? POUVOIRS[arme.type].couleur : '#fff'); $('reserve').innerHTML = arme.reserve ? icone(arme.reserve) : '' }
  $('reste').textContent = !tirage && arme.balles > 1 ? arme.balles : ''
  const plein = moi.mana >= 1; $('furie').style.setProperty('--v', moi.mana); $('furie').classList.toggle('pleine', plein); $('furie').lastElementChild.textContent = plein ? `En l’air : ${manette.utilisee ? 'A / Croix' : 'Espace'}` : ''
  const l = [{ ...profil, score: moi.score, moi: true }, ...[...autres.values()].map((a) => ({ ...a.profil, score: a.score }))].sort((a, b) => b.score - a.score)
  $('scores').replaceChildren(...l.map((j) => { const li = ligne(j, pts(j.score), 'b'); if (j.moi) li.className = 'moi'; return li }))
  $('conseil').textContent = moi.mode === 'debout' && moi.t > 0.6 ? `Cours jusqu’à ta moto (ou ${manette.utilisee ? 'Select' : k('KeyT')} pour la ramener)` : ''
  const c = $('carte').getContext('2d'), R = 95, e = 0.36 // px par mètre
  c.save(); c.clearRect(0, 0, 190, 190); c.beginPath(); c.arc(R, R, R, 0, 7); c.clip(); c.fillStyle = '#8a5a38'; c.fillRect(0, 0, 190, 190); c.translate(R, R); c.rotate(cam.yaw + cam.ox + Math.PI)
  const p = moi.surMoto ? moi.c : moi.pied
  c.drawImage(fondCarte, (-512 - p.x) * e, (-512 - p.z) * e, 1024 * e, 1024 * e)
  const point = (x, z, r, col) => { let dx = (x - p.x) * e, dz = (z - p.z) * e; const d = Math.hypot(dx, dz); if (r > 4 && d > 87) { dx *= 87 / d; dz *= 87 / d } c.fillStyle = col; c.beginPath(); c.arc(dx, dz, r, 0, 7); c.fill() }
  lieux.forEach((o, i) => { if (!objetsPris.has(i)) point(o.x, o.z, M.OBJETS[i].type === 'mystere' ? 1.7 : 2.8, POUVOIRS[M.OBJETS[i].type].couleur) })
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
  if (p.furie) for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28, h = Math.random() * 2.2 - 0.6; decor.souffler(p.c.x + Math.cos(a) * 1.1, p.c.y + h, p.c.z + Math.sin(a) * 1.1, p.v.x * 0.5, p.v.y * 0.5, p.v.z * 0.5, i % 3 ? 'feu' : 'bleu', 0.3, 0.5) }
  if (p.mode === 'grind') for (let i = 0; i < 3; i++) decor.souffler(p.c.x, p.c.y - 0.6, p.c.z, p.v.x * 0.4 + (Math.random() - 0.5) * 4, Math.random() * 3, p.v.z * 0.4 + (Math.random() - 0.5) * 4, 'etincelle', 0.09, 0.35)
}

// ---------------------------------------------------------------- boucle
const PAS = 1 / 120, RIEN = { gaz: 0, frein: 0, dir: 0, pitch: 0, vrille: 0, roll: 0, saut: false, nitro: false, pose: 0, camera: 0 }
let avant = performance.now(), accu = 0, mesure = { t: 0, n: 0 }
function image(t) {
  const dt = Math.min(0.1, Math.max(0.0001, (t - avant) / 1000)); avant = t
  const jeu = phase === 'jeu', e = lire(dt, !moi.surMoto, moi.mode === 'air'), arret = !$('pause').hidden, lance = jeu && t >= depart && t < fin
  if (jeu) {
    const c = Math.ceil((depart - t) / 1000); if (c !== dernierBip && c <= 3 && c >= 0) { dernierBip = c; annoncer(c || 'Go !'); jouer(c ? 'bip' : 'go') }
    if (e.muet) montrerFigure('', couper() ? 'Son coupé' : 'Son remis'); if (e.menu) pause(!arret)
    moi.temps = tempsRoute()
    attenteCoup -= dt
    // En l'air sans rival à portée, les clics lancent un tonneau et pas un coup.
    const proche = [...autres.values()].some((a) => a.avatar.racine.visible && a.c.distanceTo(moi.c) < 4.5)
    if (proche && !manette.utilisee) e.roll = 0
    // Armé, le clic gauche tire : ni poing ni tonneau à gauche.
    const arme1 = arme.balles > 0 && moi.surMoto && moi.mode !== 'monte'; if (arme1) { e.poing = false; if (!manette.utilisee) e.roll = Math.min(0, e.roll) }
    const pret = arme1 && lance && !arret, mire = pret ? viser() : null, montre = pret && !!POUVOIRS[arme.type].vise; $('viseur').hidden = !montre; arme.attente -= dt; if (!e.tir) arme.relacher = false
    if (lance) { defiler(dt); dangers(dt) }
    if (mire) { $('viseur').classList.toggle('cible', !!mire.cible); if (e.tir && !arme.relacher && arme.attente <= 0) utiliser(mire) }
    if (lance && !arret) { const coup = moi.mode !== 'air' || proche; if (e.poing && coup) frapper(0); if (e.pied && coup) frapper(1); if (e.reprendre) moi.recuperer() }
    const entrees = lance && !arret ? { ...e, camera: cam.yaw + cam.ox } : { ...RIEN }, tous = [...autres.values()]
    accu += dt
    while (accu >= PAS) { accu -= PAS; vue.ac.copy(moi.c); vue.aq.copy(moi.q); moi.pas(PAS, entrees, tous); entrees.nitro = false }
    const f = accu / PAS
    if (vue.ac.distanceTo(moi.c) > 3) { vue.ac.copy(moi.c); vue.aq.copy(moi.q) }
    vue.c.lerpVectors(vue.ac, moi.c, f); vue.q.slerpQuaternions(vue.aq, moi.q, f)
    const pos = moi.surMoto ? moi.c : moi.pied
    if (lance) lieux.forEach((o, i) => {
      if (objetsPris.has(i) || (moi.surMoto ? 2.3 : 1.6) < Math.hypot(pos.x - o.x, pos.y - o.y + (moi.surMoto ? 0.2 : 1), pos.z - o.z)) return
      if (!prendrePouvoir(M.OBJETS[i].type)) return
      const g = tours[i] + 1; prendre(i, undefined, g); reseau.envoyer({ k: 'objet', n: i, g, i_: reseau.id })
    })
    if (lance) M.CAISSES.forEach((c, i) => {
      if (Math.abs(moi.c.x - c.x) > 2.2 || Math.abs(moi.c.z - c.z) > 2.2 || !moi.surMoto || moi.v.length() < 4 || !extras.entiere(i) || Math.hypot(moi.c.x - c.x, moi.c.z - c.z) > c.t * 0.55 + 0.75 || moi.c.y - 0.75 > c.y + c.t) return
      const G = casser(i, moi.v); if (!G) return
      moi.v.multiplyScalar(c.genre === 'caisse' ? 0.94 : 0.98); secousse = Math.max(secousse, 0.18)
      if (G.explose) { moi.v.y = Math.max(moi.v.y, 0) + 5; if (moi.mode === 'roule') { moi.c.y += 0.08; moi.decoller() } secousse = 0.5 } // un bidon qui saute nous propulse
      if (c.genre === 'caisse' && i % 2 === 0) prendrePouvoir('mystere')
    })
    for (const [i, quand] of objetsPris) if (t > quand) { objetsPris.delete(i); lieux[i] = M.placeObjet(i, tours[i]); armes.remettre(i, lieux[i]) }
    traces(dt, moi); for (const a of autres.values()) if (a.avatar.racine.visible) traces(dt, a)
  } else { vue.c.copy(moi.c); vue.q.copy(moi.q) }
  avatar.maj(dt, { mode: moi.mode, c: vue.c, q: vue.q, v: moi.v, direction: moi.direction, pose: moi.pose, pied: moi.pied, capPied: moi.capPied, course: moi.course, pantin: moi.mode === 'chute' ? moi.pantin : null, charge: moi.charge, gaz: e.gaz, impact: vue.impact, repos: !jeu }, camera)
  for (const a of autres.values()) majAutre(a, dt)
  armes.porter('moi', avatar, jeu && arme.balles > 0 ? POUVOIRS[arme.type].genre ?? -1 : -1); armes.aura('moi', avatar, jeu ? (moi.etoile > 0 ? 1 : 0) | (moi.bouclier > 0 ? 2 : 0) | (moi.ralenti > 0 ? 4 : 0) : 0, moi.surMoto ? vue.c : moi.pied); if (jeu && !$('viseur').hidden) avatar.nom.visible = false; else avatar.nom.visible = true
  armes.maj(dt, t / 1000, jeu ? [{ id: reseau.id, p: moi.surMoto ? moi.c : moi.pied }, ...[...autres.values()].filter((a) => a.avatar.racine.visible).map((a) => ({ id: a.id, p: corpsDe(a) }))] : [], exploser, camera.position)
  moteur?.regler(moi.regime, jeu ? (moi.surMoto ? 0.8 : 0.15) : 0)
  majCamera(dt); decor.maj(dt, camera, moi.surMoto ? moi.c : moi.pied); extras.maj(dt, jeu ? tempsRoute() : t / 1000); if (jeu) majHud(t)
  post.rendre(jeu ? Math.min(1, Math.max(0, moi.v.length() - 22) / 24) : 0)
  // Ordinateur à la peine : on baisse un peu la finesse de l'image, puis les ombres.
  mesure.t += dt; if (++mesure.n >= 90) {
    const ips = mesure.n / mesure.t; mesure = { t: 0, n: 0 }
    if (ips < 48 && !document.hidden) { if (post.ao && finesse <= 1) { post.ao = false; Avatar.couches = 8 } else if (finesse > 0.65) { finesse = Math.max(0.6, finesse * 0.82); renderer.setPixelRatio(finesse); taille() } else if (ips < 30) renderer.shadowMap.autoUpdate = false }
  }
}
renderer.compile(scene, camera)
renderer.setAnimationLoop(image)
$('menu').hidden = false; $('chargement').style.opacity = 0; setTimeout(() => $('chargement').remove(), 500)
if (!profil.nom) $('pseudo').focus()
addEventListener('pagehide', () => { if (reseau) { reseau.fini = true; reseau.peer.destroy() } }) // les autres voient tout de suite qu'on est parti
window.salto = { moi, arme, donner, prendrePouvoir, get lieux() { return lieux }, armes, extras, cam, autres, get phase() { return phase }, renderer, get reseau() { return reseau }, camera } // pour déboguer depuis la console
