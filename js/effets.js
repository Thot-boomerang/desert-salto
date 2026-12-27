// Touffes de poils, gouttes de sang (très léger) et traces de pneus.
import * as THREE from '../vendor/three.module.js'
import { hauteur, normale } from './monde.js'
import { ANIMAUX } from './peluche.js'

export function creerEffets(scene, decor) {
  const o = new THREE.Object3D(), rien = new THREE.Matrix4().makeScale(0, 0, 0), n = new THREE.Vector3(), f = new THREE.Vector3(), g = new THREE.Vector3(), m4 = new THREE.Matrix4(), h = () => Math.random() - 0.5
  const serie = (geo, mat, nb) => { const im = new THREE.InstancedMesh(geo, mat, nb); im.frustumCulled = false; for (let i = 0; i < nb; i++) im.setMatrixAt(i, rien); scene.add(im); return im }
  // une touffe : une cinquantaine de brins fins et courbés qui partent du même point
  const pos = [], nor = []
  for (let i = 0; i < 52; i++) {
    const a = i * 2.4, b = ((i * 0.618) % 1) * 2.6 - 1.1, l = 0.06 + ((i * 7) % 5) * 0.012, x = Math.cos(a) * Math.cos(b), y = Math.sin(b), z = Math.sin(a) * Math.cos(b), e = 0.0042
    const p = (k, c, s) => [x * l * k + s * e * -Math.sin(a), y * l * k - c * k, z * l * k + s * e * Math.cos(a)]
    for (const q of [p(0, 0, 1), p(0, 0, -1), p(0.6, 0.02, 0.8), p(0, 0, -1), p(0.6, 0.02, -0.8), p(0.6, 0.02, 0.8), p(0.6, 0.02, 0.8), p(0.6, 0.02, -0.8), p(1, 0.035, 0)]) { pos.push(...q); nor.push(x, y + 0.4, z) }
  }
  const brins = new THREE.BufferGeometry(); brins.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); brins.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  const NT = 150, touffes = serie(brins, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 }), NT), etat = Array.from({ length: NT }, () => ({ vie: 0 })); let iT = 0
  touffes.setColorAt(0, new THREE.Color(1, 1, 1))
  // traces : de petits rectangles sombres posés au sol, les plus vieux s'effacent
  const NP = 700, sol = serie(new THREE.PlaneGeometry(0.17, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1a0d08, transparent: true, opacity: 0.44, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), NP), derniers = new WeakMap(); let iP = 0
  return {
    poils(p, v, tete, nb) {
      const A = ANIMAUX[tete]
      for (let i = 0; i < nb; i++) {
        const k = iT; iT = (iT + 1) % NT
        etat[k] = { x: p.x + h() * 0.5, y: p.y + 0.5 + h() * 0.6, z: p.z + h() * 0.5, vx: v.x * 0.8 + h() * 6, vy: v.y * 0.4 + 1.8 + Math.random() * 3.5, vz: v.z * 0.8 + h() * 6, a: Math.random() * 6, b: Math.random() * 6, w: h() * 9, t: 0.8 + Math.random() * 1.3, vie: 2.4 + Math.random() * 1.8 }
        touffes.setColorAt(k, i % 4 === 3 ? A.v : i % 4 === 2 ? A.b : A.a)
      }
      touffes.instanceColor.needsUpdate = true
    },
    sang(p, v, nb) { for (let i = 0; i < nb; i++) decor.souffler(p.x + h() * 0.3, p.y + h() * 0.3, p.z + h() * 0.3, v.x * 0.35 + h() * 4, 0.8 + Math.random() * 2.4, v.z * 0.35 + h() * 4, 'sang', 0.07 + Math.random() * 0.05, 0.5 + Math.random() * 0.3) },
    trace(cle, x, z) { // un morceau de trace, du dernier point jusqu'à celui-ci : le trait est continu
      const d = derniers.get(cle), l = d ? Math.hypot(x - d[0], z - d[1]) : 0; if (d && l < 0.45) return
      derniers.set(cle, [x, z]); if (!d || l > 2.5) return
      const dx = x - d[0], dz = z - d[1]; x -= dx / 2; z -= dz / 2; normale(x, z, n, 0.4); f.set(dx, 0, dz).addScaledVector(n, -(dx * n.x + dz * n.z)).normalize(); g.copy(n).cross(f); f.multiplyScalar(l)
      m4.makeBasis(g, n, f).setPosition(x + n.x * 0.025, hauteur(x, z) + 0.025, z + n.z * 0.025); sol.setMatrixAt(iP, m4); iP = (iP + 1) % NP; sol.instanceMatrix.needsUpdate = true
    },
    effacer() { for (let i = 0; i < NP; i++) sol.setMatrixAt(i, rien); sol.instanceMatrix.needsUpdate = true },
    maj(dt) {
      let bouge = false
      for (let i = 0; i < NT; i++) {
        const p = etat[i]; if (p.vie <= 0) continue
        bouge = true; p.vie -= dt; if (p.vie <= 0) { touffes.setMatrixAt(i, rien); continue }
        const fr = Math.exp(-1.9 * dt); p.vx = p.vx * fr + Math.sin(p.vie * 5 + i) * 1.4 * dt; p.vz = p.vz * fr + Math.cos(p.vie * 4 + i) * 1.4 * dt; p.vy = p.vy * fr - 3 * dt
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.w * dt; p.w *= Math.exp(-0.8 * dt); const s = hauteur(p.x, p.z) + 0.04; if (p.y < s) { p.y = s; p.vx *= 0.8; p.vz *= 0.8; p.w = 0 }
        o.position.set(p.x, p.y, p.z); o.rotation.set(p.a, p.b, p.a * 0.6); o.scale.setScalar(p.t * Math.min(1, p.vie * 2)); o.updateMatrix(); touffes.setMatrixAt(i, o.matrix)
      }
      if (bouge) touffes.instanceMatrix.needsUpdate = true
    }
  }
}
