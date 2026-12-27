// Ce qui habille le désert : hangars, conteneurs, citernes, wagon, voitures, caisses en bois, herbes sèches.
import * as THREE from '../vendor/three.module.js'
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js'
import * as M from './monde.js'
import { Semis, enSerie } from './semis.js'
import { matiereMonde, toile } from './rendu.js'
import { fus, barre, boule, boite, profil, std, MAT } from './avatar.js'
import { faireVisage } from './peluche.js'

const v3 = (r, g, b) => `vec3(${r.toFixed(3)}, ${g.toFixed(3)}, ${b.toFixed(3)})`
export function creerExtras(scene, decor) {
  const { bruit, halo, rouille, metal } = decor
  const net = (geo, mat, parent, ombre = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = ombre; m.receiveShadow = true; parent.add(m); return m }
  const brille = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) })
  const toles = {}
  const tole = (r, g, b) => toles[[r, g, b]] ??= matiereMonde(bruit, { metalness: 0.15, side: THREE.DoubleSide }, { couleur: `
    float lat = vMonde.x + vMonde.z; vec4 a = texture2D(tBruit, vec2(lat * 0.05, vMonde.y * 0.09)), k = texture2D(tBruit, vec2(lat * 0.9, vMonde.y * 0.07)), f = texture2D(tBruit, vec2(lat, vMonde.y) * 0.7);
    float rou = smoothstep(0.60, 0.74, a.r + 0.22 * k.r - 0.10); vec3 p = ${v3(r, g, b)} * (0.72 + 0.4 * k.r) * (0.85 + 0.3 * f.g);
    diffuseColor.rgb = mix(p, vec3(0.20, 0.065, 0.022) * (0.6 + 0.8 * f.g), rou);
    vec4 ec = texture2D(tDetail, vec2(lat, vMonde.y) * 0.35); diffuseColor.rgb *= (0.8 + 0.4 * ec.b) * (1.0 - 0.35 * smoothstep(0.35, 0.0, vMonde.y - floor(vMonde.y / 2.6) * 2.6)); // coulures et crasse
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.065, 0.022), ec.g * smoothstep(0.5, 0.65, a.r) * 0.8); rug = mix(0.52, 0.95, rou);` })
  const brique = matiereMonde(bruit, {}, { couleur: `
    float lat = abs(nm.x) > abs(nm.z) ? vMonde.z : vMonde.x; vec2 q = vec2(lat / 0.42, vMonde.y / 0.15); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = fract(q), id = floor(q);
    float jo = step(0.05, f.x) * step(0.13, f.y); float h = fract(sin(dot(id, vec2(12.98, 78.23))) * 43758.5); vec4 a = texture2D(tBruit, vec2(lat, vMonde.y) * 0.5);
    diffuseColor.rgb = mix(vec3(0.16, 0.13, 0.11), mix(vec3(0.24, 0.065, 0.035), vec3(0.40, 0.13, 0.06), h), jo) * (0.65 + 0.6 * a.g) * (0.7 + 0.6 * texture2D(tDetail, vec2(lat, vMonde.y) * 1.1).b); rug = 0.9;`, relief: `vec2 e = penteD(vec2(lat, vMonde.y) * 1.1, 2, 0.004) * 2.5; e -= vec2(smoothstep(0.12, 0.0, f.x) - smoothstep(0.93, 1.0, f.x), smoothstep(0.25, 0.0, f.y) - smoothstep(0.86, 1.0, f.y)) * 0.45 * pres; g = abs(nm.x) > abs(nm.z) ? vec3(0.0, e.y, e.x) : vec3(e.x, e.y, 0.0);` })
  const bois = (r, g, b) => matiereMonde(bruit, {}, { couleur: `float lat = abs(nm.x) > abs(nm.z) ? vMonde.z : vMonde.x; float pl = lat / 0.22; vec4 a = texture2D(tBruit, vec2(lat * 1.4, vMonde.y * 0.06)); diffuseColor.rgb = ${v3(r, g, b)} * (0.55 + 0.8 * a.g) * (0.8 + 0.4 * fract(sin(floor(pl) * 91.7) * 437.5)) * smoothstep(0.0, 0.08, min(fract(pl), 1.0 - fract(pl))) * (0.72 + 0.56 * texture2D(tDetail, vec2(lat * 1.6, vMonde.y * 0.18)).b); rug = 0.85;`, relief: `vec2 e = penteD(vec2(lat * 1.6, vMonde.y * 0.18), 2, 0.004) * 2.2 * pres; g = abs(nm.x) > abs(nm.z) ? vec3(0.0, e.y, e.x) : vec3(e.x, e.y, 0.0);` })
  const panneau = (l, h, pas = 0.3) => { // tôle ondulée, centrée, tournée vers +Z
    const g = new THREE.PlaneGeometry(l, h, Math.round(l / pas) * 6, 1), p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setZ(i, M.borne(Math.sin((p.getX(i) / pas) * Math.PI * 2) * 1.7, -1, 1) * 0.045)
    g.computeVertexNormals(); return g
  }
  const caisson = (l, h, d, pas) => mergeGeometries([panneau(l, h, pas).translate(0, h / 2, d / 2), panneau(l, h, pas).rotateY(Math.PI).translate(0, h / 2, -d / 2), panneau(d, h, pas).rotateY(Math.PI / 2).translate(l / 2, h / 2, 0), panneau(d, h, pas).rotateY(-Math.PI / 2).translate(-l / 2, h / 2, 0)])
  const lettre = (t, coul, l, h) => new THREE.Mesh(new THREE.PlaneGeometry(l, h), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.9, map: toile(512, Math.round(512 * h / l), (c) => { c.fillStyle = coul; c.font = `900 ${Math.round(512 * h / l * 0.95)}px Impact, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 256, 256 * h / l * 1.06, 500); c.globalCompositeOperation = 'destination-out'; const r = M.alea(4); for (let i = 0; i < 260; i++) { c.globalAlpha = r() * 0.8; c.fillRect(r() * 512, r() * 512, r() * 16, r() * 4) } }) }))

  // ---------------------------------------------------------------- les six coins industriels
  for (const d of M.DECORS) {
    const g = new THREE.Group(); g.position.set(d.x, d.y, d.z); g.rotation.y = d.cap; scene.add(g)
    const monde = (x, y, z) => new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), d.cap).add(g.position)
    if (d.type === 'hangar') {
      const vert = d.i ? tole(0.05, 0.13, 0.20) : tole(0.045, 0.16, 0.115)
      net(caisson(18, 4.4, 8.6), vert, g).position.set(0, 1, -0.8); net(boite(0, 0.5, -0.8, 18.3, 1.05, 8.9), brique, g)
      const pan = panneau(18.8, 5, 0.34).rotateX(-Math.PI / 2)
      net(pan.clone().rotateX(0.36).translate(0, 6.25, 1.45), rouille, g).material.side = THREE.DoubleSide; net(pan.clone().rotateX(-0.36).translate(0, 6.25, -3.05), rouille, g)
      for (const x of [-9, 9]) { const s = new THREE.Shape([[-4.3, 0], [4.3, 0], [0, 1.65]].map((p) => new THREE.Vector2(...p))); net(new THREE.ShapeGeometry(s).rotateY(Math.PI / 2), vert, g).position.set(x, 5.4, -0.8) }
      net(fus([boite(-4.6, 1.75, 3.55, 0.25, 3.5, 0.3), boite(-1.4, 1.75, 3.55, 0.25, 3.5, 0.3), boite(-3, 3.55, 3.55, 3.45, 0.28, 0.3)]), std(0xc98a10, 0.6), g); net(boite(-3, 1.7, 3.5, 2.95, 3.4, 0.05), brille(0.9, 0.42, 0.13), g, false)
      for (const x of [1.6, 4, 6.4]) { net(boite(x, 4.2, 3.53, 1.9, 1.2, 0.06), brille(2.6, 1.35, 0.5), g, false); net(fus([-0.95, -0.32, 0.32, 0.95].map((k) => boite(x + k, 4.2, 3.58, 0.07, 1.3, 0.07)).concat([-0.62, 0, 0.62].map((k) => boite(x, 4.2 + k, 3.58, 2, 0.07, 0.07)))), MAT.noir, g) }
      const n = lettre(d.i ? '3' : '7', '#fff', 1.7, 2.4); n.material.color.setScalar(2.2); n.position.set(-7, 3.4, 3.58); g.add(n); const h = monde(-3, 2, 5); halo(h.x, h.y, h.z, 6, 0xff9040, 0.28)
    }
    if (d.type === 'conteneurs') {
      const un = (x, y, z, rot, c) => { const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.y = rot; g.add(b); net(caisson(6, 2.4, 2.4, 0.28).translate(0, 0.08, 0), c, b); net(boite(0, 2.45, 0, 5.96, 0.06, 2.36), c, b); net(fus([[-3, -1.2], [-3, 1.2], [3, -1.2], [3, 1.2]].map(([X, Z]) => boite(X, 1.28, Z, 0.16, 2.56, 0.16)).concat([[-1.2, 0.08], [1.2, 0.08], [-1.2, 2.48], [1.2, 2.48]].map(([Z, Y]) => boite(0, Y, Z, 6.1, 0.16, 0.14)))), c, b) }
      const [r, j, b] = [tole(0.40, 0.045, 0.035), tole(0.62, 0.34, 0.03), tole(0.035, 0.14, 0.30)]
      un(-7, 0, 0, 0.06, d.i % 2 ? r : b); un(-6.8, 2.58, 0.1, -0.09, j); un(5, 0, -1, -0.12, d.i % 2 ? b : r)
    }
    if (d.type === 'citernes') {
      const cuve = (x, z, r, h) => { const m = matiereMonde(bruit, { metalness: 0.2 }, { couleur: 'vec4 a = texture2D(tBruit, vec2((vMonde.x + vMonde.z) * 0.25, vMonde.y * 0.03)), b = texture2D(tBruit, vec2(vMonde.x - vMonde.z, vMonde.y) * 0.1); diffuseColor.rgb = mix(vec3(0.60, 0.55, 0.50), vec3(0.25, 0.10, 0.045), smoothstep(0.62, 0.8, a.r * 0.7 + b.r * 0.4)) * (0.8 + 0.3 * b.g); rug = 0.55;' }); net(new THREE.LatheGeometry([[r, 0], [r, h], [r * 0.93, h + 0.3], [r * 0.5, h + 0.75], [0.001, h + 0.9]].map(([X, Y]) => new THREE.Vector2(X, Y)), 56).translate(x, 0, z), m, g); net(fus([0.1, h * 0.35, h * 0.68, h].map((y) => new THREE.TorusGeometry(r + 0.02, 0.055, 8, 56).rotateX(Math.PI / 2).translate(x, y, z)).concat([-0.25, 0.25].map((k) => barre([x + k, 0, z + r + 0.18], [x + k, h + 0.5, z + r + 0.18], 0.03, 0.03, 8)), Array.from({ length: Math.floor(h / 0.4) }, (_, i) => barre([x - 0.25, 0.4 + i * 0.4, z + r + 0.18], [x + 0.25, 0.4 + i * 0.4, z + r + 0.18], 0.02, 0.02, 6)))), rouille, g) }
      cuve(-5, -1, 3.1, 6.6); cuve(4, -2, 2.5, 4.8)
      net(new THREE.CylinderGeometry(0.75, 1.25, 27, 32).translate(10, 13.5, -2), brique, g); net(fus([22, 24.5, 26.7].map((y) => new THREE.TorusGeometry(0.85, 0.12, 10, 32).rotateX(Math.PI / 2).translate(10, y, -2))), std(0xd8cfc0, 0.8), g); const r = monde(10, 27.4, -2); net(boule(10, 27.2, -2, 0.18), brille(14, 0.8, 0.4), g, false); halo(r.x, r.y, r.z, 5, 0xff2810, 0.7)
    }
    if (d.type === 'wagon') {
      const b = bois(0.17, 0.065, 0.032), rails = [-0.75, 0.75].map((z) => boite(0, 0.2, z - 1, 26, 0.12, 0.09)); net(fus(rails), metal, g); net(fus(Array.from({ length: 34 }, (_, i) => boite(-12.7 + i * 0.77, 0.08, -1, 0.26, 0.14, 2.6))), b, g)
      for (const x of [-5.2, 5.2]) {
        net(boite(x, 2.35, -1, 9.2, 2.5, 2.6), b, g); net(new THREE.CylinderGeometry(1.75, 1.75, 9.5, 40, 1, false, -0.85, 1.7).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(x, 2.42, -1), MAT.noir, g)
        net(fus([-4.5, -1.5, 1.5, 4.5].flatMap((k) => [boite(x + k, 2.35, 0.33, 0.14, 2.55, 0.1), boite(x + k, 2.35, -2.33, 0.14, 2.55, 0.1)]).concat([boite(x, 1.05, -1, 9.4, 0.22, 2.3)])), MAT.noir, g)
        net(fus([-3.4, -2.2, 2.2, 3.4].flatMap((k) => [-0.75, 0.75].map((z) => new THREE.CylinderGeometry(0.46, 0.46, 0.12, 28).rotateX(Math.PI / 2).translate(x + k, 0.7, z - 1)))), MAT.moteur, g)
      }
      const t = lettre('SALTO', '#ff6a10', 7.4, 1.9); t.position.set(-5.2, 2.35, 0.4); g.add(t)
    }
  }
  // ---- bidons et lampadaires
  const place = new THREE.Object3D(), instances = (geo, mat, l, f) => { const m = new THREE.InstancedMesh(geo, enSerie(mat), l.length); l.forEach((e, i) => { place.position.set(e.x, e.y, e.z); place.rotation.set(0, e.cap ?? e.rot ?? 0, 0); place.scale.setScalar(1); f?.(place, e); place.updateMatrix(); m.setMatrixAt(i, place.matrix) }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); return m }
  instances(new THREE.LatheGeometry([[0.001, 0], [0.31, 0], [0.32, 0.03], [0.3, 0.05], [0.3, 0.3], [0.325, 0.32], [0.3, 0.34], [0.3, 0.6], [0.325, 0.62], [0.3, 0.64], [0.3, 0.88], [0.32, 0.92], [0.29, 0.92], [0.28, 0.88], [0.001, 0.88]].map(([x, y]) => new THREE.Vector2(x, y)), 36), tole(0.46, 0.03, 0.025), M.BIDONS)
  instances(fus([barre([0, 0, 0], [0, 6, 0], 0.09, 0.06), barre([0, 5.9, 0], [0, 6.1, 1.5], 0.045), new THREE.CylinderGeometry(0.09, 0.38, 0.24, 24, 1, true).translate(0, 6, 1.5)]), rouille, M.LAMPADAIRES)
  const ampoules = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 16, 10), brille(12, 7.5, 3.2), M.LAMPADAIRES.length); scene.add(ampoules)
  M.LAMPADAIRES.forEach((l, i) => { const x = l.x + Math.sin(l.cap) * 1.5, z = l.z + Math.cos(l.cap) * 1.5; place.position.set(x, l.y + 5.92, z); place.rotation.set(0, 0, 0); place.updateMatrix(); ampoules.setMatrixAt(i, place.matrix); halo(x, l.y + 5.9, z, 4.5, 0xffa850, 0.5) })

  // ---- herbes sèches, qui bougent au vent
  const vent = { value: 0 }, herbes = []
  {
    const r = M.alea(31), pos = [], nor = [], ht = []
    for (let i = 0; i < 26; i++) { const a = r() * 6.28, R = r() * 0.22, x = Math.cos(a) * R, z = Math.sin(a) * R, l = 0.35 + r() * 0.5, px = Math.cos(a) * 0.18 * l + x, pz = Math.sin(a) * 0.18 * l + z, e = 0.014; pos.push(x - e * Math.sin(a), 0, z + e * Math.cos(a), x + e * Math.sin(a), 0, z - e * Math.cos(a), px, l, pz); nor.push(...[0, 1, 2].flatMap(() => [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4])); ht.push(0, 0, 1) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('ht', new THREE.Float32BufferAttribute(ht, 1))
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 }); m.onBeforeCompile = (s) => {
      s.uniforms.vent = vent
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float ht; varying float vHt; varying float vTe; uniform float vent;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vHt = ht; vec2 o = instanceMatrix[3].xz; vTe = fract(o.x * 0.37 + o.y * 0.71); transformed.xz += ht * 0.09 * vec2(sin(vent * 1.7 + o.x * 0.3), cos(vent * 1.3 + o.y * 0.3));')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHt; varying float vTe;').replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vec3(0.10, 0.085, 0.03), mix(vec3(0.46, 0.33, 0.12), vec3(0.22, 0.27, 0.075), step(0.62, vTe)), vHt);')
    }
    // Par secteurs, pour ne dessiner que ce qui est devant la caméra.
    const secteurs = Array.from({ length: 64 }, () => []), n = new THREE.Vector3()
    for (let i = 0; i < 15000; i++) {
      const touffe = M.alea(i >> 3), a = touffe() * 6.2832 + r() * 0.03, R = 100 + touffe() ** 0.8 * 300 + r() * 5, x = Math.cos(a) * R, z = Math.sin(a) * R
      if (M.dansParc(x, z) || M.piste(x, z) > 0.15 || M.normale(x, z, n, 1).y < 0.8) continue
      secteurs[Math.min(7, Math.floor((x + 420) / 105)) * 8 + Math.min(7, Math.floor((z + 420) / 105))].push({ x, z, y: M.hauteur(x, z) - 0.02, rot: r() * 6, t: 0.7 + r() * 0.9 })
    }
    for (const l of secteurs) if (l.length) { const i = instances(g, m, l, (o, e) => o.scale.setScalar(e.t)); i.castShadow = false; herbes.push(i) }
  }

  // ---------------------------------------------------------------- voitures
  const damier = toile(256, 32, (c) => { for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#141414' : '#f0ece0'; c.fillRect(i * 8, j * 8, 8, 8) } })
  const verre = new THREE.MeshPhysicalMaterial({ color: 0x1b1a20, roughness: 0.05, metalness: 0.3, clearcoat: 1, transparent: true, opacity: 0.55 })
  const autos = M.VOITURES.map((w) => {
    const g = new THREE.Group(); g.mobile = true; scene.add(g)
    const mat = new THREE.MeshPhysicalMaterial({ color: [0xf2a900, 0xb3202a, 0x2f7f86, 0xe6dcc8][w.type], roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 })
    net(profil([[-2.12, 0.42], [-2.2, 0.62], [-2.12, 0.92], [-1.3, 1.02], [0, 1.04], [1.05, 1.02], [2.05, 0.9], [2.2, 0.62], [2.12, 0.42]], 1.72, 0.09, 0, false), mat, g); net(profil([[-0.98, 1.52], [-0.8, 1.6], [0.2, 1.6], [0.42, 1.52]], 1.4, 0.05, 0, false), mat, g)
    net(profil([[-1.32, 1.0], [-0.92, 1.52], [0.38, 1.52], [0.95, 1.0]], 1.4, 0.03, 0, false), verre, g, false)
    net(fus([1, -1].flatMap((s) => [barre([s * 0.72, 1, 0.98], [s * 0.68, 1.54, 0.4], 0.035), barre([s * 0.72, 1, -1.34], [s * 0.68, 1.54, -0.94], 0.05), barre([s * 0.72, 1, -0.2], [s * 0.7, 1.54, -0.2], 0.03)])), mat, g)
    net(fus([boite(0, 0.5, 0, 1.86, 0.06, 3.9), ...[1, -1].map((s) => boite(s * 0.9, 0.78, -0.35, 0.03, 0.03, 0.16))]), MAT.noir, g)
    net(fus([2.2, -2.2].flatMap((z) => [new THREE.CapsuleGeometry(0.075, 1.75, 8, 16).rotateZ(Math.PI / 2).translate(0, 0.5, z), boite(0.5, 0.5, z, 0.08, 0.22, 0.17), boite(-0.5, 0.5, z, 0.08, 0.22, 0.17)]).concat([boite(0, 0.72, 2.17, 1.0, 0.16, 0.08)])), MAT.acier, g)
    net(fus([0.66, -0.66].map((x) => boule(x, 0.73, 2.13, 0.13, 1, 1, 0.55))), brille(9, 7, 4.5), g, false); net(fus([0.68, -0.68].map((x) => boule(x, 0.76, -2.15, 0.1, 1, 1, 0.5))), brille(6, 0.25, 0.1), g, false)
    const roues = [[0.82, 1.32], [-0.82, 1.32], [0.82, -1.32], [-0.82, -1.32]].map(([x, z]) => { const r = new THREE.Group(); r.position.set(x, 0.36, z); g.add(r); net(new THREE.TorusGeometry(0.26, 0.105, 14, 32).rotateY(Math.PI / 2).scale(1.05, 1, 1), MAT.pneu, r); net(fus([new THREE.CylinderGeometry(0.2, 0.2, 0.12, 28).rotateZ(Math.PI / 2), boule(0, 0, 0, 0.09, 1.2, 1, 1), boite(0, 0, 0, 0.14, 0.34, 0.05), boite(0, 0, 0, 0.14, 0.05, 0.34)]), MAT.acier, r); return r })
    if (w.type === 0) { net(boite(0, 1.72, -0.25, 0.62, 0.17, 0.2), brille(3.2, 2.5, 1.1), g, false); for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.15), new THREE.MeshStandardMaterial({ map: damier, roughness: 0.5 })); p.position.set(s * 0.957, 0.8, 0); p.rotation.y = s * Math.PI / 2; g.add(p) } }
    if (w.type === 1) net(fus([-0.25, 0.25].map((x) => boite(x, 1.045, 0, 0.2, 0.02, 4.0).translate(0, -0.005, 0)).slice(0, 0).concat([-0.22, 0.22].map((x) => boite(x, 1.655, -0.3, 0.2, 0.012, 1.1)))), MAT.blanc, g)
    if (w.type === 2) { const rk = [0.3, -0.7].map((z) => boite(0, 1.71, z, 1.3, 0.04, 0.05)); net(fus(rk), MAT.acier, g); net(fus([boite(0.2, 1.85, -0.2, 0.7, 0.24, 0.9), boite(-0.38, 1.82, -0.25, 0.35, 0.18, 0.7)]), std(0x7a3b18, 0.7), g) }
    const c = faireVisage([2, 5, 0, 4][w.type]); c.position.set(0.36, 1.22, 0.02); c.scale.setScalar(0.9); c.traverse((m) => { if (m.fourrure) m.count = 6 }); g.add(c)
    const phares = [0.66, -0.66].map((x) => { const h = halo(0, 0, 0, 1.5, 0xffd9a0, 0.3); g.add(h); h.position.set(x, 0.73, 2.25); return h }); g.phares = phares; g.roues = roues; return g
  })

  // ---------------------------------------------------------------- caisses
  const texBois = toile(256, 256, (c) => { const r = M.alea(8); for (let p = 0; p < 5; p++) { const y = p * 51.2; c.fillStyle = `hsl(${27 + r() * 6},${42 + r() * 12}%,${40 + r() * 12}%)`; c.fillRect(0, y, 256, 51.2); for (let i = 0; i < 46; i++) { c.strokeStyle = `rgba(50,24,8,${0.06 + r() * 0.2})`; c.lineWidth = 0.6 + r() * 1.6; const Y = y + r() * 51; c.beginPath(); c.moveTo(0, Y); c.bezierCurveTo(80, Y + r() * 8 - 4, 170, Y + r() * 8 - 4, 256, Y); c.stroke() } c.fillStyle = 'rgba(22,9,2,.85)'; c.fillRect(0, y, 256, 3.5); for (const x of [14, 242]) { c.beginPath(); c.arc(x, y + 26, 3.2, 0, 7); c.fill() } } })
  const mBois = new THREE.MeshStandardMaterial({ map: texBois, roughness: 0.82 }), mCadre = new THREE.MeshStandardMaterial({ map: texBois, color: 0xc79a6e, roughness: 0.8 })
  const poutre = (x, y, z, l, h, p) => new THREE.BoxGeometry(l, h, p).translate(x, y, z), k = 0.46, e = 0.11, bords = []
  for (const a of [-k, k]) for (const b of [-k, k]) bords.push(poutre(a, b, 0, e, e, 1.03), poutre(a, 0, b, e, 1.03, e), poutre(0, a, b, 1.03, e, e))
  for (let i = 0; i < 4; i++) bords.push(new THREE.BoxGeometry(0.09, 1.16, 0.05).rotateZ(0.785).translate(0, 0, 0.485).rotateY(i * Math.PI / 2))
  const gC = new THREE.BoxGeometry(0.95, 0.95, 0.95), gB = mergeGeometries(bords)
  const quartier = new THREE.SphereGeometry(1.25, 24, 10, 0, 6.2832, 0, 1.25).scale(1, 0.75, 1), mPara = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8, map: toile(256, 16, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f4ead8' : '#e8531a'; c.fillRect(i * 32, 0, 32, 16) } }) })
  const gFils = fus(Array.from({ length: 8 }, (_, i) => barre([(i % 4 < 2 ? 1 : -1) * 0.45, 0.5, (i % 2 ? 1 : -1) * 0.45], [Math.cos(i * 0.785) * 1.18, 2.35, Math.sin(i * 0.785) * 1.18], 0.012, 0.012, 4)))
  const rien = new THREE.Matrix4().makeScale(0, 0, 0)
  // Une réserve d'éclats : ils volent, tournent, rebondissent puis disparaissent.
  const reserves = [], reserve = (geo, mat, nb) => {
    const im = new THREE.InstancedMesh(geo, enSerie(mat), nb), l = Array.from({ length: nb }, () => ({ vie: -2 })); let k = 0; im.castShadow = true; im.frustumCulled = false; for (let i = 0; i < nb; i++) im.setMatrixAt(i, rien); scene.add(im)
    const r = { jeter(g, v, combien, force = 7, rebond = 0.35, taille = 1) { for (let i = 0; i < combien; i++) { const p = l[k], h = () => Math.random() - 0.5; k = (k + 1) % nb; Object.assign(p, { x: g.x + h() * 0.8, y: g.y + h() * 0.8, z: g.z + h() * 0.8, vx: v.x * (0.4 + Math.random() * 0.8) + h() * force, vy: 2 + Math.random() * force, vz: v.z * (0.4 + Math.random() * 0.8) + h() * force, a: h() * 6, b: h() * 6, va: h() * 18, vb: h() * 18, vie: 2.6, t: taille * (0.7 + Math.random() * 0.6), rebond }) } },
      maj(dt) {
        let bouge = false
        for (let i = 0; i < nb; i++) { const p = l[i]; if (p.vie <= 0) { if (p.vie > -1) { im.setMatrixAt(i, rien); p.vie = -2; bouge = true } continue }
          bouge = true; p.vie -= dt; p.vy -= 13 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.va * dt; p.b += p.vb * dt
          const s = M.hauteur(p.x, p.z) + 0.06; if (p.y < s) { p.y = s; p.vy *= -p.rebond; p.vx *= 0.7; p.vz *= 0.7; p.va *= 0.5; p.vb *= 0.5 }
          place.position.set(p.x, p.y, p.z); place.rotation.set(p.a, p.b, 0); place.scale.setScalar(p.t * Math.min(1, p.vie * 2.5)); place.updateMatrix(); im.setMatrixAt(i, place.matrix) }
        if (bouge) im.instanceMatrix.needsUpdate = true
      } }
    reserves.push(r); return r
  }
  const tour = (l) => new THREE.LatheGeometry(l.map(([X, Y]) => new THREE.Vector2(X, Y)), 20)
  const rayures = (n, A, B) => toile(256, 64, (c) => { for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? B : A; c.beginPath(); c.moveTo(i * 256 / n, 64); c.lineTo((i + 1) * 256 / n, 64); c.lineTo((i + 1.6) * 256 / n, 0); c.lineTo((i + 0.6) * 256 / n, 0); c.fill() } })
  const mCone = new THREE.MeshStandardMaterial({ roughness: 0.55, map: toile(8, 128, (c) => { c.fillStyle = '#ff5a10'; c.fillRect(0, 0, 8, 128); c.fillStyle = '#fff'; c.fillRect(0, 40, 8, 26); c.fillRect(0, 82, 8, 14) }) }), mBarr = new THREE.MeshStandardMaterial({ map: rayures(8, '#e0301c', '#f6f0e4'), roughness: 0.6 })
  const mPast = new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6, map: toile(256, 64, (c) => { c.fillStyle = '#2f7d2c'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#123f16'; for (let i = 0; i < 10; i++) { c.beginPath(); for (let y = 0; y <= 64; y += 8) c.lineTo(i * 25.6 + Math.sin(y * 0.4 + i) * 3, y); for (let y = 64; y >= 0; y -= 8) c.lineTo(i * 25.6 + 10 + Math.sin(y * 0.5 + i) * 3, y); c.fill() } }) })
  const mChair = std(0xe8283a, 0.4), mTerre = std(0xb5532a, 0.75), mFrise = std(0xf0dcb8, 0.8), mRouge = std(0xc81e14, 0.45, 0.2), mTole = std(0xa8180f, 0.5, 0.3, { side: THREE.DoubleSide }), mDanger = brille(3.4, 1.7, 0.1)
  const gCone = fus([tour([[0.2, 0.04], [0.03, 0.72], [0.001, 0.72]])]), gPneu = new THREE.TorusGeometry(0.34, 0.15, 10, 22).rotateX(Math.PI / 2), gFut = tour([[0.001, 0], [0.31, 0], [0.32, 0.03], [0.3, 0.05], [0.3, 0.3], [0.325, 0.32], [0.3, 0.34], [0.3, 0.6], [0.325, 0.62], [0.3, 0.64], [0.3, 0.88], [0.32, 0.92], [0.001, 0.9]])
  // Chaque genre : ses morceaux quand il est entier, ce qui vole quand il casse, son bruit, ses points.
  const R = { planche: reserve(new THREE.BoxGeometry(0.62, 0.05, 0.17), mBois, 160), lame: reserve(new THREE.BoxGeometry(0.75, 0.2, 0.05), mBarr, 40), pneu: reserve(gPneu, MAT.pneu, 48), cone: reserve(gCone, mCone, 40), tole: reserve(new THREE.CylinderGeometry(0.3, 0.3, 0.4, 8, 1, true, 0, 1.5), mTole, 60), ecorce: reserve(new THREE.SphereGeometry(0.33, 10, 8, 0, 1.4, 0.3, 1.2), mPast, 60), chair: reserve(new THREE.IcosahedronGeometry(0.1, 0), mChair, 90), tesson: reserve(new THREE.CylinderGeometry(0.28, 0.24, 0.26, 6, 1, true, 0, 1.1), Object.assign(mTerre.clone(), { side: THREE.DoubleSide }), 90) }
  const GENRES = {
    cone: { corps: [[gCone, mCone], [boite(0, 0.025, 0, 0.5, 0.05, 0.5), MAT.pneu]], casse: (g, v) => R.cone.jeter(g, v, 1, 9, 0.5), son: 'mou', pts: 20 },
    pneus: { corps: [[fus([0.15, 0.45, 0.75].map((y, i) => gPneu.clone().translate(i * 0.03, y, -i * 0.02))), MAT.pneu]], casse: (g, v) => R.pneu.jeter(g, v, 3, 8, 0.7), son: 'mou', pts: 40 },
    bidon: { corps: [[gFut, mRouge], [new THREE.CylinderGeometry(0.306, 0.306, 0.12, 32, 1, true).translate(0, 0.47, 0), mDanger]], casse: (g, v) => R.tole.jeter(g, v, 7, 15, 0.4), son: 'tole', pts: 120, explose: true },
    pasteque: { corps: [[new THREE.SphereGeometry(0.4, 20, 14).scale(1, 0.88, 1.15).translate(0, 0.35, 0), mPast]], casse: (g, v) => { R.ecorce.jeter(g, v, 5, 7); R.chair.jeter(g, v, 8, 8, 0.2); for (let i = 0; i < 12; i++) decor.souffler(g.x, g.y, g.z, v.x * 0.4 + Math.random() * 8 - 4, Math.random() * 5, v.z * 0.4 + Math.random() * 8 - 4, 'pulpe', 0.3, 0.5) }, son: 'mou', pts: 30 },
    barriere: { corps: [[fus([boite(0, 0.92, 0, 1.9, 0.22, 0.05), boite(0, 0.55, 0, 1.9, 0.22, 0.05)]), mBarr], [fus([-0.75, 0.75].flatMap((k) => [barre([k, 0, -0.32], [k, 1.05, 0], 0.035), barre([k, 0, 0.32], [k, 1.05, 0], 0.035)])), mCadre]], casse: (g, v) => { R.lame.jeter(g, v, 4, 7); R.planche.jeter(g, v, 4, 7) }, son: 'bois', pts: 50 },
    jarre: { corps: [[tour([[0.001, 0], [0.18, 0], [0.34, 0.22], [0.38, 0.45], [0.27, 0.72], [0.17, 0.82], [0.22, 0.92], [0.19, 0.92], [0.13, 0.82], [0.001, 0.7]]), mTerre], [new THREE.CylinderGeometry(0.385, 0.37, 0.08, 32, 1, true).translate(0, 0.44, 0), mFrise]], casse: (g, v) => R.tesson.jeter(g, v, 9, 7, 0.3), son: 'terre', pts: 40 },
    caisse: { corps: [[gC, mBois], [gB, mCadre]], casse: (g, v) => R.planche.jeter(g, v, 16, 8), son: 'bois', pts: 60 }
  }
  // Tout est dessiné en série ; chaque objet garde son état ici.
  const caisses = M.CAISSES.map((c) => ({ c, taille: 1, chute: 0, swing: 0, retour: 0, absent: false }))
  for (const [nom, G] of Object.entries(GENRES)) {
    const l = caisses.filter((g) => g.c.genre === nom), bois = nom === 'caisse'; l.forEach((g, i) => { g.rang = i; g.G = G })
    G.semis = new Semis(scene, G.corps, bois ? [[gC, mBois]] : null, l, (o, g) => { o.position.set(g.c.x, g.c.y + (bois ? g.c.t / 2 : 0) + g.chute, g.c.z); o.rotation.set(0, g.c.rot, g.swing); o.scale.setScalar(Math.max(0.01, g.taille) * (bois ? g.c.t : 1)) }, { proche: 40, portee: bois ? 300 : 190 })
  }
  const paras = caisses.filter((g) => g.c.genre === 'caisse').map((g) => ({ g, absent: true }))
  const toiles = new Semis(scene, [[quartier.translate(0, 2.1, 0), mPara], [gFils, mCadre]], null, paras, (o, { g }) => { o.position.set(g.c.x, g.c.y + g.c.t / 2 + g.chute, g.c.z); o.rotation.set(0, g.c.rot, g.swing); o.scale.setScalar(g.c.t) }, { proche: 80 })
  const poser = (g) => { g.G.semis.placer(g.rang); if (g.c.genre === 'caisse') { paras[g.rang].absent = g.absent || g.chute <= 0; toiles.placer(g.rang) } }

  let phase = 0; const o = {}
  return {
    casser(n, v) { // vole en éclats dans le sens du choc ; renvoie le genre cassé
      const g = caisses[n]; if (!g || g.absent) return null
      g.absent = true; g.retour = performance.now() + 25000; const { c } = g, p = { x: c.x, y: c.y + (c.genre === 'caisse' ? c.t / 2 + g.chute : 0.4), z: c.z }; poser(g); g.G.casse(p, v)
      for (let i = 0; i < 10; i++) decor.souffler(p.x, p.y, p.z, v.x * 0.3 + Math.random() * 4 - 2, Math.random() * 3, v.z * 0.3 + Math.random() * 4 - 2, 'poussiere', 0.7, 0.9)
      return g.G
    },
    entiere: (n) => !caisses[n].absent && caisses[n].chute <= 0,
    remettre() { for (const g of caisses) { Object.assign(g, { absent: false, taille: 1, chute: 0, swing: 0, retour: 0 }); poser(g) } },
    maj(dt, temps, oeil) {
      vent.value += dt
      for (const h of herbes) h.visible = h.boundingSphere.center.distanceTo(oeil) < 230
      autos.forEach((g, i) => {
        M.placeVoiture(M.VOITURES[i], temps, o); g.position.set(o.x, o.y, o.z); const av = M.hauteur(o.x + o.dx * 1.3, o.z + o.dz * 1.3), ar = M.hauteur(o.x - o.dx * 1.3, o.z - o.dz * 1.3)
        g.rotation.set(-Math.atan2(av - ar, 2.6), Math.atan2(o.dx, o.dz), Math.sin(temps * 5 + i) * 0.008, 'YXZ'); for (const r of g.roues) r.rotation.x = temps * 13 / 0.36
      })
      const t = performance.now(); phase += dt
      for (const g of caisses) { // une caisse cassée revient en parachute, le reste repousse sur place
        if (g.absent) { if (t < g.retour) continue; g.absent = false; if (g.c.genre === 'caisse') g.chute = 24; else g.taille = 0 } else if (g.taille >= 1 && g.chute <= 0) continue
        g.taille = Math.min(1, g.taille + dt * 2); g.chute = Math.max(0, g.chute - dt * 5); g.swing = g.chute > 0 ? Math.sin(phase * 2 + g.rang) * 0.14 : 0; poser(g)
      }
      for (const r of reserves) r.maj(dt)
    }
  }
}
