// La moto et son pilote : modèles, posture, animations.
import * as THREE from '../vendor/three.module.js'
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js'
import { toile } from './rendu.js'
import { poilu, faireVisage, coussinets, COUCHES } from './peluche.js'
import { scene as sceneFurie } from './furies.js'
import { GARDE, Pantin, base } from './physique.js'
import { borne, lisse, melange, hauteur, normale } from './monde.js'

export const MOTOS = [
  ['Orange', '#f2560d'], ['Rouge', '#d0121b'], ['Bleu', '#1450d2'], ['Jaune', '#f5c400'], ['Vert', '#27a327'],
  ['Violet', '#7a28c8'], ['Rose', '#f2489a'], ['Turquoise', '#0fb5ad'], ['Blanc', '#eceae4'], ['Noir', '#22242a']
]
export const TETES = ['Renard casqué', 'Chien cow-boy', 'Chat à casquette', 'Lapin punk', 'Panda sombrero', 'Ours de chantier', 'Roi lion', 'Loup viking', 'Chat citrouille', 'Chat astronaute']

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), Y = V(0, 1, 0)
export const std = (color, roughness = 0.6, metalness = 0, plus = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...plus })
export const MAT = {
  noir: std(0x17181b, 0.55, 0.1), pneu: std(0x141414, 0.95), acier: std(0xb4b8bd, 0.3, 0.95), moteur: std(0x6d7075, 0.42, 0.85), selle: std(0x1b1b1e, 0.85),
  blanc: std(0xf0ede6, 0.45), or: std(0xe0a324, 0.28, 0.9), peau: std(0xc98a62, 0.6), verre: std(0x20140c, 0.08, 0.6), tissu: std(0x25272d, 0.9), rouge: std(0xc21818, 0.5), ressort: std(0xe8c020, 0.4, 0.3)
}
export const fus = (liste) => mergeGeometries(liste.map((g) => { const n = g.index ? g.toNonIndexed() : g.clone(); for (const a of Object.keys(n.attributes)) if (a !== 'position' && a !== 'normal') n.deleteAttribute(a); return n }))
const tube = (pts, r, seg = 24, rad = 12) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), seg, r, rad)
export const barre = (a, b, r, r2 = r, seg = 16) => { const A = V(...a), d = V(...b).sub(A); return new THREE.CylinderGeometry(r2, r, d.length(), seg).applyQuaternion(Q().setFromUnitVectors(Y, d.clone().normalize())).translate(A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2) }
export const boule = (x, y, z, r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 28, 20).scale(sx, sy, sz).translate(x, y, z)
export const boite = (x, y, z, l, h, p) => new THREE.BoxGeometry(l, h, p).translate(x, y, z)
// Pièce découpée de profil : points [z, y], épaisseur sur X, bords arrondis.
export const profil = (pts, ep, arrondi = 0.02, x = 0, courbe = true) => {
  const s = new THREE.Shape()
  if (courbe) { const c = new THREE.SplineCurve([...pts, pts[0]].map((p) => new THREE.Vector2(...p))); s.setFromPoints(c.getPoints(pts.length * 5)) } else s.setFromPoints(pts.map((p) => new THREE.Vector2(...p)))
  const e = Math.max(0.002, ep - arrondi * 2)
  const g = new THREE.ExtrudeGeometry(s, { depth: e, bevelSize: arrondi, bevelThickness: arrondi, bevelSegments: 4, curveSegments: 8 }).translate(0, 0, -e / 2).rotateY(-Math.PI / 2).translate(x, 0, 0)
  return g
}
// Lame bombée (garde-boue) le long d'une courbe [z, y].
const lame = (pts, largeur, bombe = 0.03) => {
  const c = new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p))), nl = 24, nw = 10, g = new THREE.PlaneGeometry(1, 1, nw, nl), p = g.attributes.position
  for (let j = 0; j <= nl; j++) { const u = j / nl, q = c.getPoint(u), l = largeur * (0.62 + 0.38 * Math.sin(Math.PI * Math.min(1, u * 0.75 + 0.2))); for (let i = 0; i <= nw; i++) { const w = i / nw * 2 - 1; p.setXYZ(j * (nw + 1) + i, w * l / 2, q.y - w * w * bombe, q.x) } }
  g.computeVertexNormals(); return g
}

