// Les bots : des pilotes conduits par l'ordinateur de l'hôte. Pour tous les autres, ce sont des joueurs comme les autres.
import * as THREE from '../vendor/three.module.js'
import * as M from './monde.js'
import { Pilote } from './physique.js'
import { DUREE_FURIE } from './furies.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), hasard = (a, b) => a + Math.random() * (b - a), tour = (a) => Math.atan2(Math.sin(a), Math.cos(a)), TAU = Math.PI * 2
// Ce qu'un bot sait utiliser, et ses chances de le tirer d'une boîte « ? ».
const TIRAGE = ['banane', 'banane', 'turbo3', 'turbo3', 'bouclier', 'ressort', 'ressort', 'mitrailleuse', 'mitrailleuse', 'roquette', 'roquette', 'etoile', 'foudre']
const COUPS = { mitrailleuse: 16, banane: 3, turbo3: 3, ressort: 2 }, ARMES = { mitrailleuse: 1, roquette: 2 }

// Les parcours : des points à suivre [x, z, vitesse maxi], le dernier est la lèvre du saut.
const PARCOURS = [
  ...M.TREMPLINS.filter((t) => t.L).map((t) => Object.assign([[t.x - t.dx * (t.L + 16), t.z - t.dz * (t.L + 16), 18], [t.x, t.z]], { lieu: 'desert' })),
  ...M.MONTAGNES.map((m) => { const c = Math.cos(m.a), s = Math.sin(m.a), en = (r, k, v) => [c * r - s * k, s * r + c * k, v]; return Object.assign([en(134, 24, 20), en(200, 24), en(264, 23, 18), en(290, 6, 10), en(284, -14, 9), en(262, -14), en(175, -14)], { lieu: 'sommet' }) }),
  [[-42, 0, 22], [20, 0]], [[36, 0, 22], [-20, 0]], [[-12, -25, 22], [17, -25]], [[3, -8, 22], [3, 34]]
]

const GOUTS = ['parc', 'desert', 'sommet'] // chacun a son coin préféré, pour qu'il y ait du monde partout

export class Bot {
  // monde : { joints(), dire(message), libre(de, vers), objets(), ramasser(i), pieges, depieger(n) }
  constructor(id, numero, monde) {
    this.id = id; this.numero = numero; this.monde = monde
    this.p = new Pilote((nom, d) => { if (nom === 'chute') monde.dire({ k: 'tombe', par: d?.par ?? '' }) }, monde.joints)
    this.demarrer()
  }
  demarrer() {
    const d = M.DEPARTS[this.numero - 1]
    Object.assign(this.p, { score: 0, nitro: 1, mana: 0, double: false }); this.p.placer(d.x, d.z, d.cap)
    Object.assign(this, { but: null, arme: '', balles: 0, attente: 0, coup: hasard(2, 5), etoileVue: 0, rafale: null, saut: null, bloque: 0, recule: 0, penser: Math.random() * 0.05, evite: 0, gene: 0, aTerre: 0, adresse: hasard(0.78, 0.93) })
    this.e = { gaz: 0, frein: 0, dir: 0, pitch: 0, roll: 0, vrille: 0, saut: false, nitro: false, pose: 0, camera: 0 }
  }

  // ---- ce que les autres lui font
  entendre(m, de) {
    const p = this.p
    if (m.k === 'coup' && m.a === this.id) p.encaisser(de, m.g, m.d[0], m.d[1])
    if (m.k === 'tir' && !m.g && m.a === this.id) { const d = V(m.v[0] - m.p[0], 0, m.v[2] - m.p[2]).normalize(); p.encaisser(de, 2, d.x, d.z) }
    if (m.k === 'tombe' && m.par === this.id) p.score += 250
    if (m.k === 'effet' && de !== this.id && !(p.immunite > 0 || p.etoile > 0 || p.parer(99))) { if (m.g) this.gene = 4; else { p.ralenti = 5; p.turbo = 0 } }
  }

