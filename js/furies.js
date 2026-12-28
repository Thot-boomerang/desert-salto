// Les Furies : la moto et le pilote se séparent et tournent chacun de leur côté, puis se retrouvent.
// Idées prises aux « Uber tricks » de SSX Tricky et au freestyle motocross (bike flip, volt, tsunami).
import * as THREE from '../vendor/three.module.js'
import { lisse } from './monde.js'

export const DUREE_FURIE = 2.8 // secondes : seuls les très gros sauts sont assez longs
const TAU = Math.PI * 2, e = new THREE.Euler(0, 0, 0, 'YXZ')
const tours = (nb, a, b, t) => nb * TAU * lisse(a, b, t) // toujours un nombre entier de tours : on finit droit
const part = (t, a = 0.06, b = 0.24, c = 0.76, d = 0.94) => lisse(a, b, t) * (1 - lisse(c, d, t)) // 0 en selle, 1 séparés, 0 en selle

// Chaque Furie remplit : tout (la rotation des deux), moto et pilote (position en mètres et rotation), pose du pilote.
// Repère : +Z devant, +Y en haut, +X à gauche. Rotation X positive : vers l'avant.
export const FURIES = [
  ['Moto folle', (t, o) => { // le bike flip : il lâche tout, elle fait trois saltos dessous, il la rattrape
    const k = part(t); o.pilote.p.set(0, 1.5 * k, 0); o.moto.p.set(0, -0.7 * k, 0); o.moto.r(tours(-3, 0.1, 0.9, t), 0, 0); o.pose = 8
  }],
  ['L’orbite', (t, o) => { // elle fait deux fois le tour du pilote : devant, au-dessus, derrière, dessous
    const k = part(t, 0.05, 0.2, 0.8, 0.95), a = tours(2, 0.08, 0.92, t), R = 2.4 * k
    o.moto.p.set(0, 0.5 * k - Math.cos(a) * R, Math.sin(a) * R); o.moto.r(-a, 0, 0); o.pilote.p.set(0, 0.2 * k, 0); o.pilote.r(0, tours(1, 0.2, 0.8, t), 0); o.pose = 8
  }],
  ['Super volt', (t, o) => { // il tournoie à plat au-dessus de la selle pendant qu'elle part en vrille dans l'autre sens
    const k = part(t); o.pilote.p.set(0, 1.1 * k, 0); o.pilote.r(1.45 * k, tours(4, 0.08, 0.92, t), 0); o.moto.p.set(0, -0.5 * k, 0); o.moto.r(0, tours(-2, 0.1, 0.9, t), tours(1, 0.25, 0.75, t)); o.pose = 8
  }],
  ['L’hélicoptère', (t, o) => { // la moto à bout de bras au-dessus de la tête, elle tourne comme un rotor
    const k = part(t, 0.04, 0.22, 0.8, 0.96); o.moto.p.set(0, 2.55 * k, 0); o.moto.r(0, tours(6, 0.08, 0.92, t), 0); o.pilote.p.set(0, -0.35 * k, 0.2 * k); o.pose = 9
  }],
  ['Tsunami', (t, o) => { // en poirier sur le guidon, triple salto arrière et une vrille
    o.tout.r(tours(-3, 0.05, 0.93, t), tours(1, 0.2, 0.8, t), 0); o.pose = 4
  }],
  ['Kickflip géant', (t, o) => { // comme en skate : elle tourne quatre fois sous ses pieds, il retombe debout dessus
    const k = part(t, 0.12, 0.28, 0.66, 0.82); o.tout.r(0, tours(1, 0.05, 0.95, t), 0); o.pilote.p.set(0, 1.3 * k, 0); o.moto.p.set(0, -0.5 * k, 0); o.moto.r(0, 0, tours(4, 0.12, 0.8, t)); o.pose = 5
  }],
  ['Lancer de marteau', (t, o) => { // il l'attrape par l'arrière et la fait tournoyer autour de lui
    const k = part(t); o.tout.r(0, tours(4, 0.1, 0.9, t), 0); o.pilote.p.set(0, 0.1 * k, -0.9 * k); o.moto.p.set(0, 0.35 * k, 1.35 * k); o.moto.r(tours(-1, 0.3, 0.7, t), 0, 0); o.pose = 10
  }],
  ['Big bang', (t, o) => { // tout explose : chacun part de son côté en tournant dans tous les sens
    const k = part(t, 0.05, 0.4, 0.55, 0.94); o.moto.p.set(1.9 * k, 1.6 * k, 0); o.moto.r(tours(-3, 0.06, 0.92, t), tours(2, 0.06, 0.92, t), tours(1, 0.06, 0.92, t)); o.pilote.p.set(-1.5 * k, 0.8 * k, 0); o.pilote.r(tours(2, 0.08, 0.9, t), tours(-2, 0.08, 0.9, t), 0); o.pose = 8
  }]
]
const morceau = () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), r(x, y, z) { this.q.setFromEuler(e.set(x, y, z)) } })
const sortie = { tout: morceau(), moto: morceau(), pilote: morceau(), pose: 0 }
// Où en sont la moto et le pilote, à l'instant t (0 à 1) de la Furie n (1 pour la première).
export function scene(n, t) {
  for (const m of [sortie.tout, sortie.moto, sortie.pilote]) { m.p.set(0, 0, 0); m.q.identity() }
  FURIES[n - 1][1](t, sortie); if (t < 0.03 || t > 0.86) sortie.pose = 0
  return sortie
}