let texTache
const RAV = 0.35, AV = [0, 0.35, 0.74], AR = [0, 0.35, -0.72]
let pieces
function fabriquer() {
  if (pieces) return pieces
  const roue = (large) => {
    const pneu = [new THREE.TorusGeometry(RAV - large, large, 18, 56).rotateY(Math.PI / 2)]
    for (let i = 0; i < 40; i++) for (const c of i % 2 ? [-0.55, 0.55] : [0]) pneu.push(boite(c * large, RAV - 0.008, 0, large * 0.62, 0.034, 0.03).rotateX(i / 40 * Math.PI * 2))
    const acier = [new THREE.TorusGeometry(RAV - large * 2 + 0.01, 0.016, 10, 48).rotateY(Math.PI / 2), new THREE.CylinderGeometry(0.045, 0.045, 0.13, 20).rotateZ(Math.PI / 2)]
    for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283, b = a + (i % 2 ? 0.35 : -0.35), r = RAV - large * 2 + 0.012; acier.push(barre([(i % 4 < 2 ? 1 : -1) * 0.05, Math.cos(a) * 0.045, Math.sin(a) * 0.045], [0, Math.cos(b) * r, Math.sin(b) * r], 0.0028, 0.0028, 5)) }
    acier.push(new THREE.RingGeometry(0.075, 0.125, 32).rotateY(Math.PI / 2).translate(0.075, 0, 0), new THREE.RingGeometry(0.075, 0.125, 32).rotateY(-Math.PI / 2).translate(0.07, 0, 0))
    return { pneu: fus(pneu), acier: fus(acier) }
  }
  const cotes = (f) => [f(1), f(-1)].flat()
  pieces = {
    roueAv: roue(0.048), roueAr: roue(0.062),
    corps: {
      plastique: fus([
        ...cotes((s) => [profil([[0.40, 1.02], [0.53, 0.88], [0.47, 0.74], [0.36, 0.72], [0.16, 0.86], [-0.02, 0.97], [0.12, 1.03]], 0.05, 0.018, s * 0.15).rotateY(s * 0.1),
          profil([[-0.12, 0.93], [-0.16, 0.82], [-0.36, 0.77], [-0.64, 0.86], [-0.60, 0.93]], 0.03, 0.012, s * 0.115)]),
        profil([[0.28, 1.06], [0.34, 0.92], [0.2, 0.8], [-0.02, 0.86], [-0.04, 0.99], [0.1, 1.08]], 0.24, 0.05),
        lame([[-0.45, 0.93], [-0.7, 0.96], [-0.92, 1.03], [-1.08, 1.1]], 0.21)
      ]),
      noir: fus([
        ...cotes((s) => [barre([s * 0.09, 0.44, 0.1], [s * 0.05, 0.98, 0.34], 0.022), barre([s * 0.1, 0.42, -0.2], [s * 0.1, 0.42, 0.12], 0.024), barre([s * 0.1, 0.42, -0.2], [s * 0.07, 0.88, -0.12], 0.026), barre([s * 0.07, 0.86, -0.12], [s * 0.06, 0.9, -0.62], 0.016), barre([s * 0.09, 0.6, -0.18], [s * 0.06, 0.88, -0.55], 0.014)]),
        tube([[0, 0.98, 0.34], [0, 0.78, 0.36], [0, 0.52, 0.32], [0, 0.4, 0.2]], 0.026), profil([[0.22, 0.4], [0.3, 0.52], [0.26, 0.36], [-0.12, 0.33], [-0.14, 0.38]], 0.2, 0.01), profil([[0.3, 0.88], [0.44, 0.84], [0.42, 0.62], [0.32, 0.62]], 0.2, 0.012)
      ]),
      blanc: fus(cotes((s) => [profil([[0.44, 0.93], [0.47, 0.87], [0.36, 0.78], [0.33, 0.8], [0.4, 0.88]], 0.056, 0.01, s * 0.152).rotateY(s * 0.1), profil([[-0.26, 0.89], [-0.28, 0.83], [-0.52, 0.86], [-0.54, 0.9]], 0.036, 0.008, s * 0.117)])),
      selle: profil([[0.14, 1.07], [0.1, 1.0], [-0.3, 0.92], [-0.66, 0.93], [-0.68, 0.98], [-0.35, 1.0], [-0.1, 1.02]], 0.15, 0.04),
      moteur: fus([
        profil([[0.18, 0.62], [0.22, 0.46], [0.1, 0.38], [-0.14, 0.39], [-0.2, 0.5], [-0.12, 0.62]], 0.22, 0.035),
        ...[0, 1, 2, 3, 4, 5].map((i) => boite(0, 0.63 + i * 0.03, 0.08 + i * 0.006, 0.17, 0.012, 0.19)), boite(0, 0.72, 0.09, 0.12, 0.2, 0.13), boite(0, 0.83, 0.11, 0.15, 0.06, 0.17),
        new THREE.CylinderGeometry(0.085, 0.085, 0.26, 28).rotateZ(Math.PI / 2).translate(0, 0.5, -0.02), new THREE.CylinderGeometry(0.06, 0.07, 0.28, 28).rotateZ(Math.PI / 2).translate(0, 0.49, 0.14)
      ]),
      acier: fus([
        tube([[0, 0.8, 0.2], [-0.05, 0.72, 0.34], [-0.11, 0.55, 0.28], [-0.14, 0.52, 0.02], [-0.14, 0.66, -0.2], [-0.14, 0.76, -0.36]], 0.024, 40),
        barre([-0.14, 0.76, -0.34], [-0.13, 0.9, -0.82], 0.05, 0.055, 22), barre([-0.13, 0.9, -0.82], [-0.13, 0.91, -0.86], 0.055, 0.03, 22),
        ...cotes((s) => [barre([s * 0.095, 0.42, -0.16], [s * 0.085, 0.35, -0.72], 0.028, 0.02), barre([s * 0.1, 0.4, -0.05], [s * 0.27, 0.4, -0.05], 0.014), boite(s * 0.22, 0.405, -0.05, 0.1, 0.018, 0.05)]),
        barre([-0.11, 0.35, -0.72], [0.11, 0.35, -0.72], 0.016), tube([[0.075, 0.42, -0.72], [0.09, 0.5, -0.4], [0.1, 0.52, -0.06]], 0.007, 12, 6), tube([[0.075, 0.28, -0.72], [0.09, 0.38, -0.4], [0.1, 0.44, -0.06]], 0.007, 12, 6),
        barre([0.075, 0.35, -0.72], [0.085, 0.35, -0.72], 0.1, 0.1, 32)
      ]),
      ressort: tube(Array.from({ length: 50 }, (_, i) => [Math.cos(i * 0.8) * 0.035, 0.52 + i * 0.006, -0.2 + i * 0.001 + Math.sin(i * 0.8) * 0.035]), 0.008, 160, 6)
    },
    // Train avant : ce groupe tourne autour de la colonne de direction.
    avant: {
      plastique: fus([lame([[0.36, 0.76], [0.55, 0.82], [0.78, 0.80], [1.0, 0.70], [1.1, 0.62]], 0.2), profil([[0.5, 1.18], [0.56, 1.0], [0.52, 0.98], [0.45, 1.17]], 0.2, 0.012), ...cotes((s) => [profil([[0.5, 1.2], [0.56, 1.14], [0.5, 1.07], [0.44, 1.13]], 0.15, 0.02, s * 0.36)])]),
      blanc: profil([[0.545, 1.15], [0.6, 0.99], [0.59, 0.985], [0.53, 1.15]], 0.17, 0.008),
      or: fus(cotes((s) => [barre([s * 0.1, 0.72, 0.58], [s * 0.1, 1.12, 0.425], 0.031), boite(s * 0.1, 0.35, 0.74, 0.045, 0.09, 0.07)])),
      acier: fus(cotes((s) => [barre([s * 0.1, 0.35, 0.74], [s * 0.1, 0.75, 0.57], 0.022)]).concat([barre([-0.11, 0.35, 0.74], [0.11, 0.35, 0.74], 0.014)])),
      noir: fus([boite(0, 1.1, 0.43, 0.27, 0.035, 0.09), boite(0, 0.92, 0.5, 0.27, 0.035, 0.09),
        tube([[-0.42, 1.18, 0.33], [-0.25, 1.2, 0.37], [-0.12, 1.14, 0.42], [0.12, 1.14, 0.42], [0.25, 1.2, 0.37], [0.42, 1.18, 0.33]], 0.013, 40), barre([-0.2, 1.19, 0.38], [0.2, 1.19, 0.38], 0.03),
        ...cotes((s) => [barre([s * 0.3, 1.19, 0.355], [s * 0.42, 1.18, 0.33], 0.02), tube([[s * 0.3, 1.18, 0.38], [s * 0.36, 1.17, 0.42], [s * 0.43, 1.16, 0.4]], 0.006, 8, 6)]), tube([[0.1, 0.4, 0.72], [0.14, 0.7, 0.62], [0.12, 1.0, 0.5], [0.2, 1.17, 0.4]], 0.006, 20, 6)])
    }
  }
  const membre = (rayons) => new THREE.LatheGeometry(rayons.map(([y, r]) => new THREE.Vector2(r, y)), 22)
  Object.assign(pieces, {
    bras: membre([[-0.2, 0.001], [-0.15, 0.04], [0, 0.06], [0.5, 0.058], [1, 0.055], [1.12, 0.04], [1.18, 0.001]]),
    avantBras: membre([[-0.16, 0.001], [-0.1, 0.04], [0, 0.055], [0.5, 0.055], [1, 0.05], [1.05, 0.001]]),
    cuisse: membre([[-0.12, 0.001], [-0.08, 0.06], [0.05, 0.092], [0.4, 0.09], [0.9, 0.078], [1.08, 0.06], [1.15, 0.001]]),
    tibia: membre([[-0.14, 0.001], [-0.08, 0.055], [0.05, 0.077], [0.5, 0.074], [0.9, 0.07], [1.05, 0.05]]),
    torse: membre([[-0.24, 0.001], [-0.2, 0.09], [-0.05, 0.158], [0.15, 0.172], [0.45, 0.165], [0.75, 0.148], [0.95, 0.115], [1.08, 0.075], [1.2, 0.06]]).scale(1, 1, 0.82),
    // gilet ouvert devant, à la couleur de la moto
    gilet: new THREE.LatheGeometry([[0.186, -0.02], [0.196, 0.0], [0.2, 0.15], [0.193, 0.45], [0.18, 0.72], [0.158, 0.88], [0.118, 0.98], [0.108, 0.98]].map(([x, y]) => new THREE.Vector2(x, y)), 40, 0.42, Math.PI * 2 - 0.84).scale(1.06, 1, 0.92),
    manche: new THREE.TorusGeometry(0.07, 0.016, 12, 24),
    cou: membre([[-0.3, 0.001], [-0.2, 0.09], [0.3, 0.1], [0.9, 0.09]]),
    main: boule(0, 0, 0.012, 0.062, 1, 0.92, 1.12),
    botte: boule(0, -0.015, 0.045, 0.082, 1, 0.86, 1.45),
    queue: membre([[0, 0.02], [0.05, 0.035], [0.35, 0.045], [0.75, 0.05], [0.95, 0.034], [1, 0.001]]).scale(1, 0.42, 1),
    coussin: fus([boule(0, -0.052, 0.02, 0.026, 1.3, 0.5, 1), boule(0.03, -0.045, 0.062, 0.012, 1, 0.6, 1), boule(0, -0.045, 0.071, 0.012, 1, 0.6, 1), boule(-0.03, -0.045, 0.062, 0.012, 1, 0.6, 1)])
  })
  return pieces
}