  // ---- où aller
  choisir() {
    const { c } = this.p
    if (!this.balles && Math.random() < 0.35) { // une boîte pas trop loin
      const o = this.monde.objets().map((o, i) => o && { i, x: o.x, z: o.z, d: Math.hypot(o.x - c.x, o.z - c.z) }).filter((o) => o && o.d > 6 && o.d < 70).sort((a, b) => a.d - b.d)[Math.floor(Math.random() * 3)]
      if (o) { this.but = { pts: [[o.x, o.z]], i: 0, t: 0 }; return }
    }
    let mieux = 1e9, pts = PARCOURS[0]; const envie = Math.random() < 0.75 ? GOUTS[this.numero % 3] : GOUTS[Math.floor(Math.random() * 3)]
    for (const l of PARCOURS) { const d = Math.hypot(l[0][0] - c.x, l[0][1] - c.z) * hasard(0.4, 1.6) + ((l.lieu ?? 'parc') === envie ? 0 : 1e4); if (d < mieux && l !== this.dernier) { mieux = d; pts = l } }
    this.dernier = pts; this.but = { pts, i: 0, t: 0 }
  }
  conduire(dt) {
    const { p, e } = this, { c, v } = p, vit = Math.hypot(v.x, v.z); e.pitch = e.roll = e.vrille = e.pose = 0; e.saut = false
    if (!this.but || (this.but.t += dt) > 14 * this.but.pts.length) this.choisir()
    let b = this.but, [x, z, vmax = 40] = b.pts[b.i], d = Math.hypot(x - c.x, z - c.z)
    const reste = b.pts[b.i + 1] ? Math.max(5, vit * 0.4) : 3
    if (d < reste) { if (b.pts[++b.i]) { b.t = 0;[x, z, vmax = 40] = b.pts[b.i]; d = Math.hypot(x - c.x, z - c.z) } else { this.but = null; return } }
    if (d < vit * 1.2 && b.pts[b.i][2]) vmax = Math.min(vmax, b.pts[b.i][2]); else if (b.pts[b.i][2]) vmax = 40
    const f = V(0, 0, 1).applyQuaternion(p.q); let ecart = tour(Math.atan2(x - c.x, z - c.z) - Math.atan2(f.x, f.z))
    // Un rocher, un cactus ou un poteau devant : on passe à côté.
    this.evite *= Math.exp(-3 * dt)
    for (const l of [4, 9, 14]) {
      const X = c.x + f.x * l, Z = c.z + f.z * l, o = l < d && M.obstacleProche(X, M.hauteur(X, Z) + 0.6, Z, 1); if (!o) continue
      this.evite = (f.z * (o.x - c.x) - f.x * (o.z - c.z) > 0 ? -1 : 1) * 0.9; vmax = Math.min(vmax, 16); break
    }
    ecart += this.evite + (this.gene > 0 ? Math.sin(p.t * 5) * 0.6 : 0)
    if (Math.abs(ecart) > 1) vmax = 7; else if (Math.abs(ecart) > 0.45) vmax = Math.min(vmax, 15)
    e.dir = M.borne(ecart * 2.4, -1, 1); e.gaz = vit < vmax ? 1 : 0; e.frein = vit > vmax + 4 ? 1 : 0
    e.nitro = p.nitro > 0 && !(p.turbo > 0) && Math.abs(ecart) < 0.1 && d > 40 && Math.random() < dt * 0.5
    // Coincé contre un mur : marche arrière, puis on va ailleurs.
    this.bloque = vit < 1.5 ? this.bloque + dt : 0
    if (this.bloque > 1.4) { this.recule = 1.1; this.bloque = 0; this.but = null; if (++this.fois > 2) { this.fois = 0; p.recuperer() } }
    if (vit > 8) this.fois = 0
    if ((this.recule -= dt) > 0) { e.gaz = 0; e.frein = 1; e.dir = -e.dir }
  }

  // ---- en l'air : un tour s'il a le temps, puis il se remet droit
  voltige() {
    const { p, e } = this, reste = p.resteVol(), s = this.saut ??= { axe: '', pose: 0, rate: Math.random() > this.adresse, furie: Math.random() < 0.6, repos: Math.random() < 0.25 }
    e.gaz = e.frein = e.dir = e.pitch = e.roll = e.vrille = e.pose = 0; e.saut = false
    if (p.tAir < 0.12 || p.furie) return
    if (s.furie && p.mana >= 1 && !p.furieFaite && p.tempsDeVol() > DUREE_FURIE + 0.1) { e.saut = true; return }
    if (!s.axe && !s.repos && reste > 1.1) { const [a, k, sens] = [['pitch', 'x', -1], ['pitch', 'x', 1], ['vrille', 'y', 1], ['vrille', 'y', -1], ['roll', 'z', 1]][Math.floor(Math.random() * 5)]; Object.assign(s, { axe: a, k, sens, debut: p.tours[k], fini: false }); if (reste > 1.9 && Math.random() < 0.15) s.pose = 1 + Math.floor(Math.random() * 6) }
    if (s.axe && !s.fini) { if (Math.abs(p.tours[s.k] - s.debut) > TAU - 1.05 && !s.rate) { s.fini = true; if (reste > 2.1 && Math.random() < 0.3) s.axe = '' } else e[s.axe] = s.sens }
    if (s.pose && (reste > 0.8 || s.rate)) e.pose = s.pose
  }

