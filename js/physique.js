// La conduite, les figures, les chutes. Aucun rendu ici : ce fichier se teste avec Node (test.mjs).
// Repère de la moto : +Z devant, +Y en haut, +X à gauche.
import * as THREE from '../vendor/three.module.js'
import { FURIES, DUREE_FURIE } from './furies.js'
import { hauteur, normale, dansParc, piste, obstacleProche, RAILS, VOITURES, placeVoiture, borne, melange, DEMI } from './monde.js'

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion()
export const GRAVITE = 12.5, GARDE = 0.75 // GARDE : hauteur du centre de la moto au-dessus du sol
const VMAX = 31, VNITRO = 44, TAU = Math.PI * 2
export const MODES = ['roule', 'air', 'grind', 'chute', 'debout', 'monte']
// Poses tenues : nom, points par seconde, temps qu'il faut pour se remettre en selle après l'avoir lâchée.
export const POSES = [null, ['Superman', 420, 0.1], ['Sans les mains', 360, 0.08], ['Can-can', 380, 0.08], ['Poirier', 850, 0.3], ['Surf sur la selle', 700, 0.25], ['Sieste', 700, 0.25]]
const PTS_FURIE = 5000, PLEIN = 6500, TENIR = 3.5 // TENIR : secondes au sol avant que l'enchaînement retombe
export const multiplier = (nb) => Math.min(5, 1 + 0.5 * Math.max(0, nb - 1)) // 2 figures ×1,5, 3 ×2, 4 ×2,5… ×5 au plus
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1)
const t1 = V(), t2 = V(), t3 = V(), n = V(), q1 = Q(), m1 = new THREE.Matrix4()

export function base(avant, haut, out) { // orientation à partir d'une direction et d'une normale
  t1.copy(haut).cross(avant).normalize(); t2.copy(t1).cross(haut).normalize()
  return out.setFromRotationMatrix(m1.makeBasis(t1, haut, t2))
}

// Un missile tourne vers sa cible, mais pas plus vite que `tour` radians par seconde : un écart au dernier moment l'esquive.
export function guider(v, p, cible, tour, dt) {
  const vit = v.length(); t1.copy(cible).sub(p).normalize(); t2.copy(v).divideScalar(vit)
  const a = t2.angleTo(t1); if (a < 1e-4) return a
  t3.copy(t2).cross(t1); if (t3.lengthSq() < 1e-8) t3.copy(Y); v.applyAxisAngle(t3.normalize(), Math.min(a, tour * dt)); return a
}

// ---------------------------------------------------------------- pantin (chute du pilote)
export const ARTICULATIONS = ['bassin', 'buste', 'tete', 'epauleG', 'epauleD', 'coudeG', 'coudeD', 'mainG', 'mainD', 'hancheG', 'hancheD', 'genouG', 'genouD', 'piedG', 'piedD']
const LIENS = [[0, 1], [1, 2], [1, 3], [1, 4], [3, 4], [0, 9], [0, 10], [9, 10], [3, 9], [4, 10], [3, 10], [4, 9], [3, 5], [4, 6], [5, 7], [6, 8], [9, 11], [10, 12], [11, 13], [12, 14], [2, 3], [2, 4]]
const LONGUEURS = [0.5, 0.26, 0.2, 0.2, 0.4, 0.1, 0.1, 0.2, 0.5, 0.5, 0.58, 0.58, 0.29, 0.29, 0.28, 0.28, 0.44, 0.44, 0.46, 0.46, 0.33, 0.33]
export class Pantin {
  constructor(joints, vitesse) {
    this.p = joints.map((j) => j.clone())
    // Le haut du corps part plus vite que le bassin : on bascule par-dessus le guidon.
    this.avant = joints.map((j, i) => j.clone().addScaledVector(vitesse, -(1 + borne(j.y - joints[0].y, -0.6, 0.8) * 0.28) / 120).add(t1.set(Math.sin(i * 7), Math.sin(i * 5), Math.sin(i * 3)).multiplyScalar(0.012)))
  }
  pas(dt, cible) {
    let mouvement = 0
    for (let i = 0; i < this.p.length; i++) {
      const p = this.p[i], a = this.avant[i], vx = (p.x - a.x) * 0.998, vy = (p.y - a.y) * 0.998, vz = (p.z - a.z) * 0.998
      mouvement += Math.abs(vx) + Math.abs(vy) + Math.abs(vz)
      a.copy(p); p.x += vx; p.y += vy - GRAVITE * dt * dt; p.z += vz
    }
    if (cible) { t1.copy(cible).sub(this.p[0]).multiplyScalar(0.04); for (const p of this.p) p.add(t1) }
    for (let k = 0; k < 5; k++) {
      LIENS.forEach(([a, b], i) => {
        const d = t1.copy(this.p[b]).sub(this.p[a]), l = d.length() || 1e-4
        d.multiplyScalar((l - LONGUEURS[i]) / l / 2); this.p[a].add(d); this.p[b].sub(d)
      })
    }
    for (let i = 0; i < this.p.length; i++) {
      const p = this.p[i], sol = hauteur(p.x, p.z) + (i === 2 ? 0.2 : 0.1)
      if (p.y < sol) { p.y = sol; const a = this.avant[i], chute = Math.min(0, p.y - a.y); a.x = melange(a.x, p.x, 0.07); a.z = melange(a.z, p.z, 0.07); a.y = p.y + (chute < -0.02 ? chute * 0.3 : 0) } // petit rebond
    }
    return mouvement / this.p.length / dt
  }
}

