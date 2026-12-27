// Beaucoup d'objets semblables en un seul dessin : détaillés avec leur ombre de près, simples au loin, absents hors de portée.
import * as THREE from '../vendor/three.module.js'

const tous = [], vue = new THREE.Vector3(1e9, 0, 0), o = new THREE.Object3D(), m4 = new THREE.Matrix4()
const copies = new Map()
export const enSerie = (m) => { if (Array.isArray(m)) return m.map(enSerie); if (!copies.has(m)) { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; copies.set(m, c) } return copies.get(m) }
export class Semis {
  // pres, loin : listes de [géométrie, matière] ; regler(o, e) place l'objet ; e.absent le cache
  constructor(scene, pres, loin, liste, regler, { proche = 46, portee = 420 } = {}) {
    Object.assign(this, { liste, regler, proche, portee, base: new Float32Array(liste.length * 16), change: true })
    const faire = (parties, ombre) => parties.map(([g, m]) => { const im = new THREE.InstancedMesh(g, enSerie(m), Math.max(1, liste.length)); im.castShadow = ombre; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; im.matrixAutoUpdate = false; scene.add(im); return im })
    this.pres = faire(pres, true); this.loin = faire(loin ?? pres, false)
    liste.forEach((e, i) => this.placer(i)); tous.push(this)
  }
  placer(i) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); this.regler(o, this.liste[i]); o.updateMatrix(); o.matrix.toArray(this.base, i * 16); this.change = true }
  trier(p) {
    let a = 0, b = 0; const { base, liste } = this, p2 = this.proche ** 2, l2 = this.portee ** 2
    for (let i = 0; i < liste.length; i++) {
      if (liste[i].absent) continue
      const k = i * 16, d = (base[k + 12] - p.x) ** 2 + (base[k + 13] - p.y) ** 2 + (base[k + 14] - p.z) ** 2; if (d > l2) continue
      m4.fromArray(base, k); if (d < p2) { for (const im of this.pres) im.setMatrixAt(a, m4); a++ } else { for (const im of this.loin) im.setMatrixAt(b, m4); b++ }
    }
    for (const [l, n] of [[this.pres, a], [this.loin, b]]) for (const im of l) { im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true }
    this.change = false
  }
}
export function trierSemis(p) { const bouge = vue.distanceToSquared(p) > 9; if (bouge) vue.copy(p); for (const s of tous) if (bouge || s.change) s.trier(p) }
