import * as THREE from '../vendor/three.module.js'
import * as M from './monde.js'
import { Pilote, MODES, multiplier } from './physique.js'
import { DUREE_FURIE } from './furies.js'
import { creerDecor } from './rendu.js'
import { Avatar, MOTOS, TETES } from './avatar.js'
import { creerExtras } from './extras.js'
import { creerArmes, arret, POUVOIRS } from './armes.js'
import { icone } from './icones.js'
import { creerEffets } from './effets.js'
import { creerPost } from './post.js'
import { Bot } from './bots.js'
import { Reseau, profilPropre, estBot } from './reseau.js'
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
// Niveau 0 : tout. Chaque niveau suivant allège l'image, sur les ordinateurs qui peinent.
const NIVEAUX = [{ f: 1, ao: true, poils: 14, lisse: 4, ombres: 1 }, { f: 1, ao: false, poils: 10, lisse: 4, ombres: 1 }, { f: 0.85, ao: false, poils: 9, lisse: 2, ombres: 2 }, { f: 0.7, ao: false, poils: 8, lisse: 2, ombres: 3 }, { f: 0.55, ao: false, poils: 5, lisse: 0, ombres: 6 }]
let niveau = 0, nImage = 0
 renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.15, 4000)
const post = creerPost(renderer, scene, camera)
// Jamais plus de points qu'un écran 1080p : au-delà ça coûte cher et ça ne se voit pas.
const taille = () => { renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5, Math.sqrt(2.2e6 / (innerWidth * innerHeight))) * NIVEAUX[niveau].f); renderer.setSize(innerWidth, innerHeight, false); post.taille(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() }
addEventListener('resize', taille); taille()
decor = creerDecor(scene, renderer); const extras = creerExtras(scene, decor), armes = creerArmes(scene, decor), effets = creerEffets(scene, decor); brancher(canvas)
const figer = (o) => { if (o.mobile) return; o.updateMatrix(); o.matrixAutoUpdate = false; o.children.forEach(figer) }; figer(scene); scene.updateMatrixWorld(true) // le décor ne bouge pas : inutile de recalculer sa place
avatar = new Avatar(scene, { ...profil, nom: profil.nom || 'Toi' })
moi = new Pilote(signaler, () => avatar.J)
const POSE_MENU = { x: -56, z: 8, cap: 2.3 }
moi.placer(POSE_MENU.x, POSE_MENU.z, POSE_MENU.cap)
const vue = { c: moi.c.clone(), q: moi.q.clone(), ac: moi.c.clone(), aq: moi.q.clone() }

// ---------------------------------------------------------------- textes et sons
let reussies = 0 // tant qu'on débute, les touches des figures s'affichent pendant les sauts
function rejouer(el) { el.classList.remove('vu'); void el.offsetWidth; el.classList.add('vu') }
function annoncer(t) { $('annonce').textContent = t; rejouer($('annonce')) }
function montrerFigure(haut, gros, bas = '', rate = false) { const f = $('figure'); f.classList.remove('furie'); f.children[0].textContent = haut; f.children[1].textContent = gros; f.children[2].textContent = bas; f.classList.toggle('rate', rate); rejouer(f) }
const pts = (n) => n.toLocaleString('fr-FR')
function signaler(nom, d = {}) {
  if (nom === 'texte') return montrerFigure('', d.gros)
  if (nom === 'figure') { reussies++; montrerFigure(d.noms.join(' + '), `+${pts(d.pts)}`, d.bonus.join(' · ')); $('figure').classList.toggle('furie', d.furie); return jouer('figure', Math.min(1, d.pts / 2500)) }
  if (nom === 'furie') { montrerFigure('Furie !', d.nom); $('figure').classList.add('furie'); secousse = 0.4; return jouer('furie') }
  if (nom === 'pleine') { montrerFigure('Jauge pleine', 'Furie prête'); return jouer('pleine') }
  if (nom === 'chute') {
    const par = d.par && autres.get(d.par)
    montrerFigure(d.voiture ? 'Une voiture t’a renversé' : par ? `${par.profil.nom} t’a fait tomber` : d.furie ? 'Saut trop court' : '', d.furie ? 'Furie ratée !' : 'À terre !', '', true); jouer('chute'); secousse = 0.5
    if (phase === 'jeu') reseau?.envoyer({ k: 'tombe', par: d.par ?? '', i_: reseau.id })
    effets.poils(moi.c, moi.v, profil.tete, 18); effets.sang(moi.c, moi.v, 5)
    return poussiere(moi.c, 24, 5)
  }
  if (nom === 'pose') { secousse = Math.max(secousse, Math.min(0.2, d.impact * 0.006)); cam.creux = Math.min(0.45, d.impact * 0.022); vue.impact = d.impact; poussiere(moi.c, Math.min(26, d.impact * 1.4), 3); return jouer('pose', Math.min(1, d.impact / 18)) }
  if (nom === 'bouclier') { montrerFigure('', 'Bouclier brisé'); secousse = 0.3; return jouer('bouclier') }
  if (nom === 'choc' || nom === 'coup') secousse = 0.25
  jouer(nom)
}
function poussiere(c, n, force) {
  const y = M.hauteur(c.x, c.z) + 0.15, g = M.dansParc(c.x, c.z) ? 'beton' : 'poussiere'
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, f = Math.random() * force; decor.souffler(c.x, y, c.z, Math.cos(a) * f, Math.random() * force * 0.5, Math.sin(a) * f, g, 0.5 + Math.random() * 0.5, 0.7 + Math.random() * 0.8) }
}