// Les deux roues touchent le sol : hauteur du point d'appui de la moto et pente sous elle, pour qu'aucune roue n'entre dans une rampe.
const EMP = 0.74, g3 = V()
function appui(x, z, f, out) {
  const l = Math.hypot(f.x, f.z) || 1, fx = f.x / l, fz = f.z / l, hC = hauteur(x, z); let av = hauteur(x + fx * EMP, z + fz * EMP), ar = hauteur(x - fx * EMP, z - fz * EMP)
  if (av < 2 * hC - ar - 0.3) av = 2 * hC - ar; else if (ar < 2 * hC - av - 0.3) ar = 2 * hC - av // une roue au-dessus du vide
  const p = (av - ar) / (2 * EMP), d = (hauteur(x + fz * 0.4, z - fx * 0.4) - hauteur(x - fz * 0.4, z + fx * 0.4)) / 0.8
  out.set(-(p * fx + d * fz), 1, -(p * fz - d * fx)).normalize()
  return Math.max(hC, (av + ar) / 2)
}
// Un flanc trop raide pour y monter (dos d'un tremplin, bord d'un module), à moins d'un mètre devant.
function mur(c, v, out) {
  const l = Math.hypot(v.x, v.z); if (l < 0.5) return false
  const dx = v.x / l, dz = v.z / l, bas = c.y - GARDE, h2 = hauteur(c.x + dx * 0.95, c.z + dz * 0.95); if (h2 < bas + 0.55) return false
  const h1 = hauteur(c.x + dx * 0.55, c.z + dz * 0.55), h0 = hauteur(c.x + dx * 0.2, c.z + dz * 0.2)
  if (Math.max(h2 - h1, h1 - h0) < 0.85) return false // moins de 65° : ça se monte
  const e = 0.3, x = c.x + dx * (h2 - h1 > h1 - h0 ? 0.75 : 0.38), z = c.z + dz * (h2 - h1 > h1 - h0 ? 0.75 : 0.38)
  out.set(hauteur(x - e, z) - hauteur(x + e, z), 0, hauteur(x, z - e) - hauteur(x, z + e)); if (out.lengthSq() < 1e-6) out.set(-dx, 0, -dz); out.normalize()
  return v.dot(out) < 0
}

// ---------------------------------------------------------------- la moto et son pilote
export class Pilote {
  constructor(signaler, joints) {
    this.signaler = signaler // (nom, données) : sons, textes, réseau
    this.joints = joints     // () => positions des articulations du pilote, pour lancer le pantin
    this.c = V(); this.v = V(); this.q = Q(); this.w = V(); this.avant = V()
    this.pied = V(); this.score = 0; this.nitro = 1; this.double = false; this.mana = 0; this.temps = null
    this.placer(0, 0, 0)
  }
  placer(x, z, cap) {
    this.c.set(x, hauteur(x, z) + GARDE, z); this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.q.setFromAxisAngle(Y, cap)
    this.mode = 'roule'; this.t = 0; this.immunite = 2; this.stabilite = 1; this.turbo = 0; this.charge = 0; this.regime = 0; this.etoile = 0; this.bouclier = 0; this.ralenti = 0
    this.direction = 0; this.pose = 0; this.retour = 0; this.rail = null; this.pasDeRail = 0; this.zone = null; this.derniere = ''; this.nStyle = 0; this.chaine = 0; this.tChaine = 0; this.vues = []; this.pied.copy(this.c); this.capPied = cap; this.course = 0
    this.debutVol()
  }
  debutVol() {
    this.tours = { x: 0, y: 0, z: 0 }; this.tPose = [0, 0, 0, 0, 0, 0, 0, 0]; this.enSelleDans = 0; this.tMele = 0; this.rythme = 0; this.enStyle = false; this.stylePret = false; this.furie = null; this.furieFaite = null; this.tAir = 0; this.tGrind = this.tGrind && this.mode === 'grind' ? this.tGrind : 0
    this.depart = this.depart ?? V(); this.depart.copy(this.c); this.zoneVol = dansParc(this.c.x, this.c.z) ? 'parc' : 'montagne'
    this.verrou = { pitch: null, yaw: null, roll: null, special: null }
  }
  get surMoto() { return this.mode !== 'chute' && this.mode !== 'debout' }