  // ---- se battre
  combattre(dt, rivaux) {
    const { p, monde } = this, c = p.c, av = V(0, 0, 1).applyQuaternion(p.q), proches = rivaux.filter((r) => r.surMoto && !r.immunise)
    this.coup -= dt; this.attente -= dt
    if (this.coup <= 0) {
      const r = proches.find((r) => r.c.distanceTo(c) < 2.9)
      if (r) { this.coup = hasard(1.4, 3.5); const d = V().copy(r.c).sub(c).setY(0).normalize(), g = Math.random() < 0.5 ? 0 : 1; monde.dire({ k: 'coup', a: r.id, g, d: [d.x, d.z], c: d.dot(V(1, 0, 0).applyQuaternion(p.q)) >= 0 ? 1 : -1 }) }
    }
    if (p.etoile > 0 && (this.etoileVue -= dt) <= 0) for (const r of proches) if (r.c.distanceTo(c) < 2.4) { this.etoileVue = 0.5; const d = V().copy(r.c).sub(c).setY(0).normalize(); monde.dire({ k: 'coup', a: r.id, g: 3, d: [d.x, d.z], c: 1 }) }
    if (!this.balles || this.attente > 0) return
    const devant = (max) => { const l = proches.filter((r) => { const d = V().copy(r.c).sub(c), n = d.length(); return n < max && n > 6 && d.dot(av) / n > 0.75 }); return l[Math.floor(Math.random() * l.length)] }
    const tir = () => V(-0.36, 0.5, 1.15).applyQuaternion(p.q).add(c)
    let fait = false
    if (this.arme === 'bouclier') { p.bouclier = 25; fait = true }
    if (this.arme === 'turbo3' && p.mode === 'roule' && Math.abs(this.e.dir) < 0.3) { p.turbo = 2; fait = true; this.attente = 3 }
    if (this.arme === 'ressort' && p.mode === 'roule' && p.v.length() > 10) { fait = p.bondir(); this.attente = 6 }
    if (this.arme === 'etoile' && proches.some((r) => r.c.distanceTo(c) < 30)) { p.etoile = 8; p.ralenti = 0; fait = true }
    if (this.arme === 'foudre') { monde.dire({ k: 'effet', g: 0 }); fait = true }
    if (this.arme === 'banane' && p.mode === 'roule') { const q = V().copy(av).multiplyScalar(-2.2).add(c); q.y = M.hauteur(q.x, q.z); monde.dire({ k: 'piege', n: 1 + Math.floor(Math.random() * 9e6), p: q.toArray() }); fait = true; this.attente = hasard(2, 7) }
    if (this.arme === 'roquette') { const r = devant(80); this.attente = 0.5; if (r && monde.libre(tir(), r.c)) { const de = tir(); monde.dire({ k: 'tir', a: r.id, g: 1, p: de.toArray(), v: V().copy(r.c).sub(de).normalize().toArray() }); fait = true } }
    if (this.arme === 'mitrailleuse') {
      const r = this.rafale?.surMoto && this.rafale.c.distanceTo(c) < 55 ? this.rafale : devant(45); this.rafale = r; this.attente = r ? 0.11 : 0.4
      if (r) { const de = tir(), touche = Math.random() < 0.42 && monde.libre(de, r.c), vers = V().copy(r.c).add(V(hasard(-1, 1), hasard(-0.5, 1), hasard(-1, 1)).multiplyScalar(touche ? 0.2 : 1.6)); monde.dire({ k: 'tir', a: touche ? r.id : '', g: 0, p: de.toArray(), v: vers.toArray() }); fait = true }
    }
    if (fait) this.balles--
  }
  donner(type) {
    if (type === 'nitro') { if (this.p.nitro >= 3) return false; this.p.nitro++; return true }
    if (type === 'x2' || this.balles) return false
    this.arme = TIRAGE.includes(type) ? type : TIRAGE[Math.floor(Math.random() * TIRAGE.length)]; this.balles = COUPS[this.arme] ?? 1; this.attente = hasard(1.7, 4.5); return true
  }
  get enMain() { return this.balles ? ARMES[this.arme] ?? 0 : 0 }

  // Un pas de jeu : il réfléchit 30 fois par seconde, la moto avance 120 fois.
  avancer(dt, pas, nb, rivaux) {
    const { p, e, monde } = this
    if ((this.penser -= dt) <= 0) {
      const d = 1 / 30 - Math.max(-0.05, this.penser); this.penser = 1 / 30; this.gene -= d
      if (p.mode === 'roule') { this.saut = null; this.aTerre = 0; this.conduire(d) } else if (p.mode === 'air') this.voltige()
      else if (p.mode === 'debout') { Object.assign(e, { gaz: 1, frein: 0, dir: 0, camera: Math.atan2(p.c.x - p.pied.x, p.c.z - p.pied.z) }); if ((this.aTerre += d) > 7) { this.aTerre = 0; p.recuperer() } } else Object.assign(e, { gaz: 1, frein: 0, dir: 0, pitch: 0, roll: 0, vrille: 0, pose: 0, saut: false })
      if (p.surMoto && p.mode !== 'monte') this.combattre(d, rivaux)
      const q = p.surMoto ? p.c : p.pied
      monde.objets().forEach((o, i) => { if (o && Math.abs(q.x - o.x) < 2.3 && Math.abs(q.z - o.z) < 2.3 && Math.abs(q.y - o.y) < 2.3 && this.donner(M.OBJETS[i].type)) monde.ramasser(i) })
      if (p.mode === 'roule') for (const [n, b] of monde.pieges) if (Math.hypot(q.x - b.p.x, q.z - b.p.z) < 1.1 && Math.abs(q.y - 0.75 - b.p.y) < 1 && (b.par !== this.id || b.vie < 58.5)) { monde.depieger(n); p.encaisser(b.par === this.id ? null : b.par, 4, 0, 0) }
    }
    for (let i = 0; i < nb; i++) { p.pas(pas, e, rivaux); e.nitro = false }
  }
}