// De loin, une moto est faite de quelques blocs déjà colorés : c'est le nombre de pièces à dessiner qui fait ramer, pas leur finesse.
const blocs = new Map(), matBloc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide })
function enBloc(groupe, cle, sauf) { // renvoie le bloc et les pièces qu'il remplace
  const pieces = [], I = new THREE.Matrix4(); groupe.updateMatrixWorld(true); I.copy(groupe.matrixWorld).invert()
  const voir = (o) => { if (o === sauf) return; if (o.isMesh && !o.fourrure && !o.material.transparent && !o.children.some((f) => f.fourrure)) pieces.push(o); o.children.forEach(voir) }; voir(groupe)
  if (!blocs.has(cle)) blocs.set(cle, mergeGeometries(pieces.map((m) => {
    const g = fus([m.geometry]).applyMatrix4(new THREE.Matrix4().multiplyMatrices(I, m.matrixWorld)), n = g.attributes.position.count, t = new Float32Array(n * 3), c = m.material.color
    for (let i = 0; i < n; i++) c.toArray(t, i * 3)
    return g.setAttribute('color', new THREE.BufferAttribute(t, 3))
  })))
  const bloc = new THREE.Mesh(blocs.get(cle), matBloc); bloc.castShadow = bloc.receiveShadow = true; bloc.layers.set(1); groupe.add(bloc); return { bloc, pieces }
}