  tomber(par = null, voiture = false) {
    if (!this.surMoto) return
    this.pantin = new Pantin(this.joints(), t3.copy(this.v).multiplyScalar(0.85).add(t2.set(0, 2.2, 0)).clone())
    const furie = !!this.furie; this.mode = 'chute'; this.t = 0; this.pose = 0; this.furie = null; this.mana = Math.max(0, this.mana - 0.3); this.rail = null; this.tGrind = 0; this.charge = 0; this.turbo = 0; this.calme = 0
    this.chaine = 0; this.tChaine = 0; this.vues = []
    const l = Math.min(1, this.v.length() / 25) // plus on allait vite, plus la moto part en tonneaux
    this.w.set(3 + 7 * l, Math.sin(this.c.z * 7) * 4, Math.sin(this.c.x * 9) * 6 * l + 2)
    this.v.multiplyScalar(0.75)
    this.signaler('chute', { par, voiture, furie })
  }
  // Un rival nous frappe : `genre` 0 = coup de poing, 1 = coup de pied.
  parer(force) { if (this.bouclier <= 0) return false; this.bouclier = Math.max(0, this.bouclier - force); if (!this.bouclier) this.immunite = 1; this.signaler('bouclier'); return true }
  // Le ressort : on s'envole, du sol comme en plein vol.
  bondir() {
    if ((this.mode !== 'roule' && this.mode !== 'air') || this.furie) return false // pas d'aide pendant une Furie
    this.v.y = Math.max(this.v.y, 0) + 13; this.c.y += 0.08; if (this.mode === 'roule') { this.charge = 0; this.decoller() }
    this.signaler('ressort'); return true
  }
  encaisser(par, genre, dx, dz) {
    if (this.immunite > 0 || this.etoile > 0 || this.parer(genre === 2 ? 2 : 99)) return
    if (this.mode === 'debout' && genre === 2) return // on ne mitraille pas quelqu'un à terre
    if (this.mode === 'debout') { this.v.set(dx * 7, genre === 3 ? 6 : 2, dz * 7); this.t = 0; this.pantin = new Pantin(this.joints(), this.v); this.mode = 'chute'; this.calme = 0; return this.signaler('chute', { par }) }
    if (!this.surMoto) return
    const [force, degats] = [[2, 0.4], [4, 0.6], [0.4, 0.13], [9, 9], [1, 9]][genre] // poing, pied, balle, explosion, banane
    if (genre === 3) this.v.y += 6
    this.v.x += dx * force; this.v.z += dz * force
    this.stabilite -= degats
    this.signaler('coup', { genre })
    if (this.stabilite <= 0) this.tomber(par)
  }

  pas(dt, e, rivaux = []) {
    this.t += dt; this.immunite = Math.max(0, this.immunite - dt); for (const k of ['etoile', 'bouclier', 'ralenti']) this[k] = Math.max(0, this[k] - dt); this.pasDeRail -= dt
    if (Math.max(Math.abs(this.c.x), Math.abs(this.c.z)) > DEMI - 8) { this.placer(-58, 0, Math.PI / 2); this.signaler('texte', { gros: 'RETOUR AU PARC' }) }
    if (this.surMoto) this.stabilite = Math.min(1, this.stabilite + dt * 0.1)
    if (this.temps !== null) { this.temps += dt; if (this.immunite <= 0 && this.etoile <= 0 && this.mode !== 'chute' && this.mode !== 'monte') this.traverser() }
    if (this.mode === 'chute' || this.mode === 'debout') return this.aTerre(dt, e)
    if (this.mode === 'monte') return this.remonter(dt)
    if (this.mode === 'roule' && this.tChaine > 0 && (this.tChaine -= dt) <= 0) { this.chaine = 0; this.vues = [] }
    // Le guidon suit plus doucement à grande vitesse, et revient au centre plus vite qu'il ne s'en écarte.
    const vif = melange(11, 6.5, Math.min(1, this.v.length() / VMAX)) * (Math.abs(e.dir) < Math.abs(this.direction) ? 1.35 : 1)
    this.direction += (e.dir - this.direction) * (1 - Math.exp(-vif * dt))
    if (e.nitro && this.nitro >= 1 && this.turbo <= 0) { this.nitro--; this.turbo = 2.6; this.signaler('nitro') }
    this.turbo = Math.max(0, this.turbo - dt)
    this.regime += ((e.gaz ? 0.55 + 0.45 * Math.min(1, this.v.length() / VMAX) : Math.min(0.6, this.v.length() / VMAX * 0.6)) - this.regime) * (1 - Math.exp(-7 * dt))
    if (this.mode === 'grind') this.glisser(dt, e)
    else if (this.mode === 'roule') this.rouler(dt, e)
    else this.voler(dt, e)
    if (this.surMoto) this.heurter(dt, rivaux)
  }

  // Une voiture arrive : on vole.
  traverser() {
    const p = this.mode === 'debout' ? this.pied : this.c
    for (const w of VOITURES) {
      const a = placeVoiture(w, this.temps, auto), x = p.x - a.x, z = p.z - a.z
      if (Math.abs(x * a.dx + z * a.dz) > 2.6 || Math.abs(-x * a.dz + z * a.dx) > 1.3 || p.y - (this.mode === 'debout' ? 0 : GARDE) > a.y + 1.35) continue
      const c = Math.sign(-x * a.dz + z * a.dx) || 1
      if (this.parer(99)) { this.v.set(a.dx * 15, 6, a.dz * 15); return }
      if (this.mode === 'debout') { this.pantin = new Pantin(this.joints(), t3.set(a.dx * 13, 7, a.dz * 13).clone()); this.mode = 'chute'; this.t = 0; this.calme = 0; this.signaler('chute', { voiture: true }) }
      else { this.v.set(a.dx * 15 - a.dz * c * 5, 8, a.dz * 15 + a.dx * c * 5); this.tomber(null, true) }
      return this.signaler('klaxon')
    }
  }