// ---- pouvoirs : un seul à la fois ; les boîtes « ? » en tirent un au hasard
const arme = { type: '', balles: 0, attente: 0, relacher: false }
let tirage = null // la case qui défile : { t, pas, final }
function banniere(type) {
  const p = POUVOIRS[type], pad = manette.utilisee, e = $('pouvoir')
  const effet = type === 'nitro' ? `${pad ? 'Rond ○' : 'Maj'} pour accélérer à fond` : type === 'x2' ? 'Ta prochaine figure rapporte le double' : p.effet.replace('@', pad ? 'Carré □' : 'clic gauche')
  e.style.setProperty('--c', p.couleur); e.children[0].textContent = p.nom; e.children[1].textContent = effet[0].toUpperCase() + effet.slice(1); rejouer(e); secousse = Math.max(secousse, 0.15)
}
function donner(type) {
  Object.assign(arme, { type, balles: POUVOIRS[type].balles, attente: 0.25, relacher: true })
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
const vus = new Set()
function prendrePouvoir(type) { // renvoie faux si on n'a pas la place : l'objet reste là pour les autres
  if (type === 'nitro') { if (moi.nitro >= 3) return false; moi.nitro++; if (!vus.has(type)) banniere(type); vus.add(type) } // expliqué une seule fois
  else if (type === 'x2') { if (moi.double) return false; moi.double = true; if (!vus.has(type)) banniere(type); vus.add(type) }
  else if (type === 'mystere') { if (tirage || arme.balles) return false; tirage = { t: 1.7, pas: 0, i: Math.floor(Math.random() * DEFILE.length), final: tirer1() } }
  else { if (tirage || arme.balles) return false; donner(type) }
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
  const r = new Reseau((m, de) => { recevoir(m, de); for (const b of bots.values()) b.entendre(m, de) }); r.surEnvoi = (m) => { for (const b of bots.values()) b.entendre(m, m.i_) }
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
// Prépare l'affichage d'un pilote d'avance, en tâche de fond : sinon le jeu se fige un instant la première fois qu'on le voit.
function preparer(objet) { renderer.setRenderTarget(post.image); renderer.compileAsync(objet, camera, scene); renderer.setRenderTarget(null) }
function majJoueurs() {
  if (!reseau) return
  const ids = new Set(reseau.joueurs.map((j) => j.id))
  for (const [id, a] of autres) if (!ids.has(id)) { a.avatar.retirer(); armes.retirer(id); a.moteur?.arreter(); autres.delete(id) }
  for (const j of reseau.joueurs) {
    if (j.id === reseau.id) { if (avatar.numero !== j.numero) { avatar.numero = j.numero; avatar.habiller(profil) } continue }
    if (!autres.has(j.id)) { const a = new Avatar(scene, j, j.numero); a.racine.visible = false; preparer(a.racine); autres.set(j.id, { id: j.id, profil: j, avatar: a, tampon: [], decalage: Infinity, score: j.score, c: V(), v: V(), q: new THREE.Quaternion(), pied: V(), surMoto: true, immunise: true, moteur: new Moteur() }) }
  }
  $('combien').textContent = `${reseau.joueurs.filter((j) => !estBot(j.id)).length}/6`
  const nb = reseau.joueurs.filter((j) => estBot(j.id)).length; $('nbBots').textContent = nb ? `+ ${nb} bots pour remplir la map` : ''
  if (reseau.hote) {
    for (const id of bots.keys()) if (!autres.has(id)) bots.delete(id)
    for (const j of reseau.joueurs) if (estBot(j.id) && !bots.has(j.id)) bots.set(j.id, new Bot(j.id, j.numero, mondeDe(j.id)))
  }
  $('pilotes').replaceChildren(...reseau.joueurs.filter((j) => !estBot(j.id)).map((j, i) => ligne(j, [i === 0 && 'hôte', j.id === reseau.id && 'toi'].filter(Boolean).join(', '), 'small')))
}
const T = (await navigator.keyboard?.getLayoutMap?.().catch(() => null)) ?? new Map([['KeyW', 'z'], ['KeyA', 'q'], ['KeyQ', 'a']])
const k = (c) => (T.get(c) ?? c.slice(3)).toUpperCase()
const GESTES = [ // geste, clavier-souris, manette PlayStation, ce que ça rapporte
  ['Rouler'],
  ['Gaz, frein', `${k('KeyW')} ${k('KeyS')}`, 'R2, L2'], ['Tourner', `${k('KeyA')} ${k('KeyD')}`, 'Stick gauche'], ['Sauter (maintiens pour aller plus haut)', 'Espace', 'Croix ✕'], ['Nitro', 'Maj', 'Rond ○'],
  ['Frapper, ou utiliser le pouvoir ramassé', 'Clic gauche', 'Carré □', '250 si l’autre tombe'], ['Ramener la moto', k('KeyT'), 'Share / Create'],
  ['Figures, en l’air'],
  ['Salto arrière, salto avant', `${k('KeyS')}, ${k('KeyW')}`, 'Stick ↓, ↑', '500, 600'], ['Vrille', `${k('KeyA')}, ${k('KeyD')}`, 'Stick ←, →', '420 le tour'], ['Tonneau', k('KeyQ'), 'L1', '550'],
  ['Figure de style : une autre à chaque appui', k('KeyE'), 'R1', '360 à 850 / s'], ['Furie : jauge pleine et très gros saut, sinon tu tombes', 'Espace', 'Croix ✕', '5 000']
]
let appareil = '' // 'pc' ou 'pad' : ce que montrent les tableaux de touches
function montrerTouches(quoi) {
  if (quoi === appareil) return; appareil = quoi
  $('touches').replaceChildren(); $('aideTouches').replaceChildren()
  for (const [nom, clavier, pad, pts] of GESTES) {
    const touche = quoi === 'pad' ? pad : clavier
    for (const id of ['touches', 'aideTouches']) {
      const r = $(id).insertRow(); if (!clavier) { r.className = 'titre'; const c = r.insertCell(); c.colSpan = 3; c.textContent = nom; continue }
      for (const t of id === 'touches' ? [nom, touche, pts ?? ''] : [touche, nom]) r.insertCell().textContent = t
    }
  }
  document.querySelectorAll('[data-appareil]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.appareil === quoi))
}
document.querySelectorAll('[data-appareil]').forEach((b) => { b.onclick = () => montrerTouches(b.dataset.appareil) }); montrerTouches('pc')
addEventListener('gamepadconnected', () => montrerTouches('pad'))
function pause(oui) { if (phase !== 'jeu') return; $('pause').hidden = !oui; if (oui) { montrerTouches(manette.utilisee ? 'pad' : 'pc'); document.exitPointerLock?.(); $('reprendre').focus() } else { document.activeElement?.blur(); canvas.requestPointerLock?.()?.catch?.(() => {}) } }
surPause(() => pause(true)); $('reprendre').onclick = () => pause(false); $('quitter').onclick = () => { reseau.fini = true; location.href = location.pathname }
$('muet').onclick = () => { $('muet').textContent = couper() ? 'Remettre le son' : 'Couper le son' }

// ---------------------------------------------------------------- partie
function commencer(decompte, duree) {
  phase = 'jeu'; depart = performance.now() + decompte * 1000; fin = depart + duree * 1000; dernierBip = 4
  const d = M.DEPARTS[(reseau.joueurs.find((j) => j.id === reseau.id)?.numero ?? 1) - 1]
  moi.score = 0; moi.nitro = 1; tours = M.OBJETS.map(() => 0); lieux = [...M.OBJETS]; tirage = null; for (const b of bots.values()) b.demarrer(); moi.double = false; moi.placer(d.x, d.z, d.cap); moi.derniere = ''; Object.assign(verrou, { cible: null, t: 0 }); effets.effacer(); vue.ac.copy(moi.c); vue.aq.copy(moi.q); cam.yaw = d.cap; cam.ox = cam.oy = 0
  for (const a of autres.values()) a.score = 0
  $('verrou').hidden = $('alerte').hidden = true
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
  if (m.k === 'coup') { if (m.g < 2) { a.avatar.frapper(m.g, m.c); if (m.a) touffe(m.a, 4) } if (m.a === reseau.id && phase === 'jeu') { moi.encaisser(de, m.g, m.d[0], m.d[1]); jouer('coup') } }
  if (m.k === 'tombe' && phase === 'jeu') { effets.poils(a.c, a.v, a.profil.tete, 18); effets.sang(a.c, a.v, 5) }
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
let attenteCoup = 0, nCoup = 0 // poing puis pied, à tour de rôle
function touffe(id, nb) { // quelques poils arrachés à celui qui prend un coup, et parfois une goutte
  const a = autres.get(id), p = id === reseau.id ? (moi.surMoto ? moi.c : moi.pied) : a?.avatar.racine.visible && corpsDe(a); if (!p) return
  effets.poils(p, a?.v ?? moi.v, a ? a.profil.tete : profil.tete, nb); if (Math.random() < 0.4) effets.sang(p, a?.v ?? moi.v, 1)
}
function frapper(genre) {
  if (attenteCoup > 0 || !moi.surMoto || moi.mode === 'monte') return
  attenteCoup = genre ? 0.7 : 0.5; nCoup++
  let cible = null, dmin = genre ? 3.7 : 3
  for (const a of autres.values()) { if (!a.avatar.racine.visible) continue; const d = (a.surMoto ? a.c : a.pied).distanceTo(moi.c); if (d < dmin) { dmin = d; cible = a } }
  const vers = cible ? V().copy(cible.surMoto ? cible.c : cible.pied).sub(moi.c).setY(0).normalize() : V()
  const cote = cible ? (vers.dot(V(1, 0, 0).applyQuaternion(moi.q)) >= 0 ? 1 : -1) : (moi.direction || 1) >= 0 ? 1 : -1
  avatar.frapper(genre, cote); jouer(cible ? 'coup' : 'vent'); if (cible) touffe(cible.id, 4)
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
// ---- lance-roquettes : la mire se resserre sur un rival gardé près du viseur, puis se verrouille
const verrou = { cible: null, t: 0, vue: 0 }
function verrouiller(dt, actif) {
  const e = $('verrou'); if (!actif) { verrou.cible = null; verrou.t = 0; e.hidden = true; return }
  const dir = V(0, 0.4, 0.5).unproject(camera).sub(camera.position).normalize(), v = verrou, ecart = (a) => { const l = V().copy(corpsDe(a)).sub(camera.position), d = l.length(); return a.avatar.racine.visible && !a.immunise && a.mode !== 'chute' && d < 170 ? l.divideScalar(d).dot(dir) : -1 }
  const libre = (a) => { const de = armes.bouche(avatar.moto), c = corpsDe(a), d = de.distanceTo(c); return arret(de, V().copy(c).sub(de).normalize(), d).distanceTo(de) > d - 2 }
  if ((v.vue -= dt) <= 0) { // le relief ne se vérifie que huit fois par seconde
    v.vue = 0.12; let mieux = v.cible && ecart(v.cible) > 0.88 && libre(v.cible) ? v.cible : null
    if (!mieux) { let m = 0.92; for (const a of autres.values()) { const x = ecart(a); if (x > m && libre(a)) { m = x; mieux = a } } }
    if (mieux !== v.cible) { v.cible = mieux; v.t = 0 }
  }
  const avant = v.t; v.t = v.cible ? Math.min(1, v.t + dt / 0.9) : 0
  if (v.cible && Math.floor(v.t * 5) > Math.floor(avant * 5)) jouer(v.t >= 1 ? 'verrou' : 'vise')
  e.hidden = !v.cible; if (!v.cible) return
  const p = V().copy(corpsDe(v.cible)).project(camera), t = M.melange(170, 64, v.t); e.style.transform = `translate(${((p.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - p.y) / 2 * innerHeight).toFixed(1)}px)`; e.style.setProperty('--t', `${t.toFixed(0)}px`); e.classList.toggle('pris', v.t >= 1); e.lastElementChild.textContent = v.t >= 1 ? 'Verrouillé' : v.cible.profil.nom
}
let prochainBip = 0
function alerter(dt) { // un missile nous suit : flèche vers lui et bips de plus en plus rapides
  const r = armes.menace(reseau.id), e = $('alerte'); e.hidden = !r; if (!r) return
  const p = moi.surMoto ? moi.c : moi.pied, a = Math.atan2(r.p.x - p.x, r.p.z - p.z) - cam.yaw - cam.ox; e.firstElementChild.style.transform = `rotate(${(-a).toFixed(2)}rad)`; e.lastElementChild.textContent = r.d < 26 ? 'Écarte-toi !' : `Missile à ${Math.round(r.d)} m`
  if ((prochainBip -= dt) <= 0) { prochainBip = M.borne(r.d / 130, 0.07, 0.5); jouer('alerte') }
}
function lancerFusee(de, d, g, cible = '') { armes.roquette(reseau.id, de, d, g, cible); jouer('fusee'); secousse = Math.max(secousse, 0.25); reseau.envoyer({ k: 'tir', a: cible, g, p: de.toArray(), v: d.toArray(), i_: reseau.id }) }
const avantMoto = () => V(0, 0, 1).applyQuaternion(moi.q)
const POUVOIR = { // renvoie faux si ce n'est pas possible maintenant : le pouvoir est gardé
  mitrailleuse(v) {
    const vers = v.cible ? corpsDe(v.cible) : arret(camera.position.clone().addScaledVector(v.dir, 8), v.dir); let casse = -1, pres = 1e9; const l = V().copy(vers).sub(v.de), long = l.length(); l.divideScalar(long)
    vers.add(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(long * 0.008))
    M.CAISSES.forEach((c, i) => { const q = V(c.x, c.y + c.t * 0.5, c.z).sub(v.de), k = q.dot(l); if (k > 0 && k < Math.min(pres, long) && q.addScaledVector(l, -k).length() < 0.7 && extras.entiere(i)) { pres = k; casse = i } })
    if (casse >= 0) { vers.copy(v.de).addScaledVector(l, pres); v.cible = null; casser(casse, V().copy(l).multiplyScalar(7)) }
    armes.balle('moi', v.de, vers, v.cible); if (v.cible) touffe(v.cible.id, 2); jouer('tir'); secousse = Math.max(secousse, 0.06)
    reseau.envoyer({ k: 'tir', a: v.cible?.id ?? '', g: 0, p: v.de.toArray().map(r2), v: vers.toArray().map(r2), i_: reseau.id })
  },
  roquette(v) { // verrouillée, elle suit sa cible ; sinon elle file droit vers le viseur
    const c = verrou.t >= 1 ? verrou.cible : null, vers = c ? corpsDe(c).clone() : arret(camera.position.clone().addScaledVector(v.dir, 8), v.dir)
    lancerFusee(v.de, vers.sub(v.de).normalize(), 1, c?.id); Object.assign(verrou, { cible: null, t: 0 })
  },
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
  arme.balles--
}
function tirRecu(m, a, de) {
  const p = V(...m.p), v = V(...m.v); if (phase !== 'jeu' || !a.avatar.racine.visible) return
  if (m.g) { if (v.lengthSq() < 0.5) return; if (m.g !== 4) v.normalize(); else v.clampLength(0, 60); armes.roquette(de, p, v, m.g, m.a); return jouer('fusee', loin(p)) }
  armes.balle(de, p, v, m.a); if (m.a) touffe(m.a, 2); jouer('tir', loin(p))
  if (m.a === reseau.id) { const d = v.sub(p).setY(0).normalize(); moi.encaisser(de, 2, d.x, d.z) }
}
function souffleSur(p, portee, par = reseau.id) { // notre explosion, ou celle d'un bot, renverse les rivaux proches
  if (par !== reseau.id && (moi.surMoto ? moi.c : moi.pied).distanceTo(p) < portee) { const d = V().copy(moi.c).sub(p).setY(0).normalize(); dire({ k: 'coup', a: reseau.id, g: 3, d: [d.x, d.z], c: 1 }, par) }
  for (const a of rivaux()) { if (a.id === par) continue; const d = corpsDe(a).clone().sub(p); if (d.length() > portee) continue; d.setY(0).normalize(); reseau.envoyer({ k: 'coup', a: a.id, g: 3, d: [d.x, d.z], c: 1, i_: par }) }
}
function exploser(p, par, portee) {
  jouer('boum', loin(p)); secousse = Math.max(secousse, 0.7 * Math.max(0, 1 - (moi.surMoto ? moi.c : moi.pied).distanceTo(p) / 30)); if (bots.has(par)) return souffleSur(p, portee, par); if (par !== reseau.id) return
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

// ---- les bots, conduits par l'hôte : leurs messages partent chez les autres, et nous les recevons comme ceux d'un joueur
const bots = new Map()
function dire(m, de) { reseau.envoyer({ ...m, i_: de }); recevoir(m, de) }
const mondeDe = (id) => ({
  joints: () => { const a = autres.get(id)?.avatar; return a?.racine.visible ? a.J : moi.joints() }, dire: (m) => dire(m, id), libre: (de, vers) => { const d = de.distanceTo(vers); return arret(de, V().copy(vers).sub(de).normalize(), d).distanceTo(de) > d - 2 },
  objets: () => enPlace, ramasser: (i) => { const g = tours[i] + 1; enPlace[i] = null; prendre(i, undefined, g); reseau.envoyer({ k: 'objet', n: i, g, i_: id }) },
  pieges: armes.pieges, depieger: (n) => { armes.depieger(n); reseau.envoyer({ k: 'finpiege', n, i_: id }) }
})
let enPlace = [] // les objets qu'on peut ramasser en ce moment
function menerBots(dt, nb) {
  enPlace = lieux.map((o, i) => (objetsPris.has(i) ? null : o))
  const tous = [{ id: reseau.id, c: moi.c, v: moi.v, surMoto: moi.surMoto, immunise: moi.immunite > 0 || moi.etoile > 0 }, ...[...autres.values()].map((a) => { const p = bots.get(a.id)?.p; return p ? { id: a.id, c: p.c, v: p.v, surMoto: p.surMoto, immunise: p.immunite > 0 || p.etoile > 0 } : a })]
  for (const b of bots.values()) {
    b.p.temps = tempsRoute(); b.avancer(dt, PAS, nb, tous.filter((r) => r.id !== b.id)); const c = b.p.c
    if (b.p.surMoto && b.p.v.length() > 4) M.CAISSES.forEach((o, i) => {
      if (Math.abs(c.x - o.x) > 2.2 || Math.abs(c.z - o.z) > 2.2 || !extras.entiere(i) || Math.hypot(c.x - o.x, c.z - o.z) > o.t * 0.55 + 0.75 || c.y - 0.75 > o.y + o.t) return
      const G = prendre(500 + i, b.p.v); if (!G) return; b.p.score += G.pts; reseau.envoyer({ k: 'objet', n: 500 + i, i_: b.id })
      if (G.explose) souffleSur(V(o.x, o.y + 0.6, o.z), 5, b.id)
    })
  }
}

// ---- envoi de notre position, 20 fois par seconde ; l'hôte tient aussi le chrono
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000
let tick = 0, nEnvoi = 0
const etatDe = (p, id, w) => ({ k: 's', i_: id, t: Math.round(performance.now()), m: MODES.indexOf(p.mode), p: p.c.toArray().map(r2), q: p.q.toArray().map(r3), v: p.v.toArray().map(r2), d: r2(p.direction), o: p.pose, f: p.furie?.n ?? 0, ft: r3(p.furie?.t ?? 0), r: p.pied.toArray().map(r2), h: r2(p.capPied), c: r2(p.course), n: p.score, i: p.immunite > 0, g: r2(p.charge), z: p.regime > 0.5, u: p.turbo > 0, w, y: (p.etoile > 0 ? 1 : 0) | (p.bouclier > 0 ? 2 : 0) | (p.ralenti > 0 ? 4 : 0) })
setInterval(() => {
  if (!reseau) return
  reseau.envoyer(etatDe(moi, reseau.id, arme.balles > 0 ? (POUVOIRS[arme.type].genre ?? -1) + 1 : 0)); nEnvoi++
  if (phase === 'jeu') for (const b of bots.values()) { // chez nous 20 fois par seconde, chez les autres 10 : assez fluide, et deux fois moins lourd pour la connexion
    const m = etatDe(b.p, b.id, b.enMain); recevoir(m, b.id); if ((nEnvoi + b.numero) % 2) reseau.envoyer(m); const j = reseau.joueurs.find((j) => j.id === b.id); if (j) j.score = b.p.score
  }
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
  a.surMoto = s.m !== 3 && s.m !== 4; a.immunise = s.i || !!(s.y & 1); a.gaz = s.z; a.turbo = s.u; a.furie = s.f ? { n: s.f, t: M.borne(s.ft + (t - s.t) / 1000 / DUREE_FURIE, 0, 1) } : null; a.mode = MODES[s.m]; a.direction = s.d
  a.avatar.maj(dt, { mode: a.mode, c: a.c, q: a.q, v: a.v, direction: s.d, furie: a.furie, pose: s.o, pied: a.pied, capPied: s.h, course: s.c, charge: s.g, gaz: s.z }, camera)
  armes.porter(a.id, a.avatar, s.w - 1); armes.aura(a.id, a.avatar, s.y, corpsDe(a))
  const d = a.c.distanceTo(camera.position), vers = V().copy(a.c).sub(camera.position).normalize().dot(V(1, 0, 0).applyQuaternion(camera.quaternion))
  a.moteur?.regler(a.surMoto ? M.borne((s.z ? 0.5 : 0) + a.v.length() / 70, 0, 1) : 0, a.surMoto ? 0.9 * Math.max(0, 1 - d / 110) ** 2 : 0, vers * 0.7)
}

// ---------------------------------------------------------------- caméra
const cam = { creux: 0, roulis: 0, yaw: 0, ox: 0, oy: 0, c: moi.c.clone(), d: 5.4, angle: 0 }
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
  const dv = aPied ? 5 : 5.2 + Math.min(2.2, vh * 0.045) + (moi.mode === 'air' ? 1.1 : 0) + (moi.furie ? 0.9 : 0); cam.d += (dv - cam.d) * (1 - Math.exp(-3 * dt))
  // Pendant une Furie, la caméra prend du champ et passe sur le côté, puis revient derrière pour la réception.
  const tourne = moi.furie && !matchMedia('(prefers-reduced-motion: reduce)').matches ? Math.sin(Math.PI * moi.furie.t) * 1.15 : 0; cam.furie = (cam.furie ?? 0) + (tourne - (cam.furie ?? 0)) * (1 - Math.exp(-8 * dt))
  const yaw = cam.yaw + cam.ox + cam.furie, haut = 0.24 + cam.oy, p = camera.position
  cam.creux *= Math.exp(-6 * dt); p.set(cam.c.x - Math.sin(yaw) * Math.cos(haut) * cam.d, cam.c.y + 0.75 - cam.creux + Math.sin(haut) * cam.d, cam.c.z - Math.cos(yaw) * Math.cos(haut) * cam.d)
  // Un relief entre la caméra et le pilote : elle passe par-dessus.
  for (let i = 1; i <= 5; i++) { const s = i / 5, y = M.hauteur(M.melange(cam.c.x, p.x, s), M.melange(cam.c.z, p.z, s)) + 0.55; p.y = Math.max(p.y, cam.c.y + (y - cam.c.y) / s * (s === 1 ? 1 : 0.9)) }
  secousse *= Math.exp(-6 * dt)
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) p.add(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(secousse * 0.7))
  camera.lookAt(cam.c.x, cam.c.y + 0.7 - cam.creux * 0.4, cam.c.z)
  cam.roulis += ((moi.mode === 'roule' ? moi.direction * Math.min(1, vh / 25) * 0.055 : 0) - cam.roulis) * (1 - Math.exp(-4 * dt)); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) camera.rotateZ(cam.roulis)
  const fov = 62 + Math.min(16, vh * 0.32) + (moi.turbo > 0 ? 8 : 0); camera.fov += (fov - camera.fov) * (1 - Math.exp(-4 * dt)); camera.updateProjectionMatrix()
}

// ---------------------------------------------------------------- affichage de jeu
const fondCarte = document.createElement('canvas'); fondCarte.width = fondCarte.height = 256
{
  const c = fondCarte.getContext('2d'), d = c.createImageData(256, 256)
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const x = (i + 0.5) * M.DEMI / 128 - M.DEMI, z = (j + 0.5) * M.DEMI / 128 - M.DEMI, h = M.hauteur(x, z), l = M.borne(0.72 + (h - M.hauteur(x - 4, z - 4)) * 0.07, 0.35, 1.2), t = M.lisse(8, 80, h), p = M.dansParc(x, z), o = (j * 256 + i) * 4; const col = p ? [150, 158, 160] : M.piste(x, z) > 0.5 ? [120, 74, 44] : [M.melange(206, 158, t), M.melange(158, 88, t), M.melange(100, 58, t)]; for (let k = 0; k < 3; k++) d.data[o + k] = col[k] * l; d.data[o + 3] = 255 }
  c.putImageData(d, 0, 0)
}
let prochainHud = 0
function majHud(t) {
  if (t < prochainHud) return; prochainHud = t + 90
  const reste = Math.max(0, Math.min(fin - t, fin - depart)) / 1000, s = Math.ceil(reste)
  $('chrono').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('chrono').classList.toggle('presse', s <= 20)
  $('vitesse').textContent = Math.round((moi.surMoto ? moi.v.length() : 0) * 3.6);
  [...$('nitros').querySelectorAll('i')].forEach((e, i) => e.classList.toggle('plein', i < moi.nitro)); $('equilibre').style.setProperty('--v', Math.max(0, moi.stabilite)); $('double').classList.toggle('vu', moi.double)
  const cle = tirage ? '?' : arme.balles ? arme.type : '' // on ne redessine la case que si elle change
  if (cle !== $('cases').dataset.cle) { $('cases').dataset.cle = cle; $('case').classList.toggle('defile', !!tirage); if (!tirage) $('case').innerHTML = arme.balles ? icone(arme.type) : ''; $('case').style.setProperty('--c', arme.balles && !tirage ? POUVOIRS[arme.type].couleur : '#fff') }
  $('touchePouvoir').textContent = arme.balles && !tirage ? (manette.utilisee ? 'Carré □' : 'Clic gauche') : ''
  $('reste').textContent = !tirage && arme.balles > 1 ? arme.balles : ''
  const plein = moi.mana >= 1; $('furie').style.setProperty('--v', moi.furie ? 1 - moi.furie.t : moi.mana); $('furie').classList.toggle('pleine', plein); $('furie').lastElementChild.textContent = !plein ? '' : moi.mode !== 'air' ? 'Prête : vise un très gros saut' : moi.tempsDeVol() > DUREE_FURIE + 0.05 ? `Maintenant : ${manette.utilisee ? 'Croix ✕' : 'Espace'} !` : 'Saut trop court'
  const l = [{ ...profil, score: moi.score, moi: true }, ...[...autres.values()].map((a) => ({ ...a.profil, score: a.score }))].sort((a, b) => b.score - a.score)
  // Le combo en cours : figures du saut, multiplicateur, et le temps qu'il reste pour l'enchaîner.
  const vol = moi.mode === 'air' || moi.mode === 'grind', b = vol ? moi.bilan() : null, total = b?.total ?? moi.chaine, m = multiplier(total)
  $('combo').classList.toggle('vu', total > 0); $('combo').style.setProperty('--v', vol ? 1 : moi.tChaine / 3.5); $('combo').classList.toggle('chaud', m >= 3)
  $('combo').children[0].textContent = `×${String(m).replace('.', ',')}`; $('combo').children[1].textContent = b?.noms.length ? b.noms.join(' + ') : total ? `${total} figure${total > 1 ? 's' : ''} : enchaîne !` : ''
  const cleS = l.map((j) => j.nom + j.score).join(); if (cleS !== $('scores').dataset.cle) { $('scores').dataset.cle = cleS; $('scores').replaceChildren(...l.map((j) => { const li = ligne(j, pts(j.score), 'b'); if (j.moi) li.className = 'moi'; return li })) }
  $('conseil').textContent = moi.mode === 'debout' && moi.t > 0.6 ? `Cours jusqu’à ta moto (ou ${manette.utilisee ? 'Share' : k('KeyT')} pour la ramener)` : moi.mode === 'air' && moi.tAir > 0.25 && !moi.furie && reussies < 6 ? (manette.utilisee ? 'Stick ↑ ↓ salto   ← → vrille   R1 style   L1 tonneau' : `${k('KeyS')} ${k('KeyW')} salto   ${k('KeyA')} ${k('KeyD')} vrille   ${k('KeyE')} style   ${k('KeyQ')} tonneau`) : ''
  const c = $('carte').getContext('2d'), R = 95, e = 0.36 // px par mètre
  c.save(); c.clearRect(0, 0, 190, 190); c.beginPath(); c.arc(R, R, R, 0, 7); c.clip(); c.fillStyle = '#8a5a38'; c.fillRect(0, 0, 190, 190); c.translate(R, R); c.rotate(cam.yaw + cam.ox + Math.PI)
  const p = moi.surMoto ? moi.c : moi.pied
  c.drawImage(fondCarte, (-M.DEMI - p.x) * e, (-M.DEMI - p.z) * e, 2 * M.DEMI * e, 2 * M.DEMI * e)
  const point = (x, z, r, col) => { let dx = (x - p.x) * e, dz = (z - p.z) * e; const d = Math.hypot(dx, dz); if (r > 4 && d > 87) { dx *= 87 / d; dz *= 87 / d } c.fillStyle = col; c.beginPath(); c.arc(dx, dz, r, 0, 7); c.fill() }
  lieux.forEach((o, i) => { if (!objetsPris.has(i)) point(o.x, o.z, M.OBJETS[i].type === 'mystere' ? 1.7 : 2.8, POUVOIRS[M.OBJETS[i].type].couleur) })
  c.strokeStyle = '#fff'; c.lineWidth = 2
  for (const a of autres.values()) if (a.avatar.racine.visible) { point(a.c.x, a.c.z, 6, MOTOS[a.profil.moto][1]); c.stroke() }
  if (!moi.surMoto) { point(moi.c.x, moi.c.z, 5, '#fff') }
  c.rotate(-(cam.yaw + cam.ox + Math.PI)); c.rotate(-cam.ox); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 3); c.lineTo(-6, 7); c.fill(); c.restore()
}

// ---------------------------------------------------------------- effets
{ // taches d'encre : dessinées une fois
  const c = document.createElement('canvas'); c.width = 960; c.height = 540; const x = c.getContext('2d'), r = M.alea(12); x.fillStyle = '#120a1e'
  for (let i = 0; i < 15; i++) {
    const X = 60 + r() * 840, Y = 40 + r() * 400, R = 26 + r() * 62, f = r() * 6; x.beginPath(); for (let a = 0; a < 6.283; a += 0.05) { const q = R * (1 + 0.18 * Math.sin(a * 5 + f) + 0.12 * Math.sin(a * 11 + f * 3)); x.lineTo(X + Math.cos(a) * q, Y + Math.sin(a) * q) } x.fill()
    for (let j = 0; j < 7; j++) { const a = r() * 6.28, d = R * (1.3 + r() * 0.9); x.beginPath(); x.arc(X + Math.cos(a) * d, Y + Math.sin(a) * d, 3 + r() * 10, 0, 7); x.fill() }
    x.beginPath(); x.roundRect(X - 6, Y, 12, R + 40 + r() * 90, 6); x.fill()
  }
  $('encre').style.backgroundImage = `url(${c.toDataURL()})`
}
let resteP = 0
function traces(dt, p) { // poussière sous les roues, flammes de nitro, étincelles de grind
  const vh = p.v.length(), ar = V(0, 0, -0.75).applyQuaternion(p.q).add(p.c)
  if (p.mode === 'roule' && vh > 4) effets.trace(p, ar.x, ar.z)
  if (p.mode === 'roule' && vh > 3) {
    const parc = M.dansParc(p.c.x, p.c.z), glisse = Math.abs(p.direction ?? 0) * Math.min(1, vh / 14), y = M.hauteur(ar.x, ar.z), h = () => Math.random() - 0.5
    // Un sillage de poussière derrière la roue, plus épais en virage, et des mottes de terre projetées.
    for (let nb = dt * Math.min(85, vh * 3) * (1 + glisse) * (parc ? 0.4 : 1); nb > Math.random(); nb--) decor.souffler(ar.x + h() * 0.35, y + 0.12, ar.z + h() * 0.35, p.v.x * 0.2 + h() * 1.4, 0.7 + Math.random() * 1.6, p.v.z * 0.2 + h() * 1.4, parc ? 'beton' : 'poussiere', 0.6 + Math.random() * 0.7 + glisse * 0.4, 0.9 + Math.random() * 1.1)
    if (!parc && Math.random() < dt * 26 * (0.4 + glisse)) decor.souffler(ar.x, y + 0.1, ar.z, -p.v.x * 0.12 + h() * 3, 2 + Math.random() * 3, -p.v.z * 0.12 + h() * 3, 'motte', 0.09 + Math.random() * 0.08, 0.7)
  }
  if (p.turbo > 0 || p.turbo === true) for (let i = 0; i < 2; i++) { const o = V(-0.13, 0.17, -0.88).applyQuaternion(p.q).add(p.c), d = V(0, 0.05, -1).applyQuaternion(p.q); decor.souffler(o.x, o.y, o.z, p.v.x + d.x * 7 + Math.random() - 0.5, p.v.y + d.y * 7 + Math.random() - 0.5, p.v.z + d.z * 7 + Math.random() - 0.5, i ? 'bleu' : 'feu', 0.28, 0.16 + Math.random() * 0.12) }
  if (p.furie && vh > 3) { // la moto laisse un ruban de feu qui dessine sa trajectoire, sans cacher la figure
    const m = (p.avatar ?? avatar).moto, o = V(0, 0.35, -0.75).applyQuaternion(m.quaternion).add(m.position)
    for (let i = 0; i < 2; i++) decor.souffler(o.x, o.y, o.z, p.v.x * 0.15 + Math.random() - 0.5, p.v.y * 0.15 + Math.random() - 0.5, p.v.z * 0.15 + Math.random() - 0.5, i ? 'bleu' : 'feu', 0.26, 0.45)
  }
  if (p.mode === 'grind') for (let i = 0; i < 3; i++) decor.souffler(p.c.x, p.c.y - 0.6, p.c.z, p.v.x * 0.4 + (Math.random() - 0.5) * 4, Math.random() * 3, p.v.z * 0.4 + (Math.random() - 0.5) * 4, 'etincelle', 0.09, 0.35)
}

// ---------------------------------------------------------------- boucle
const PAS = 1 / 120, RIEN = { gaz: 0, frein: 0, dir: 0, pitch: 0, stick: 0, vrille: 0, roll: 0, saut: false, nitro: false, pose: 0, camera: 0 }
let avant = performance.now(), accu = 0, mesure = { t: 0, n: 0, lent: 0 }
function image(t) {
  const dt = Math.min(0.1, Math.max(0.0001, (t - avant) / 1000)); avant = t
  const jeu = phase === 'jeu', e = lire(dt, !moi.surMoto), arret = !$('pause').hidden, lance = jeu && t >= depart && t < fin
  if (jeu) {
    const c = Math.ceil((depart - t) / 1000); if (c !== dernierBip && c <= 3 && c >= 0) { dernierBip = c; annoncer(c || 'Go !'); jouer(c ? 'bip' : 'go') }
    if (e.muet) montrerFigure('', couper() ? 'Son coupé' : 'Son remis'); if (e.menu) pause(!arret)
    moi.temps = tempsRoute()
    attenteCoup -= dt
    const arme1 = arme.balles > 0 && moi.surMoto && moi.mode !== 'monte'; if (arme1) e.poing = false // armé, on tire au lieu de frapper
    const pret = arme1 && lance && !arret, montre = pret && !!POUVOIRS[arme.type].vise, mire = montre || (pret && e.tir) ? viser() : null; $('viseur').hidden = !montre; arme.attente -= dt; if (!e.tir) arme.relacher = false
    if (lance) { defiler(dt); dangers(dt) }
    verrouiller(dt, montre && arme.type === 'roquette'); alerter(dt)
    if (mire) { $('viseur').classList.toggle('cible', !!mire.cible); if (e.tir && !arme.relacher && arme.attente <= 0) utiliser(mire) }
    if (lance && !arret) { if (e.poing) frapper(nCoup % 2); if (e.reprendre) moi.recuperer() }
    const entrees = lance && !arret ? { ...e, camera: cam.yaw + cam.ox } : { ...RIEN }, tous = [...autres.values()]
    accu += dt; if (lance && bots.size) menerBots(dt, Math.floor(accu / PAS))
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
  avatar.maj(dt, { mode: moi.mode, c: vue.c, q: vue.q, v: moi.v, direction: moi.direction, furie: moi.furie, pose: moi.pose, pied: moi.pied, capPied: moi.capPied, course: moi.course, pantin: moi.mode === 'chute' ? moi.pantin : null, charge: moi.charge, gaz: e.gaz, impact: vue.impact, repos: !jeu }, camera)
  for (const a of autres.values()) majAutre(a, dt)
  armes.porter('moi', avatar, jeu && arme.balles > 0 ? POUVOIRS[arme.type].genre ?? -1 : -1); armes.aura('moi', avatar, jeu ? (moi.etoile > 0 ? 1 : 0) | (moi.bouclier > 0 ? 2 : 0) | (moi.ralenti > 0 ? 4 : 0) : 0, moi.surMoto ? vue.c : moi.pied); if (jeu && !$('viseur').hidden) avatar.nom.visible = false; else avatar.nom.visible = true
  armes.maj(dt, t / 1000, jeu ? [{ id: reseau.id, p: moi.surMoto ? moi.c : moi.pied }, ...[...autres.values()].filter((a) => a.avatar.racine.visible).map((a) => ({ id: a.id, p: corpsDe(a) }))] : [], exploser, camera.position)
  moteur?.regler(moi.regime, jeu ? (moi.surMoto ? 0.8 : 0.15) : 0)
  majCamera(dt); decor.maj(dt, camera, moi.surMoto ? moi.c : moi.pied); extras.maj(dt, jeu ? tempsRoute() : t / 1000, camera.position); effets.maj(dt); if (jeu) majHud(t)
  if (nImage++ % NIVEAUX[niveau].ombres === 0) renderer.shadowMap.needsUpdate = true
  post.rendre(jeu ? Math.min(1, Math.max(0, moi.v.length() - 22) / 24) : 0)
  // Ordinateur à la peine deux mesures de suite : on allège d'un cran.
  mesure.t += dt; mesure.n++; if (mesure.t >= 0.8) {
    const ips = mesure.n / mesure.t; mesure = { t: 0, n: 0, lent: ips < 54 && !document.hidden && t > 4000 ? mesure.lent + 1 : 0 }
    if (mesure.lent >= 2 && niveau < NIVEAUX.length - 1) alleger(niveau + 1)
  }
}
function alleger(n) { niveau = n; mesure.lent = 0; const q = NIVEAUX[n]; post.ao = q.ao; Avatar.couches = q.poils; post.lisser(q.lisse); taille() }
// Tout est montré une fois à la carte graphique avant de jouer, dans la bonne sortie : pas d'à-coups ensuite.
armes.prechauffer(() => { renderer.setRenderTarget(post.image); renderer.compile(scene, camera); renderer.setRenderTarget(null); renderer.shadowMap.needsUpdate = true; post.rendre(0) })
renderer.setAnimationLoop(image)
$('menu').hidden = false; $('chargement').style.cssText = 'opacity: 0; pointer-events: none'; setTimeout(() => $('chargement').remove(), 500)
if (!profil.nom) $('pseudo').focus()
addEventListener('pagehide', () => { if (reseau) { reseau.fini = true; reseau.peer.destroy() } }) // les autres voient tout de suite qu'on est parti
window.salto = { moi, bots, arme, donner, prendrePouvoir, get lieux() { return lieux }, armes, extras, cam, autres, get phase() { return phase }, renderer, verrou, effets, get niveau() { return niveau }, alleger, get reseau() { return reseau }, camera, scene, post } // pour déboguer depuis la console