// ---------------------------------------------------------------- les 10 têtes (origine : centre de la tête, visage vers +Z)
function faireTete(i, matMoto) {
  const tete = faireVisage(i), g = new THREE.Group(); tete.add(g); g.scale.setScalar({ 4: 1.3, 5: 1.15 }[i] ?? 1.8); g.position.y = { 4: 0.05, 5: 0.1 }[i] ?? 0.018
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m); return m }
  const visage = () => {}
  const laine = (c) => std(c, 0.9)
  const bord = (r, w, haut) => new THREE.LatheGeometry([[r * 0.9, 0], [r, -0.004], [melange(r, w, 0.5), -0.008], [w * 0.95, haut * 0.6], [w, haut], [w * 0.94, haut * 0.6 + 0.01], [r, 0.008]].map(([x, y]) => new THREE.Vector2(x, y)), 44)
  if (i === 0) { // casque ouvert, lunettes relevées sur le front
    add(fus([new THREE.SphereGeometry(0.135, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.47).scale(0.98, 1, 1.02).translate(0, 0.025, -0.012), new THREE.TorusGeometry(0.133, 0.008, 10, 48).rotateX(Math.PI / 2).scale(0.98, 1, 1.02).translate(0, 0.038, -0.012)]), matMoto)
    add(profil([[0.07, 0.115], [0.21, 0.11], [0.22, 0.102], [0.1, 0.08]], 0.17, 0.01), matMoto); add(boite(0, 0.162, -0.012, 0.04, 0.006, 0.14), MAT.blanc)
    add(new THREE.TorusGeometry(0.137, 0.011, 8, 40).rotateX(Math.PI / 2 - 0.12).scale(0.99, 1.3, 1.03).translate(0, 0.075, -0.012), MAT.noir)
  }
  if (i === 1) { visage(); const c = laine(0x7a4a22), b = add(bord(0.11, 0.24, 0.02), c); b.position.y = 0.075; const p = b.geometry.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) + p.getX(k) ** 2 * 1.5); b.geometry.computeVertexNormals(); add(new THREE.LatheGeometry([[0.108, 0.07], [0.106, 0.14], [0.092, 0.2], [0.06, 0.212], [0.001, 0.19]].map(([x, y]) => new THREE.Vector2(x, y)), 36).scale(0.94, 1, 1.12), c); add(new THREE.CylinderGeometry(0.109, 0.11, 0.022, 36).scale(0.94, 1, 1.12).translate(0, 0.092, 0), MAT.noir) }
  if (i === 2) { visage(); add(new THREE.SphereGeometry(0.117, 32, 16, 0, 6.3, 0, 1.6).scale(0.95, 1, 1.05).translate(0, 0.045, -0.005), matMoto); add(profil([[0.08, 0.062], [0.24, 0.05], [0.24, 0.043], [0.08, 0.05]], 0.17, 0.005), MAT.noir); add(boule(0, 0.163, 0, 0.011), MAT.noir) }
  if (i === 3) { visage(); const c = std(0x39e05a, 0.7, 0, { emissive: 0x0a4a14 }), pics = []; for (let k = 0; k < 9; k++) { const a = -0.75 + k * 0.32, l = 0.15 - Math.abs(k - 3.5) * 0.01; pics.push(new THREE.ConeGeometry(0.03, l, 12).scale(0.45, 1, 1.25).translate(0, 0.11 + l / 2, 0).rotateX(-a + 0.2)) } add(fus(pics), c); }
  if (i === 4) { visage(false); add(bord(0.11, 0.4, 0.09), laine(0xd9b25c)).position.y = 0.08; add(new THREE.LatheGeometry([[0.112, 0.075], [0.1, 0.17], [0.065, 0.26], [0.03, 0.285], [0.001, 0.29]].map(([x, y]) => new THREE.Vector2(x, y)), 36), laine(0xd9b25c)); add(fus([new THREE.TorusGeometry(0.385, 0.012, 8, 48).rotateX(Math.PI / 2).translate(0, 0.16, 0), new THREE.TorusGeometry(0.111, 0.011, 8, 36).rotateX(Math.PI / 2).translate(0, 0.095, 0)]), MAT.rouge); }
  if (i === 5) { visage(); add(fus([new THREE.CylinderGeometry(0.02, 0.13, 0.4, 32, 1, true).translate(0, 0.25, 0), new THREE.BoxGeometry(0.33, 0.025, 0.33).translate(0, 0.055, 0), new THREE.CylinderGeometry(0.001, 0.02, 0.012, 20).translate(0, 0.455, 0)]), std(0xff5a10, 0.55)); add(fus([new THREE.CylinderGeometry(0.075, 0.104, 0.09, 32, 1, true).translate(0, 0.21, 0), new THREE.CylinderGeometry(0.042, 0.06, 0.055, 32, 1, true).translate(0, 0.335, 0)]), MAT.blanc) }
  if (i === 6) { visage(); const p = [new THREE.CylinderGeometry(0.112, 0.108, 0.055, 36, 1, true).translate(0, 0.095, 0), new THREE.TorusGeometry(0.11, 0.01, 8, 36).rotateX(Math.PI / 2).translate(0, 0.07, 0)]; for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283; p.push(new THREE.ConeGeometry(0.036, 0.085, 4).scale(1, 1, 0.3).translate(0, 0.16, 0.112).rotateY(a), boule(0, 0.207, 0.112, 0.012).rotateY(a)) } const c = MAT.or.clone(); c.side = THREE.DoubleSide; add(fus(p), c); add(fus([0, 1, 2, 3, 4, 5, 6].map((k) => boule(0, 0.095, 0.112, 0.012).rotateY(k / 7 * 6.283 + 0.45))), MAT.rouge) }
  if (i === 7) { visage(false); add(new THREE.SphereGeometry(0.122, 32, 16, 0, 6.3, 0, 1.5).scale(0.95, 1.05, 1.05).translate(0, 0.045, 0), MAT.moteur); add(fus([new THREE.TorusGeometry(0.12, 0.013, 8, 36).rotateX(Math.PI / 2).scale(0.95, 1, 1.05).translate(0, 0.04, 0)]), MAT.or); for (const s of [1, -1]) for (let k = 0; k < 8; k++) { const f = (t) => [s * (0.1 + 0.11 * Math.sin(t * 1.5)), 0.08 + 0.17 * t * t, 0]; add(barre(f(k / 8), f((k + 1.1) / 8), 0.034 * (1 - k / 8.3), 0.034 * (1 - (k + 1) / 8.3)), MAT.blanc) } }
  if (i === 8) { // chapeau citrouille
    const c = []; for (let k = 0; k < 10; k++) c.push(new THREE.SphereGeometry(0.075, 24, 14, 0, 6.2832, 0, 1.75).scale(0.62, 1.05, 0.9).translate(0, 0.062, 0.068).rotateY(k / 10 * 6.283)); add(fus(c), std(0xe8690c, 0.4)); add(tube([[0, 0.12, 0], [0, 0.17, 0], [0.03, 0.2, 0.01]], 0.015, 12, 8), std(0x4a6a22, 0.9)) }
  if (i === 9) { // bulle de verre
    const b = add(new THREE.SphereGeometry(0.168, 44, 30), new THREE.MeshPhysicalMaterial({ color: 0xdfefff, transparent: true, opacity: 0.16, roughness: 0.02, metalness: 0.2, clearcoat: 1, depthWrite: false })); b.castShadow = false
    add(fus([new THREE.TorusGeometry(0.108, 0.02, 14, 40).rotateX(Math.PI / 2).translate(0, -0.125, 0), new THREE.CylinderGeometry(0.03, 0.03, 0.012, 20).rotateZ(Math.PI / 2).translate(0.166, 0, 0), new THREE.CylinderGeometry(0.03, 0.03, 0.012, 20).rotateZ(Math.PI / 2).translate(-0.166, 0, 0)]), MAT.blanc) }
  return tete
}