  rouler(dt, e) {
    const { c, v, q } = this
    const f = this.avant.copy(Z).applyQuaternion(q); appui(c.x, c.z, f, n); f.addScaledVector(n, -f.dot(n)).normalize()
    let s = v.dot(f)
    const adherence = piste(c.x, c.z) > 0.4 || dansParc(c.x, c.z) ? 8 : 5.5
    if (this.retour > 0) { // réception en marche arrière : la moto pivote toute seule
      const d = Math.min(this.retour, 9 * dt); this.retour -= d; f.applyAxisAngle(n, d)
    } else {
      const tourne = this.direction * melange(2.7, 1.15, Math.min(1, Math.abs(s) / VMAX)) * Math.min(1, Math.abs(s) / 3.5) * (e.frein && s > 6 ? 1.45 : 1) * (s < -0.5 ? -1 : 1)
      f.applyAxisAngle(n, tourne * dt)
      t3.copy(n).cross(f) // la gauche de la moto
      const cote = v.dot(t3), avant = v.length()
      v.addScaledVector(t3, -cote * (1 - Math.exp(-adherence * (e.frein && s > 6 ? 0.35 : 1) * dt)))
      s = v.dot(f)
      if (s > 2) v.addScaledVector(f, (avant - v.length()) * 0.75) // tourner ne casse pas la vitesse
      const vite = this.turbo > 0 || this.etoile > 0, max = this.ralenti > 0 ? 11 : vite ? VNITRO : VMAX, moteur = vite ? 30 : 16
      s = v.dot(f)
      if (e.gaz && s < max) v.addScaledVector(f, e.gaz * moteur * (1 - Math.max(0, s / max) ** 2) * dt)
      if (s > max) v.addScaledVector(f, -(s - max) * (this.ralenti > 0 ? 2.5 : 0.9) * dt)
      if (e.frein) v.addScaledVector(f, s > 0.6 ? -Math.min(s / dt, 21 * e.frein) * dt : s > -6 ? -8 * e.frein * dt : 0)
      if (!e.gaz && !e.frein) { const l = v.length(); if (l > 1e-3) v.multiplyScalar(Math.max(0, l - (l < 3 ? 6.5 : 1.6) * dt) / l) }
    }
    if (e.saut) this.charge = Math.min(1, this.charge + dt / 0.5)
    else if (this.charge > 0) { v.addScaledVector(n, 3.5 + 4.3 * this.charge); c.addScaledVector(n, 0.06); this.signaler('saut'); this.charge = 0; return this.decoller() }
    v.y -= GRAVITE * dt
    const vn = v.dot(n)
    if (vn < 0) v.addScaledVector(n, -vn)
    if (this.buter()) return
    c.addScaledVector(v, dt)
    // Le sol se dérobe (lèvre d'un tremplin, crête) : la moto s'envole.
    const sol = appui(c.x, c.z, f, n), ecart = (c.y - sol) * n.y - GARDE, fuite = v.dot(n)
    if (fuite < -11 && n.y < 0.55) return this.tomber()
    if (ecart > 0.02 && (fuite > 1.4 || ecart > 0.2)) return this.decoller()
    c.addScaledVector(n, -ecart)
    if (Math.abs(fuite) < 1.4 || fuite < 0) v.addScaledVector(n, -fuite)
    f.addScaledVector(n, -f.dot(n)).normalize()
    // Le corps suit le cap tout de suite et la pente un peu plus doucement.
    t3.copy(Y).applyQuaternion(q).lerp(n, 1 - Math.exp(-13 * dt)).normalize()
    base(f, t3, q)
    this.w.set(0, 0, 0)
  }

  // Contre un flanc vertical : on rebondit, ou on tombe si on arrive vite et de face.
  buter() {
    if (!mur(this.c, this.v, g3)) return false
    const vn = -this.v.dot(g3); if (vn > 11) { this.v.addScaledVector(g3, vn * 1.3); this.tomber(); return true }
    this.v.addScaledVector(g3, vn * 1.25); if (vn > 3) this.signaler('choc', { choc: vn }); return false
  }

  decoller() { this.mode = 'air'; this.debutVol() }

  // Une touche qui sert aussi à conduire (gaz, frein), déjà enfoncée au décollage, ne lance pas de figure : il faut la relâcher puis réappuyer.
  // Le stick ne sert pas à conduire en avant ou en arrière : il n'est jamais bloqué.
  axe(nom, val) {
    if (this.verrou[nom] === null) this.verrou[nom] = Math.abs(val) > 0.3 ? Math.sign(val) : 0
    if (this.verrou[nom] && Math.sign(val) === this.verrou[nom] && Math.abs(val) > 0.3) return 0
    this.verrou[nom] = 0
    return val
  }