// ---------------------------------------------------------------- posture
const N = 15, ik = (a, b, l1, l2, pole, out) => { // coude / genou
  const d = V().copy(b).sub(a), L = Math.min(d.length(), (l1 + l2) * 0.999) || 1e-3; d.normalize()
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x))
  const p = V().copy(pole).addScaledVector(d, -pole.dot(d)).normalize()
  return out.copy(a).addScaledVector(d, x).addScaledVector(p, h)
}
const POSTURES = {
  assis: { b: [0, 1.1, -0.27], u: [0, 1.52, 0.02], t: [0, 1.76, 0.14] }, debout: { b: [0, 1.24, -0.34], u: [0, 1.58, 0.04], t: [0, 1.8, 0.18] },
  1: { b: [0, 1.5, -0.52], u: [0, 1.52, -0.02], t: [0, 1.66, 0.2], mg: [0.38, 1.2, 0.36], md: [-0.38, 1.2, 0.36], pg: [0.13, 1.6, -1.42], pd: [-0.13, 1.6, -1.42] },
  2: { b: [0, 1.12, -0.25], u: [0, 1.6, -0.16], t: [0, 1.86, -0.12], mg: [0.62, 1.98, -0.1], md: [-0.62, 1.98, -0.1] },
  4: { b: [0, 2.02, 0.22], u: [0, 1.6, 0.28], t: [0, 1.36, 0.42], mg: [0.38, 1.2, 0.36], md: [-0.38, 1.2, 0.36], pg: [0.16, 2.86, 0.05], pd: [-0.16, 2.86, 0.3] },
  5: { b: [0, 1.88, -0.3], u: [0, 2.36, -0.22], t: [0, 2.62, -0.18], mg: [0.74, 2.42, -0.1], md: [-0.74, 2.42, -0.3], pg: [0.1, 1.08, -0.08], pd: [-0.1, 1.08, -0.52] },
  6: { b: [0, 1.16, -0.08], u: [0, 1.24, -0.56], t: [0, 1.4, -0.78], mg: [0.3, 1.42, -0.86], md: [-0.3, 1.42, -0.86], pg: [0.2, 1.42, 0.72], pd: [-0.2, 1.42, 0.72] },
  // Poses des Furies : 8 en étoile, 9 bras levés, 10 bras tendus devant.
  8: { b: [0, 1.15, -0.2], u: [0, 1.65, -0.16], t: [0, 1.91, -0.1], mg: [0.7, 1.95, -0.1], md: [-0.7, 1.95, -0.1], pg: [0.52, 0.42, -0.2], pd: [-0.52, 0.42, -0.2] },
  9: { b: [0, 1.15, -0.2], u: [0, 1.65, -0.18], t: [0, 1.9, -0.12], mg: [0.24, 2.15, -0.1], md: [-0.24, 2.15, -0.1], pg: [0.22, 0.3, -0.1], pd: [-0.22, 0.3, -0.35] },
  10: { b: [0, 1.1, -0.3], u: [0, 1.55, -0.45], t: [0, 1.8, -0.42], mg: [0.18, 1.45, 0.08], md: [-0.18, 1.45, 0.08], pg: [0.25, 0.45, 0.2], pd: [-0.25, 0.45, 0.2] },
  3: { b: [-0.08, 1.2, -0.25], u: [-0.05, 1.6, 0.02], t: [-0.04, 1.84, 0.12], pg: [-0.42, 1.28, 0.42] }
}
const COTE_BRAS = V(1, 0.1, -0.35)

export class Avatar {
  static couches = COUCHES // réduit sur les ordinateurs lents
  constructor(scene, profil, numero = 1) {
    this.scene = scene; this.J = Array.from({ length: N }, () => V()); this.fige = this.J.map((j) => j.clone()); this.but = this.J.map((j) => j.clone())
    this.racine = new THREE.Group(); this.moto = new THREE.Group(); this.racine.add(this.moto); scene.add(this.racine)
    this.numero = numero; this.mode = null; this.kPose = 0; this.poseVue = 0; this.tour = 0; this.enfonce = 0; this.vEnfonce = 0; this.phase = 0; this.transition = 1; this.penche = 0; this.vPenche = 0; this.tangage = 0; this.vTangage = 0; this.acc = 0; this.vitAvant = 0; this.vyAvant = 0; this.mem = {}; this.qCorps = Q()
    // Ombre de contact : pose la moto au sol, et aide à viser la réception en l'air.
    texTache ??= toile(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(20,10,5,.95)'); g.addColorStop(0.5, 'rgba(20,10,5,.5)'); g.addColorStop(1, 'rgba(20,10,5,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64) })
    this.tache = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: texTache, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); this.racine.add(this.tache)
    this.habiller(profil)
  }
  habiller(profil) {
    for (const t of this.textures ?? []) t.dispose()
    this.moto.clear(); if (this.pilote) this.racine.remove(this.pilote); if (this.nom) this.racine.remove(this.nom)
    this.profil = profil
    const P = fabriquer(), couleur = new THREE.Color(MOTOS[profil.moto][1]), plastique = new THREE.MeshPhysicalMaterial({ color: couleur, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.18 }), tissu = std(couleur.clone().multiplyScalar(0.72), 0.92, 0, { side: THREE.DoubleSide }), an = profil.tete
    const mats = { ...MAT, plastique }, mettre = (g, jeu) => { for (const [k, geo] of Object.entries(jeu)) { const m = new THREE.Mesh(geo, k === 'plastique' && !plastique.double ? Object.assign(plastique, { side: THREE.DoubleSide, double: true }) : mats[k]); m.castShadow = m.receiveShadow = true; g.add(m) } }
    this.corps = new THREE.Group(); mettre(this.corps, P.corps); this.moto.add(this.corps)
    this.train = new THREE.Group(); this.pivot = new THREE.Group(); this.pivot.position.set(0, 1.1, 0.43); this.pivot.rotation.x = -0.36; this.pivot.add(this.train)
    const decal = new THREE.Group(); decal.rotation.x = 0.36; const dd = new THREE.Group(); dd.position.set(0, -1.1, -0.43); decal.add(dd); this.train.add(decal); mettre(dd, P.avant); this.moto.add(this.pivot)
    const roue = (jeu, pos, parent) => { const g = new THREE.Group(); mettre(g, jeu); g.position.set(...pos); parent.add(g); return g }
    this.rAv = roue({ pneu: P.roueAv.pneu, acier: P.roueAv.acier }, AV, dd); this.rAr = roue({ pneu: P.roueAr.pneu, acier: P.roueAr.acier }, AR, this.moto)
    const num = toile(128, 128, (c) => { c.fillStyle = '#f0ede6'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#15161a'; c.font = 'italic 900 112px Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(this.numero, 60, 70) })
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), new THREE.MeshStandardMaterial({ map: num, roughness: 0.5 })); plaque.position.set(0, 1.075, 0.588); plaque.rotation.x = -0.28; dd.add(plaque)

    this.pilote = new THREE.Group(); this.os = []
    const os = (geo, zone, a, b) => { const m = poilu(geo, an, zone); m.a = a; m.b = b; this.pilote.add(m); this.os.push(m) }
    for (const s of [0, 1]) { os(P.bras, 1, 3 + s, 5 + s); os(P.avantBras, 1, 5 + s, 7 + s); os(P.cuisse, 1, 9 + s, 11 + s); os(P.tibia, 1, 11 + s, 13 + s) }
    os(P.cou, 1, 1, 2)
    const mis = (m) => { this.pilote.add(m); return m }, net = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m }
    this.torse = mis(poilu(P.torse, an, 0)); this.gilet = mis(new THREE.Group()); this.gilet.add(net(P.gilet, tissu))
    const dos = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.38), new THREE.MeshStandardMaterial({ map: num, roughness: 0.8 })); dos.position.set(0, 0.45, -0.187); dos.rotation.y = Math.PI; dos.rotation.x = -0.03; this.gilet.add(dos)
    this.mains = [0, 1].map(() => { const m = mis(poilu(P.main, an, 3, 0.014)); m.add(net(P.coussin, coussinets)); return m }); this.bottes = [0, 1].map(() => mis(poilu(P.botte, an, 3, 0.018)))
    this.queue = mis(poilu(P.queue, an, 6, an === 0 || an === 7 ? 0.05 : 0.025)); if ([3, 4, 5].includes(an)) this.queue.scale.y = 0.3
    this.tete = mis(faireTete(profil.tete, plastique)); this.fourrures = []; this.pilote.traverse((m) => { if (m.fourrure) this.fourrures.push(m) })
    this.racine.add(this.pilote)
    const c = document.createElement('canvas').getContext('2d'); c.font = '700 44px Bahnschrift, "Arial Narrow", sans-serif'
    const l = Math.ceil(c.measureText(profil.nom).width) + 44
    const t = toile(l, 64, (c) => { c.font = '700 44px Bahnschrift, "Arial Narrow", sans-serif'; c.fillStyle = 'rgba(18,13,10,.72)'; c.beginPath(); c.roundRect(0, 0, l, 64, 12); c.fill(); c.fillStyle = MOTOS[profil.moto][1]; c.fillRect(0, 56, l, 8); c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText(profil.nom, l / 2, 31) }); this.textures = [num, t]
    const lots = [enBloc(this.corps, `corps${profil.moto}`), enBloc(dd, `avant${profil.moto}`, this.rAv), enBloc(this.rAv, 'roueAv'), enBloc(this.rAr, 'roueAr'), enBloc(this.tete, `tete${an}-${profil.moto}`)], remplacees = new Set(lots.flatMap((l) => l.pieces)), unis = new Set(lots.map((l) => l.bloc))
    this.grosPoils = new Set(this.fourrures.filter((f) => f.parent === this.torse || (f.geometry.boundingSphere ?? (f.geometry.computeBoundingSphere(), f.geometry.boundingSphere)).radius > 0.12 && f.parent.parent === this.tete))
    // Chaque pièce et sa taille : de loin, les petites n'ont plus d'ombre, puis ne sont plus dessinées.
    this.recul = -1; this.pieces = []; this.racine.traverse((m) => { if (!m.isMesh || m.fourrure || m === this.tache) return; m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere(); this.pieces.push({ m, r: m.geometry.boundingSphere.radius, ombre: m.castShadow, bloc: unis.has(m), remplacee: remplacees.has(m) }) })
    this.nom = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false })); this.nom.renderOrder = 10; this.nom.ratio = l / 64; this.racine.add(this.nom)
  }
  retirer() { this.scene.remove(this.racine); for (const t of this.textures) t.dispose() }
  frapper(genre, cote) { this.coup = { genre, cote, t: 0 } }

  // e : { mode, c, q, v, direction, pose, pied, capPied, course, pantin?, charge, repos? }
  maj(dt, e, camera) {
    const F = this.enFurie = e.furie ? sceneFurie(e.furie.n, e.furie.t) : null; if (F) e = { ...e, pose: F.pose }
    if (e.mode !== this.mode) {
      const avant = this.mode; this.mode = e.mode
      if (e.mode === 'chute') this.pantin = e.pantin ?? new Pantin(this.J, V().copy(e.v).add(V(0, 2.2, 0)))
      else if (avant && (e.mode === 'debout' || e.mode === 'monte')) { this.fige.forEach((f, i) => f.copy(this.J[i])); this.transition = 0 }
      if (avant === 'air' && e.mode === 'roule') this.vEnfonce = -Math.min(4, 0.9 + (e.impact ?? 8) * 0.17)
    }
    if (e.pantin && this.mode === 'chute') this.pantin = e.pantin
    // ---- moto
    const enSelle = e.mode !== 'chute' && e.mode !== 'debout', av = V(0, 0, 1).applyQuaternion(e.q), vit = e.v.dot(av)
    // Suspension : elle s'écrase sur les bosses, les réceptions et quand on charge un saut, et se détend en l'air.
    const ds = Math.min(dt, 1 / 60), choc = e.mode === 'roule' && !e.repos ? borne((e.v.y - this.vyAvant) / Math.max(dt, 1 / 144), -60, 60) : 0; this.vyAvant = e.v.y
    const repos = e.mode === 'air' ? 0.075 : -0.12 * (e.charge ?? 0) - Math.min(0.035, Math.abs(this.penche) * 0.05)
    this.vEnfonce += ((repos - this.enfonce) * 170 - this.vEnfonce * 11 - choc * 0.35) * ds; this.enfonce += this.vEnfonce * ds; if (this.enfonce < -0.2 || this.enfonce > 0.1) { this.enfonce = borne(this.enfonce, -0.2, 0.1); this.vEnfonce *= -0.2 }
    // L'inclinaison et le tangage sont des ressorts : la moto a du poids, elle ne se couche ni ne se relève d'un coup.
    const sol = e.mode === 'roule' && !e.repos, h1 = Math.min(dt, 1 / 40), p = sol ? -e.direction * Math.min(1, Math.abs(vit) / 17) * 0.7 : 0; this.vPenche += ((p - this.penche) * 85 - this.vPenche * 15) * h1; this.penche += this.vPenche * h1
    this.acc += ((sol ? borne((vit - this.vitAvant) / dt, -30, 30) : 0) - this.acc) * (1 - Math.exp(-7 * dt)); this.vitAvant = vit
    this.vTangage += ((borne(this.acc * 0.0075, -0.09, 0.15) - this.tangage) * 110 - this.vTangage * 14) * h1; this.tangage += this.vTangage * h1
    this.moto.quaternion.copy(e.q); this.moto.position.copy(e.c).addScaledVector(V(0, 1, 0).applyQuaternion(e.q), -GARDE - 0.025)
    const h = Math.max(0, e.c.y - hauteur(e.c.x, e.c.z) - GARDE), no = normale(e.c.x, e.c.z, V(), 0.5)
    base(V(av.x, 0, av.z).addScaledVector(no, 0.001), no, this.tache.quaternion); this.tache.position.set(e.c.x, hauteur(e.c.x, e.c.z) + 0.03, e.c.z)
    this.tache.scale.set(0.8 + Math.min(1.6, h * 0.12), 1, 2.3 + Math.min(1, h * 0.08)); this.tache.material.opacity = 0.62 - Math.min(0.3, h * 0.03)
    this.moto.quaternion.multiply(Q().setFromAxisAngle(V(0, 0, 1), this.penche))
    // Elle se cabre autour de la roue arrière, elle pique du nez autour de la roue avant.
    const pz = this.tangage > 0 ? -0.72 : 0.74; this.moto.position.add(V(0, 0, pz).applyQuaternion(this.moto.quaternion)); this.moto.quaternion.multiply(Q().setFromAxisAngle(V(1, 0, 0), -this.tangage)); this.moto.position.sub(V(0, 0, pz).applyQuaternion(this.moto.quaternion))
    if (F) { // la moto vit sa vie, autour du centre du saut
      const G = Q().copy(e.q).multiply(F.tout.q); this.moto.quaternion.copy(G).multiply(F.moto.q)
      this.moto.position.copy(F.moto.p).applyQuaternion(G).add(e.c).add(V(0, -GARDE, 0).applyQuaternion(this.moto.quaternion))
    }
    this.corps.position.y = this.enfonce; this.pivot.position.y = 1.1 + this.enfonce; this.rAv.position.y = 0.35 - this.enfonce; // la fourche coulisse, les roues restent au sol
    this.train.rotation.y = e.direction * (e.mode === 'air' ? 0.25 : melange(0.5, 0.14, Math.min(1, Math.abs(vit) / 20)))
    this.tour += (e.mode === 'air' ? Math.max(vit, e.gaz ? 24 : 0) : vit) * dt / RAV; this.rAv.rotation.x = this.rAr.rotation.x = this.tour
    this.moto.updateMatrixWorld(true)
    // ---- pilote
    if (this.coup && (this.coup.t += dt / 0.42) >= 1) this.coup = null
    if (e.mode === 'chute') {
      if (!e.pantin) this.pantin.pas(dt, e.pied)
      this.pantin.p.forEach((j, i) => this.J[i].copy(j))
      const u = V().copy(this.J[1]).sub(this.J[0]).normalize(), g = V().copy(this.J[3]).sub(this.J[4]); base(g.cross(u).normalize(), u, this.qCorps)
    } else {
      if (enSelle) this.enSelle(dt, e, vit); else this.aPied(dt, e)
      this.transition = Math.min(1, this.transition + dt / 0.65); const k = lisse(0, 1, this.transition)
      this.J.forEach((j, i) => (k < 1 ? j.lerpVectors(this.fige[i], this.but[i], k) : j.copy(this.but[i])))
    }
    this.placer(camera)
  }
  enSelle(dt, e, vit) {
    if (e.pose) this.poseVue = e.pose
    this.kPose += ((e.pose ? 1 : 0) - this.kPose) * (1 - Math.exp(-7 * dt))
    const actif = e.mode === 'air' || e.mode === 'grind' || Math.abs(vit) > 11 ? 1 : 0; this.leve = (this.leve ?? 0) + (actif - (this.leve ?? 0)) * (1 - Math.exp(-6 * dt))
    const A = POSTURES.assis, D = POSTURES.debout, F = POSTURES[this.poseVue] ?? {}, k = this.kPose, B = this.but
    const pt = (c, defaut, tasse = 1) => { const o = V(...(A[c] ?? defaut)); if (D[c]) o.lerp(V(...D[c]), this.leve); if (F[c]) o.lerp(V(...F[c]), k); o.y += tasse ? this.enfonce * 1.5 - (e.charge ?? 0) * 0.16 : this.enfonce; o.x -= this.penche * -0.09 * o.y * tasse; o.z -= this.acc * 0.0035 * Math.max(0, o.y - 0.8) * tasse; const m = this.mem[c] ??= o.clone(); m.lerp(o, 1 - Math.exp(-(tasse || k > 0.02 ? 15 : 60) * dt)); return m.clone() } // le corps glisse d'une posture à l'autre
    const b = pt('b'), u = pt('u'), t = pt('t'), dir = this.train.rotation.y
    const guidon = (s) => [s * 0.38 + Math.sin(dir) * 0.02, 1.2, 0.35 - s * dir * 0.36], mg = pt('mg', guidon(1), 0), md = pt('md', guidon(-1), 0), pg = pt('pg', [0.2, 0.5, -0.08], 0), pd = pt('pd', [-0.2, 0.5, -0.08], 0)
    const jambe = lisse(0.42, 0.75, Math.abs(this.penche)); if (jambe > 0 && !e.pose) (this.penche < 0 ? pg : pd).lerp(V(this.penche < 0 ? 0.52 : -0.52, 0.42, 0.42), jambe) // grand virage : la jambe sort
    if (this.coup) { const c = this.coup, f = Math.sin(Math.PI * Math.min(1, c.t * 1.15)), s = c.cote; if (c.genre) (s > 0 ? pg : pd).lerp(V(s * 0.95, 0.95, 0.1), f); else (s > 0 ? mg : md).lerp(V(s * 0.8, 1.55, 0.25), f); u.x += s * 0.08 * f }
    let M = this.moto.matrixWorld
    let qPilote = this.moto.quaternion; const Fu = this.enFurie
    if (Fu) { // et le pilote la sienne, autour de ses hanches
      const G = Q().copy(e.q).multiply(Fu.tout.q), H = V(0, 1.15, -0.2); qPilote = Q().copy(G).multiply(Fu.pilote.q)
      M = new THREE.Matrix4().compose(V(0, -GARDE, 0).add(H).add(Fu.pilote.p).applyQuaternion(G).add(e.c).sub(H.applyQuaternion(qPilote)), qPilote, V(1, 1, 1))
    }
    B[0].copy(b); B[1].copy(u); B[2].copy(t)
    for (const s of [0, 1]) {
      const g = s ? -1 : 1
      B[3 + s].set(u.x + g * 0.19, u.y - 0.05, u.z); B[9 + s].set(b.x + g * 0.1, b.y - 0.03, b.z + 0.02); B[7 + s].copy(s ? md : mg); B[13 + s].copy(s ? pd : pg)
      ik(B[3 + s], B[7 + s], 0.29, 0.28, V(COTE_BRAS.x * g, COTE_BRAS.y, COTE_BRAS.z), B[5 + s]); ik(B[9 + s], B[13 + s], 0.44, 0.46, V(g * 0.28, 0.35, 1), B[11 + s])
    }
    for (const j of B) j.applyMatrix4(M)
    this.qCorps.copy(qPilote); if (this.poseVue === 4) this.qCorps.multiply(Q().setFromAxisAngle(V(1, 0, 0), 2.6 * k))
  }
  aPied(dt, e) {
    const c = e.course ?? 0, B = this.but; this.phase += dt * 11 * c
    const s1 = Math.sin(this.phase), g = Math.abs(Math.cos(this.phase)) * 0.05 * c, h = 0.98 + g - 0.03 * c
    B[0].set(0, h, 0); B[1].set(0, h + 0.49, 0.1 * c); B[2].set(0, h + 0.75, 0.15 * c)
    for (const s of [0, 1]) {
      const k = s ? -1 : 1, a = s1 * k * c, dessus = Math.max(0, Math.cos(this.phase) * k) * c
      B[3 + s].set(k * 0.19, h + 0.44, 0.09 * c); B[9 + s].set(k * 0.1, h - 0.03, 0); B[7 + s].set(k * (0.26 - 0.05 * c), h + 0.02 + 0.2 * c + Math.max(0, -a) * 0.12, 0.06 - a * 0.34 + 0.12 * c); B[13 + s].set(k * 0.11, 0.1 + dessus * 0.28, a * 0.42)
      ik(B[3 + s], B[7 + s], 0.29, 0.28, V(k * 0.4, 0, -1), B[5 + s]); ik(B[9 + s], B[13 + s], 0.44, 0.46, V(k * 0.08, 0, 1), B[11 + s])
    }
    this.qCorps.setFromAxisAngle(Y, e.capPied)
    for (const j of B) j.applyQuaternion(this.qCorps).add(e.pied)
  }
  placer(camera) {
    const J = this.J, d = V(), av = V(0, 0, 1).applyQuaternion(this.qCorps)
    for (const m of this.os) { d.copy(J[m.b]).sub(J[m.a]); m.position.copy(J[m.a]); m.scale.y = d.length(); m.quaternion.setFromUnitVectors(Y, d.normalize()) }
    const u = V().copy(J[1]).sub(J[0]).normalize(), g = V().copy(J[3]).sub(J[4]).normalize(); base(g.cross(u).normalize(), u, this.torse.quaternion)
    this.torse.position.copy(J[0]); this.torse.scale.y = 0.5; this.gilet.position.copy(J[0]); this.gilet.quaternion.copy(this.torse.quaternion); this.gilet.scale.y = 0.5
    this.queue.position.set(0, -0.02, -0.12).applyQuaternion(this.torse.quaternion).add(J[0]); this.balance = (this.balance ?? 0) + 0.05; this.queue.quaternion.copy(this.torse.quaternion).multiply(Q().setFromEuler(new THREE.Euler(-1.05, Math.sin(this.balance) * 0.25, Math.sin(this.balance * 0.7) * 0.3)))
    this.tete.position.copy(V(0, -0.045, 0.02).applyQuaternion(this.qCorps).add(J[2])); this.tete.quaternion.copy(this.qCorps); if (this.mode === 'roule') this.tete.quaternion.multiply(Q().setFromEuler(new THREE.Euler(this.tangage * 0.7, -this.penche * 0.5, -this.penche * 0.55))) // la tête reste droite et regarde le virage
    for (const s of [0, 1]) {
      const p = J[13 + s], t = d.copy(J[11 + s]).sub(p).normalize()
      this.bottes[s].position.copy(p); base(this.mode === 'chute' ? V().copy(av).addScaledVector(t, 0.01) : av, this.mode === 'chute' ? t.clone() : V(0, 1, 0).applyQuaternion(this.qCorps).lerp(t, 0.25).normalize(), this.bottes[s].quaternion)
      this.mains[s].position.copy(J[7 + s]); this.mains[s].quaternion.copy(this.qCorps)
    }
    if (camera) {
      const l = camera.position.distanceTo(J[2]), h = borne(l * 0.034, 0.26, 9)
      const recul = l < 11 ? 0 : l < 32 ? 1 : l < 60 ? 2 : 3
      if (recul !== this.recul) { this.recul = recul; for (const { m, r, ombre, bloc, remplacee } of this.pieces) { m.castShadow = ombre && (recul === 0 || (recul === 1 ? r > 0.16 : recul === 2 && r > 0.3)); m.layers.set((bloc ? recul === 0 : remplacee ? recul > 0 : recul >= 2 && r < (recul === 2 ? 0.05 : 0.1)) ? 1 : 0) } }
      this.nom.position.copy(J[2]); this.nom.position.y += (this.profil.tete === 5 ? 0.86 : 0.62) + h * 0.6; const nc = l < 9 ? COUCHES : l < 15 ? 9 : l < 28 ? 5 : 0; for (const f of this.fourrures) { f.count = Math.min(nc, Avatar.couches); f.visible = nc > 0 && (l < 15 || this.grosPoils.has(f)) } this.nom.scale.set(h * this.nom.ratio, h, 1)
    }
  }
}