  voler(dt, e) {
    const { c, v, q, w } = this
    this.tAir += dt
    v.y -= GRAVITE * dt
    if (this.turbo > 0) { t3.set(v.x, 0, v.z).normalize(); v.addScaledVector(t3, 9 * dt) }
    if (this.buter()) return
    c.addScaledVector(v, dt)
    const special = this.axe('special', e.saut ? 1 : 0)
    if (special && !this.furie && !this.furieFaite && this.mana >= 1) this.lancerFurie()
    if (this.furie) return this.jouerFurie(dt)
    const touche = this.axe('pitch', e.pitch), stick = this.tAir > 0.1 ? e.stick ?? 0 : 0, pitch = Math.abs(stick) > Math.abs(touche) ? stick : touche, cle = this.axe('yaw', e.vrille), sy = this.tAir > 0.3 ? e.stickY ?? 0 : 0, yaw = Math.abs(sy) > Math.abs(cle) ? sy : cle, roll = this.axe('roll', e.roll)
    // Les côtés : la moto dérive un peu de ce côté.
    t2.copy(Z).applyQuaternion(q).setY(0); if (t2.lengthSq() > 0.05) { t2.normalize(); v.x += t2.z * e.dir * 4.5 * dt; v.z -= t2.x * e.dir * 4.5 * dt }
    // Juste avant de toucher, si la moto est presque droite, elle finit de se redresser même si la touche est encore tenue.
    const h0 = c.y - GARDE - hauteur(c.x, c.z), bientot = v.y < 0 && h0 < -v.y * 0.28 && t1.copy(Y).applyQuaternion(q).y > 0.35
    const k = 1 - Math.exp(-6.5 * dt)
    // Une seule touche pour les figures de style : chaque nouvel appui en donne une autre.
    if (!e.style) this.stylePret = true; else if (this.stylePret) { this.stylePret = false; this.enStyle = true; this.nStyle = this.nStyle % 6 + 1 }
    if (!e.style) this.enStyle = false
    const pose = this.enStyle ? this.nStyle : e.pose ?? 0
    this.pose = this.tAir > 0.12 && !bientot ? pose : 0
    if (this.pose) { this.tPose[this.pose] += dt; this.enSelleDans = POSES[this.pose][2] } else this.enSelleDans -= dt
    if ([pitch, yaw, roll, this.pose].filter((x) => Math.abs(x) > 0.3).length > 1) this.tMele += dt // plusieurs figures en même temps
    if (!bientot && Math.abs(pitch) + Math.abs(yaw) + Math.abs(roll) > 0.15) {
      // Un tour en 1,5 s dans les grands sauts, comme en vrai ; plus vite dans les petits, sinon il ne boucle pas.
      const r = this.rythme ||= borne(7.6 / Math.max(0.1, this.resteVol() - 0.05), 4.7, 7.2)
      w.x += (pitch * r - w.x) * k; w.y += (yaw * r - w.y) * k; w.z += (-roll * r - w.z) * k
    } else {
      // Touches lâchées : la moto se remet dans l'axe de la réception.
      const h = Math.max(0, c.y - hauteur(c.x, c.z)), tt = Math.min(1.2, this.resteVol())
      normale(borne(c.x + v.x * tt, -DEMI, DEMI), borne(c.z + v.z * tt, -DEMI, DEMI), n, 0.8)
      t2.copy(Z).applyQuaternion(q); t3.set(v.x, 0, v.z)
      if (t3.length() < 2) t3.copy(t2).setY(0)
      const elan = w.y * Math.min(0.35, this.resteVol() * 0.15); t2.set(Math.sin(elan), 0, Math.cos(elan)).applyQuaternion(q) // une vrille lancée finit dans son sens, sans revenir en arrière
      if (t3.dot(t2) < 0) t3.negate()
      t3.addScaledVector(n, -t3.dot(n)).normalize()
      base(t3.clone(), n, q1); q1.multiply(incl.setFromAxisAngle(Z, -e.dir * 0.62 * Math.min(1, h / 1.6))) // redressée près du sol
      q1.premultiply(t.copy(q).invert())
      if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w)
      const angle = 2 * Math.acos(Math.min(1, q1.w)), sin = Math.sqrt(1 - q1.w * q1.w) || 1
      if (angle < 2.1 && sin > 1e-4) { const g = Math.min((this.rythme || 4.7) * 0.92, angle * 5.2) / sin; t3.set(q1.x * g, q1.y * g, q1.z * g); w.lerp(t3, 1 - Math.exp(-9 * dt)) }
      else { const l = w.length(); if (l > 1.5) w.multiplyScalar(1 + (Math.max(l, (this.rythme || 4.7) * 0.92) / l - 1) * (1 - Math.exp(-6 * dt))) } // figure lancée : elle va au bout de son tour
    }
    this.tours.x += w.x * dt; this.tours.y += w.y * dt; this.tours.z += w.z * dt
    const a = w.length() * dt
    if (a > 1e-6) q.multiply(q1.setFromAxisAngle(t3.copy(w).normalize(), a)).normalize()
    this.toucher()
  }
  toucher() {
    const { c, v } = this
    if (!this.furie && this.accrocher()) return // un rail ne sauve pas une Furie
    normale(c.x, c.z, n, 0.55)
    if ((c.y - hauteur(c.x, c.z)) * n.y <= GARDE && v.dot(n) < 0) this.atterrir() // v.n > 0 : on quitte une lèvre, on ne se pose pas
  }

  // Secondes avant de retoucher le sol, à peu près.
  resteVol() { return (this.v.y + Math.sqrt(Math.max(0, this.v.y ** 2 + 2 * GRAVITE * Math.max(0, this.c.y - hauteur(this.c.x, this.c.z))))) / GRAVITE }

  // Les mêmes secondes, mais en suivant toute la trajectoire : au-dessus d'une falaise, le sol est bien plus loin qu'il n'y paraît.
  tempsDeVol() {
    for (let s = 0.05; s < 9; s += 0.05) if (this.c.y + this.v.y * s - GRAVITE * s * s / 2 - GARDE <= hauteur(borne(this.c.x + this.v.x * s, -DEMI, DEMI), borne(this.c.z + this.v.z * s, -DEMI, DEMI))) return s
    return 9
  }

  // La Furie est tirée au hasard, jamais deux fois la même de suite. Elle dure toujours autant et ne change rien au saut :
  // toucher le sol avant la fin, c'est la chute et zéro point.
  lancerFurie() {
    let n = 1 + Math.floor(Math.random() * (this.nFurie ? FURIES.length - 1 : FURIES.length)); if (this.nFurie && n >= this.nFurie) n++
    this.nFurie = n; this.furie = { n, nom: FURIES[n - 1][0], t: 0, q: this.q.clone() }
    this.mana = 0; this.pose = 0; this.signaler('furie', { nom: this.furie.nom })
  }
  jouerFurie(dt) {
    const f = this.furie, v = this.v; f.t = Math.min(1, f.t + dt / DUREE_FURIE)
    t3.set(v.x, 0, v.z); if (t3.lengthSq() < 4) t3.copy(Z).applyQuaternion(f.q).setY(0) // la moto se remet peu à peu droite, dans le sens du saut
    this.q.slerpQuaternions(f.q, base(t3.normalize().clone(), Y, q1), Math.min(1, f.t * 1.5)); this.w.set(0, 0, 0); this.enSelleDans = 0
    if (f.t >= 1) { this.furie = null; this.furieFaite = f.nom }
    this.toucher()
  }

  atterrir() {
    const { c, v, q } = this
    c.y = hauteur(c.x, c.z) + GARDE / n.y
    const impact = -v.dot(n), haut = t2.copy(Y).applyQuaternion(q).dot(n)
    const f = this.avant.copy(Z).applyQuaternion(q); f.addScaledVector(n, -f.dot(n)).normalize()
    t3.copy(v).addScaledVector(n, -v.dot(n))
    const vit = t3.length(), axe = vit > 1 ? t3.dot(f) / vit : 1
    const droite = t1.copy(Y).applyQuaternion(q).y > 0.75 && impact < 13 // moto droite, à petite vitesse contre une pente raide : ça passe
    const rate = (haut < 0.57 && !droite) || (this.tAir > 0.3 && vit > 7 && Math.abs(axe) < 0.55) || this.furie || (this.enSelleDans > 0 && this.tAir > 0.4) || impact > 46 || (n.y < 0.5 && impact > 13)
    if (rate) return this.tomber()
    v.addScaledVector(n, impact)
    if (impact > 3) this.signaler('pose', { impact })
    if (axe < -0.5 && vit > 3) this.retour = Math.PI
    this.compter(haut > 0.965 && Math.abs(axe) > 0.95)
    this.mode = 'roule'; this.pose = 0
  }

  // Ce que contient le saut en cours : noms des figures, points, et combien elles comptent dans le combo.
  bilan() {
    const tr = this.tours, noms = [], genres = [], fois = (nb, nom) => (nb === 1 ? nom : nb === 2 ? `Double ${nom}` : nb === 3 ? `Triple ${nom}` : `${nom} ×${nb}`)
    const complet = (a) => Math.floor((Math.abs(a) + 1.3) / TAU), demi = Math.floor((Math.abs(tr.y) + 0.8) / Math.PI)
    let pts = 0, nb = 0
    const ajouter = (genre, nom, p, n = 1) => { genres.push(genre); noms.push(nom); pts += p; nb += n }
    const saltos = complet(tr.x), tonneaux = complet(tr.z), sens = tr.x < 0 ? 'Backflip' : 'Frontflip'
    if (this.furieFaite) ajouter('Furie', this.furieFaite, PTS_FURIE)
    if (saltos) ajouter(sens, fois(saltos, sens), (tr.x < 0 ? 500 : 600) * saltos * (1 + 0.25 * (saltos - 1)), saltos)
    if (demi) ajouter('Vrille', `Vrille ${demi * 180}`, 210 * demi * (1 + 0.1 * (demi - 1)), Math.max(1, demi >> 1))
    if (tonneaux) ajouter('Tonneau', fois(tonneaux, 'Tonneau'), 550 * tonneaux * (1 + 0.25 * (tonneaux - 1)), tonneaux)
    for (let i = 1; i < 7; i++) if (this.tPose[i] > 0.25) ajouter(POSES[i][0], POSES[i][0], POSES[i][1] * this.tPose[i])
    if (this.tGrind > 0.2) ajouter('Grind', 'Grind', 260 * this.tGrind)
    // Refaire tout de suite la même chose ne fait pas grandir l'enchaînement.
    const total = this.chaine && genres.length && genres.every((g) => this.vues.includes(g)) ? Math.max(this.chaine, nb) : this.chaine + nb
    return { noms, genres, pts, nb, total }
  }

  // Les points d'un saut, tombés seulement si la réception est bonne.
  compter(propre) {
    const { noms, genres, total, ...b } = this.bilan(), figures = noms.length; let { pts } = b
    if (this.tAir > 1.2) { pts += 110 * (this.tAir - 0.8); if (!figures) noms.push('Grand saut') }
    const dist = Math.hypot(this.c.x - this.depart.x, this.c.z - this.depart.z)
    if (dist > 60) { noms.push(`${Math.round(dist)} m`); pts += dist * 4 }
    this.tGrind = 0
    if (pts < 60) return
    const bonus = [], fr = (x) => String(x).replace('.', ',')
    if (figures) {
      const cle = genres.join()
      this.chaine = total; this.tChaine = TENIR; this.vues = genres
      const m = multiplier(total); if (m > 1) { pts *= m; bonus.push(`combo ${total} figures ×${fr(m)}`) }
      if (this.tMele > 0.3) { pts *= 1.25; bonus.push('en même temps ×1,25') }
      if (cle === this.derniere) { pts *= 0.6; bonus.push('déjà vu ×0,6') }
      this.derniere = cle
      if (this.zone && this.zone !== this.zoneVol) { pts *= 1.5; bonus.push(this.zoneVol === 'parc' ? 'montagne → parc ×1,5' : 'parc → montagne ×1,5') }
      this.zone = this.zoneVol
      if (propre) { pts *= 1.15; bonus.push('réception parfaite') }
      if (this.double) { pts *= 2; this.double = false; bonus.push('objet ×2') }
    }
    pts = Math.round(pts / 10) * 10
    this.score += pts
    if (figures && !this.furieFaite) this.remplir(pts / PLEIN)
    this.signaler('figure', { pts, noms, bonus, furie: !!this.furieFaite })
  }

  remplir(q) { const avant = this.mana; this.mana = Math.min(1, avant + q); if (avant < 1 && this.mana >= 1) this.signaler('pleine') }

  // ---- rails
  accrocher() {
    if (this.pasDeRail > 0 || this.v.y > 2.5) return false
    for (const r of RAILS) {
      const [ax, ay, az] = r.a, dx = r.b[0] - ax, dy = r.b[1] - ay, dz = r.b[2] - az, L = Math.hypot(dx, dy, dz)
      const s = ((this.c.x - ax) * dx + (this.c.z - az) * dz) / (dx * dx + dz * dz)
      if (s < 0 || s > 1) continue
      const ecart = Math.hypot(this.c.x - ax - dx * s, this.c.z - az - dz * s), dessus = this.c.y - GARDE - (ay + dy * s)
      if (ecart > (r.gros ? 1.6 : 1.1) || dessus > 0.25 || dessus < -0.7) continue
      t3.set(dx, dy, dz).divideScalar(L)
      const vit = this.v.dot(t3)
      if (Math.abs(vit) < 4 || t2.copy(Y).applyQuaternion(this.q).y < 0.5) continue
      this.rail = { a: new THREE.Vector3(ax, ay, az), d: t3.clone().multiplyScalar(Math.sign(vit)), s: vit > 0 ? s * L : (1 - s) * L, L, vit: Math.max(8, Math.abs(vit)) }
      if (vit < 0) this.rail.a.set(...r.b)
      this.mode = 'grind'; this.pose = 0; this.signaler('grind')
      return true
    }
    return false
  }
  glisser(dt, e) {
    const r = this.rail
    this.tGrind += dt; r.s += r.vit * dt
    r.vit += ((e.gaz ? 17 : 11) - r.vit) * dt * 0.4
    this.c.lerp(t3.copy(r.a).addScaledVector(r.d, r.s).setY(r.a.y + r.d.y * r.s + GARDE), 1 - Math.exp(-25 * dt))
    this.v.copy(r.d).multiplyScalar(r.vit)
    t2.copy(Z).applyQuaternion(this.q)
    q1.copy(base(t3.copy(r.d).multiplyScalar(t2.dot(r.d) < 0 ? -1 : 1).clone(), Y, q1))
    this.q.slerp(q1, 1 - Math.exp(-12 * dt)); this.w.set(0, 0, 0)
    if (e.saut) this.charge = Math.min(1, this.charge + dt / 0.5)
    const saute = !e.saut && this.charge > 0
    if (saute || r.s >= r.L) {
      this.v.y += saute ? 3.5 + 3.5 * this.charge : 1.5
      this.charge = 0; this.rail = null; this.pasDeRail = 0.5
      const tg = this.tGrind, tr = this.tours; this.decoller(); this.tGrind = tg; this.tours = tr
    }
  }

  // ---- décor et rivaux
  heurter(dt, rivaux) {
    const { c, v } = this
    const o = obstacleProche(c.x, c.y - GARDE, c.z, 0.45)
    if (o) {
      t3.set(c.x - o.x, 0, c.z - o.z).normalize()
      const vn = v.dot(t3)
      if (vn < -10) return this.tomber()
      const d = o.rayon + 0.45 - Math.hypot(c.x - o.x, c.z - o.z)
      c.addScaledVector(t3, d); if (vn < 0) v.addScaledVector(t3, -vn * 1.3)
    }
    if (this.mode !== 'grind' && this.barrer(dt)) return
    if (this.immunite > 0) return
    for (const r of rivaux) {
      if (!r.surMoto || r.immunise) continue
      t3.copy(c).sub(r.c)
      const d = t3.length()
      if (d > 1.35 || d < 1e-3) continue
      t3.divideScalar(d)
      const moi = -v.dot(t3), lui = r.v.dot(t3), choc = moi + lui
      c.addScaledVector(t3, (1.35 - d) * 0.5)
      if (choc <= 0) continue
      v.addScaledVector(t3, choc * 0.7); this.signaler('choc', { choc })
      // Le plus lent des deux prend le choc.
      if (choc > 11 && lui > moi) return this.tomber(r.id)
      this.stabilite -= Math.min(0.3, choc * 0.02)
      if (this.stabilite <= 0) return this.tomber(r.id)
    }
  }

  // Les rails sont solides : on grinde dessus en sautant, on ne passe pas au travers.
  barrer(dt) {
    const { c, v } = this
    for (const r of RAILS) {
      const dx = r.b[0] - r.a[0], dz = r.b[2] - r.a[2], L = Math.hypot(dx, dz), nx = dz / L, nz = -dx / L, px = c.x - r.a[0], pz = c.z - r.a[2], s = (px * dx + pz * dz) / (L * L); if (s < -0.01 || s > 1.01) continue
      const d = px * nx + pz * nz, vn = v.x * nx + v.z * nz, avant = d - vn * dt, marge = r.gros ? 0.75 : 0.42; if (Math.abs(d) > marge && d * avant > 0) continue
      const dessus = r.a[1] + (r.b[1] - r.a[1]) * s, bas = c.y - GARDE; if (bas > dessus - 0.2 || c.y + 0.75 < dessus - (r.gros ? 0.84 : 0.1)) continue
      const cote = Math.sign(avant) || 1, choc = -vn * cote; c.x += nx * (cote * marge - d); c.z += nz * (cote * marge - d); if (choc <= 0) continue
      if (choc > 15) { v.x += nx * cote * choc * 1.2; v.z += nz * cote * choc * 1.2; this.tomber(); return true }
      v.x += nx * cote * choc * 1.2; v.z += nz * cote * choc * 1.2; if (choc > 3) this.signaler('choc', { choc })
    }
    return false
  }

  // ---- à terre, puis à pied jusqu'à la moto
  motoSeule(dt) {
    const { c, v, q, w } = this
    v.y -= GRAVITE * dt; c.addScaledVector(v, dt)
    normale(c.x, c.z, n, 0.55)
    const bas = 0.34, d = (c.y - hauteur(c.x, c.z)) * n.y - bas
    if (d < 0) {
      c.addScaledVector(n, -d)
      const vn = v.dot(n)
      if (vn < 0) { v.addScaledVector(n, -vn * (vn < -3 ? 1.35 : 1)); w.multiplyScalar(0.8) }
      const l = v.length(); if (l > 0) v.multiplyScalar(Math.max(0, l - 13 * dt) / l)
      if (l < 6) { // couchée sur le flanc
        w.multiplyScalar(Math.exp(-6 * dt))
        t2.copy(Z).applyQuaternion(q); t2.addScaledVector(n, -t2.dot(n)).normalize()
        base(t2.clone(), n, q1); q1.multiply(t.setFromAxisAngle(Z, 1.35)); q.slerp(q1, 1 - Math.exp(-6 * dt))
      }
    }
    const a = w.length() * dt
    if (a > 1e-5) q.multiply(q1.setFromAxisAngle(t3.copy(w).normalize(), a)).normalize()
  }
  aTerre(dt, e) {
    this.motoSeule(dt); this.regime *= Math.exp(-3 * dt)
    if (this.mode === 'chute') {
      const bouge = this.pantin.pas(dt)
      this.calme = bouge < 1.6 ? this.calme + dt : 0
      this.pied.copy(this.pantin.p[0])
      if ((this.calme > 0.35 && this.t > 1.3) || this.t > 5) {
        this.mode = 'debout'; this.t = 0; this.pied.y = hauteur(this.pied.x, this.pied.z)
        this.capPied = Math.atan2(this.c.x - this.pied.x, this.c.z - this.pied.z); this.v.multiplyScalar(0.2); this.signaler('leve')
      }
      return
    }
    // debout : on court vers la moto
    let vx = 0, vz = 0
    if (this.t > 0.7) {
      const av = e.gaz - e.frein, l = Math.hypot(av, e.dir)
      if (l > 0.2) { const a = e.camera + Math.atan2(e.dir, av); vx = Math.sin(a) * 7; vz = Math.cos(a) * 7; this.capPied = a }
    }
    this.course += ((vx || vz ? 1 : 0) - this.course) * (1 - Math.exp(-10 * dt))
    this.pied.x = borne(this.pied.x + vx * dt, 8 - DEMI, DEMI - 8); this.pied.z = borne(this.pied.z + vz * dt, 8 - DEMI, DEMI - 8)
    this.pied.y = hauteur(this.pied.x, this.pied.z)
    if (this.t > 0.7 && Math.hypot(this.pied.x - this.c.x, this.pied.z - this.c.z) < 1.5 && Math.abs(this.pied.y - this.c.y) < 3) this.releverMoto()
  }
  releverMoto() { this.mode = 'monte'; this.t = 0; this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.signaler('monte') }
  remonter(dt) {
    normale(this.c.x, this.c.z, n, 0.55)
    t2.copy(Z).applyQuaternion(this.q); t2.addScaledVector(n, -t2.dot(n)).normalize()
    const k = 1 - Math.exp(-7 * dt)
    this.q.slerp(base(t2.clone(), n, q1), k)
    this.c.y += (hauteur(this.c.x, this.c.z) + GARDE / n.y - this.c.y) * k
    if (this.t > 0.75 && !this.demarre) { this.demarre = true; this.signaler('demarre') }
    this.regime = this.demarre ? 0.5 : 0
    if (this.t > 1.2) { this.demarre = false; this.mode = 'roule'; this.immunite = 2; this.stabilite = 1; this.retour = 0 }
  }
  // Touche « moto à moi » : coincé, ou moto trop loin.
  recuperer() {
    if (this.mode === 'chute' || this.mode === 'monte') return
    const p = this.mode === 'debout' ? this.pied : this.c
    this.c.set(p.x, hauteur(p.x, p.z) + 0.4, p.z); this.rail = null; this.tGrind = 0; this.pose = 0; this.releverMoto()
  }
}
const t = Q(), incl = Q(), auto = {}
