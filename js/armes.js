// Les pouvoirs à ramasser (nitro, ×2, armes), les armes sur les motos, les balles, les roquettes et les explosions.
import * as THREE from '../vendor/three.module.js'
import * as M from './monde.js'
import { enSerie } from './semis.js'
import { guider } from './physique.js'
import { toile } from './rendu.js'
import { fus, barre, boule, boite, std, MAT } from './avatar.js'

export const POUVOIRS = {
  nitro: { nom: 'Nitro', couleur: '#49a5ff' },
  x2: { nom: '×2', couleur: '#ff4fa8' },
  mystere: { nom: '?', couleur: '#ffffff' },
  // genre : arme posée sur la moto. vise : montre le viseur. poids : chances quand on est premier, puis dernier.
  mitrailleuse: { nom: 'Mitrailleuse', couleur: '#ffc232', genre: 0, balles: 100, vise: true, effet: '100 balles, maintiens @ pour tirer', poids: [3, 3] },
  roquette: { nom: 'Lance-roquettes', couleur: '#ff5a3c', genre: 1, balles: 1, vise: true, effet: 'garde un rival dans le viseur : verrouillé, @ pour tirer', poids: [3, 4] },
  chercheuse: { nom: 'Tête chercheuse', couleur: '#ff4030', balles: 1, effet: '@ : elle suit le rival le plus proche', poids: [2, 4], rivaux: true },
  premier: { nom: 'Chasse au premier', couleur: '#ffc232', balles: 1, effet: '@ : le missile fonce sur le meilleur score', poids: [0, 3], rivaux: true },
  banane: { nom: 'Bananes', couleur: '#ffd93a', balles: 3, effet: '@ pour en lâcher une derrière toi', poids: [5, 2], rivaux: true },
  bombe: { nom: 'Bombe', couleur: '#ff8a2a', balles: 2, vise: true, effet: '@ pour la lancer, énorme explosion', poids: [3, 3] },
  etoile: { nom: 'Étoile', couleur: '#ffe04a', balles: 1, effet: '@ : 8 s invincible, tu renverses tout le monde', poids: [1, 4] },
  foudre: { nom: 'Foudre', couleur: '#ffe94a', balles: 1, effet: '@ : ralentit tous les autres pendant 5 s', poids: [0, 2], rivaux: true },
  turbo3: { nom: 'Triple turbo', couleur: '#49a5ff', balles: 3, effet: '@ pour chaque coup d’accélérateur', poids: [3, 4] },
  bouclier: { nom: 'Bouclier', couleur: '#38d0e8', balles: 1, effet: '@ : encaisse le prochain coup à ta place', poids: [4, 2] },
  encre: { nom: 'Encre', couleur: '#a884ff', balles: 1, effet: '@ : éclabousse l’écran des autres', poids: [2, 3], rivaux: true },
  ressort: { nom: 'Super ressort', couleur: '#5be07a', balles: 2, effet: '@ pour bondir très haut et placer des figures', poids: [4, 4] }
}
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), V = () => new THREE.Vector3()
const VITESSE = 65, GUIDEE = 50
export const BOUM = [0, 4.5, 5, 7, 9] // portée des explosions : roquette, chercheuse, chasse au premier, bombe

export function creerArmes(scene, decor) {
  const { halo, souffler } = decor
  const net = (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m }
  const cyl = (r, l, x, y, z, r2 = r) => new THREE.CylinderGeometry(r2, r, l, 24).rotateX(Math.PI / 2).translate(x, y, z) // couché vers l'avant (+Z)
  const vif = (c, f = 1.2) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.3, emissive: c, emissiveIntensity: f })

  // ---- modèles, canon vers +Z
  const kaki = std(0x4d5a34, 0.6), G = {
    mitCanon: fus(Array.from({ length: 6 }, (_, i) => cyl(0.02, 0.62, Math.cos(i * 1.047) * 0.055, Math.sin(i * 1.047) * 0.055, 0.42)).concat([cyl(0.088, 0.04, 0, 0, 0.7), cyl(0.088, 0.04, 0, 0, 0.36)])),
    mitCorps: fus([cyl(0.1, 0.34, 0, 0, -0.03), boite(0, -0.02, -0.26, 0.15, 0.17, 0.2), barre([0, 0.08, -0.2], [0, 0.17, -0.02], 0.018), barre([0, -0.1, -0.1], [0, -0.24, -0.14], 0.026)]),
    mitChargeur: fus([boite(0.15, -0.09, -0.03, 0.15, 0.19, 0.24)]),
    tube: fus([cyl(0.1, 0.95, 0, 0, 0.1), cyl(0.1, 0.12, 0, 0, 0.62, 0.135), cyl(0.15, 0.14, 0, 0, -0.43, 0.1), barre([0, -0.08, 0.05], [0, -0.26, 0.02], 0.026)]),
    viseur: fus([boite(0.09, 0.14, 0.12, 0.05, 0.08, 0.16), cyl(0.108, 0.03, 0, 0, 0.35), cyl(0.108, 0.03, 0, 0, -0.15)]),
    ogive: fus([cyl(0.072, 0.2, 0, 0, 0.72, 0.004), cyl(0.072, 0.08, 0, 0, 0.58)]),
    fusee: fus([cyl(0.075, 0.42, 0, 0, 0), ...[0, 1].map((i) => boite(0, 0, -0.18, i ? 0.3 : 0.015, i ? 0.015 : 0.3, 0.13))])
  }
  const modele = (genre) => {
    const g = new THREE.Group()
    if (genre === 0) { net(G.mitCorps, MAT.moteur, g); g.canon = net(G.mitCanon, MAT.acier, g); net(G.mitChargeur, kaki, g) }
    else { net(G.tube, kaki, g); net(G.viseur, MAT.noir, g); g.ogive = net(G.ogive, vif(0xff3a18, 0.5), g) }
    return g
  }

  // ---- objets : ils flottent, brillent et tournent dans le sens des aiguilles d'une montre
  const face = toile(256, 256, (c) => {
    c.fillStyle = '#2a0719'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#ff4fa8'; c.lineWidth = 16; c.beginPath(); c.arc(128, 128, 114, 0, 7); c.stroke()
    c.font = '900 158px Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ff2f98'; c.shadowBlur = 26; c.fillStyle = '#ff6fba'; for (let i = 0; i < 3; i++) c.fillText('×2', 128, 138)
  })
  const rose = new THREE.MeshStandardMaterial({ map: face, roughness: 0.4, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: 1.9 }), bord = vif(0xff3f9f, 1.8), bleu = vif(0x1670e0, 1.3)
  const gDisque = new THREE.CylinderGeometry(0.66, 0.66, 0.14, 48).rotateY(Math.PI / 2).rotateX(Math.PI / 2)
  const gBouteilles = fus([-0.26, 0.26].map((x) => new THREE.LatheGeometry([[0, -0.62], [0.2, -0.6], [0.24, -0.5], [0.24, 0.25], [0.2, 0.4], [0.09, 0.5], [0.09, 0.58]].map((p) => new THREE.Vector2(...p)), 28).translate(x, 0, 0)))
  const gValves = fus([-0.26, 0.26].flatMap((x) => [new THREE.CylinderGeometry(0.075, 0.075, 0.16, 16).translate(x, 0.64, 0), new THREE.TorusGeometry(0.13, 0.025, 8, 24).rotateX(Math.PI / 2).translate(x, 0.74, 0)]))
  const gAnneau = new THREE.RingGeometry(0.85, 1.02, 48), n = V()
  // la boîte « ? » : un cube de verre qui change de couleur
  const faceQ = toile(256, 256, (c) => { const g = c.createLinearGradient(0, 0, 256, 256); ['#ff5aa8', '#ffb43a', '#fff04a', '#4ae27c', '#49b8ff', '#b06aff'].forEach((x, i) => g.addColorStop(i / 5, x)); c.fillStyle = g; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#fff'; c.lineWidth = 18; c.strokeRect(9, 9, 238, 238); c.font = '900 200px Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 16; c.strokeStyle = 'rgba(40,16,60,.85)'; c.strokeText('?', 128, 142); c.fillStyle = '#fff'; c.fillText('?', 128, 142) })
  const verreQ = new THREE.MeshStandardMaterial({ map: faceQ, roughness: 0.15, emissive: 0xffffff, emissiveMap: faceQ, emissiveIntensity: 0.75 }), gCube = new THREE.BoxGeometry(1.15, 1.15, 1.15)
  // Une série par sorte d'objet : tous les objets d'une sorte tiennent en un ou deux dessins.
  const pose = new THREE.Object3D(), rien = new THREE.Matrix4().makeScale(0, 0, 0), grand = new THREE.Matrix4().compose(new THREE.Vector3(0, 0, -0.25), new THREE.Quaternion().setFromAxisAngle(X, -0.25), new THREE.Vector3(1.75, 1.75, 1.75)), enGrand = (g) => g.clone().applyMatrix4(grand)
  const serie = (parties, rx = 0, rz = 0) => ({ rx, rz, n: 0, im: parties.map(([g, m]) => { const im = new THREE.InstancedMesh(g, enSerie(m), M.OBJETS.length); im.frustumCulled = false; im.count = 0; scene.add(im); return im }) })
  const SERIES = {
    mystere: serie([[gCube, verreQ]], 0.16), x2: serie([[gDisque, [bord, rose, rose]]]), nitro: serie([[gBouteilles, bleu], [gValves, MAT.acier]], 0, 0.2),
    mitrailleuse: serie([[enGrand(G.mitCorps), MAT.moteur], [enGrand(G.mitCanon), MAT.acier], [enGrand(G.mitChargeur), kaki]]), roquette: serie([[enGrand(G.tube), kaki], [enGrand(G.viseur), MAT.noir], [enGrand(G.ogive), vif(0xff3a18, 0.5)]])
  }
  const cube = SERIES.mystere.im[0].material
  const anneaux = new THREE.InstancedMesh(gAnneau, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), M.OBJETS.length); anneaux.frustumCulled = false; anneaux.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(anneaux)
  // Lueurs et colonnes de lumière : des rectangles tournés vers la caméra, en un seul dessin.
  const NL = M.OBJETS.length * 2, gL = new THREE.InstancedBufferGeometry(), lOu = new THREE.InstancedBufferAttribute(new Float32Array(NL * 3), 3), lCol = new THREE.InstancedBufferAttribute(new Float32Array(NL * 3), 3), lDim = new THREE.InstancedBufferAttribute(new Float32Array(NL * 2), 2)
  { const c = new THREE.PlaneGeometry(1, 1); gL.index = c.index; gL.setAttribute('position', c.attributes.position); gL.setAttribute('uv', c.attributes.uv); gL.setAttribute('ou', lOu); gL.setAttribute('col', lCol); gL.setAttribute('dim', lDim) }
  const lueurs = new THREE.Mesh(gL, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec3 ou, col; attribute vec2 dim; varying vec3 c; varying vec2 u; void main(){ c = col; u = uv * 2.0 - 1.0; if (dim.y > 9.0) { vec3 d = cameraPosition - ou; vec3 r = normalize(vec3(d.z, 0.0, -d.x)); gl_Position = projectionMatrix * viewMatrix * vec4(ou + r * position.x * dim.x + vec3(0.0, position.y * dim.y, 0.0), 1.0); } else { vec4 p = viewMatrix * vec4(ou, 1.0); p.xy += position.xy * dim; gl_Position = projectionMatrix * p; } }',
    fragmentShader: 'varying vec3 c; varying vec2 u; void main(){ float r = max(0.0, 1.0 - length(u)); gl_FragColor = vec4(c, r * r * 0.7 + r * 0.25); }' })); lueurs.frustumCulled = false; lueurs.renderOrder = 2; scene.add(lueurs)
  const objets = M.OBJETS.map((o) => {
    const g = { type: o.type, serie: SERIES[o.type], couleur: new THREE.Color(POUVOIRS[o.type].couleur), position: V(), sol: V(), pente: new THREE.Quaternion(), apparu: 1, present: true, visible: true }
    g.poser = (l) => { g.position.set(l.x, l.y, l.z); M.normale(l.x, l.z, n); g.pente.setFromUnitVectors(Z, n); g.sol.set(l.x, M.hauteur(l.x, l.z), l.z).addScaledVector(n, 0.07); g.apparu = 0 }; g.poser(o); g.apparu = 1; return g
  })
  const teinte = new THREE.Color()
  function dessinerObjets(dt, temps, oeil) {
    for (const s of Object.values(SERIES)) s.n = 0
    let na = 0, nl = 0
    const lueur = (p, y, l, h, c, f) => { lOu.setXYZ(nl, p.x, p.y + y, p.z); lCol.setXYZ(nl, c.r * f, c.g * f, c.b * f); lDim.setXY(nl++, l, h) }
    objets.forEach((g, i) => {
      g.visible = g.present && g.position.distanceToSquared(oeil) < 230 ** 2; if (!g.visible) return
      g.apparu = Math.min(1, g.apparu + dt * 2.5); const t = g.apparu * (1 + Math.sin(g.apparu * 3.14) * 0.35), s = g.serie
      pose.position.copy(g.position); pose.position.y += Math.sin(temps * 1.8 + i) * 0.13; pose.rotation.set(s.rx, -temps * 1.6 - i, s.rz); pose.scale.setScalar(t); pose.updateMatrix(); for (const im of s.im) im.setMatrixAt(s.n, pose.matrix); s.n++
      pose.position.copy(g.sol); pose.quaternion.copy(g.pente); pose.updateMatrix(); anneaux.setMatrixAt(na, pose.matrix); anneaux.setColorAt(na++, teinte.copy(g.couleur).multiplyScalar(2.2))
      if (g.type === 'mystere') lueur(g.position, 0, 2.6 * t, 2.6 * t, teinte.setHSL((temps * 0.3 + i * 0.13) % 1, 1, 0.6), 0.5); else { lueur(g.position, 0, 3.4 * t, 3.4 * t, g.couleur, 0.5); lueur(g.position, 12, 1.3, 46, g.couleur, 0.24) }
    })
    for (const s of Object.values(SERIES)) for (const im of s.im) { im.count = s.n; im.visible = s.n > 0; im.instanceMatrix.needsUpdate = true }
    anneaux.count = na; anneaux.instanceMatrix.needsUpdate = anneaux.instanceColor.needsUpdate = true; anneaux.material.opacity = 0.65 + Math.sin(temps * 3) * 0.25
    gL.instanceCount = nl; lOu.needsUpdate = lCol.needsUpdate = lDim.needsUpdate = true
  }

  // ---- traits des balles
  const NB = 60, gTrait = new THREE.CylinderGeometry(0.018, 0.018, 1, 6).rotateX(Math.PI / 2), traits = new THREE.InstancedMesh(gTrait, new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 8, 2) }), NB), vies = new Float32Array(NB)
  traits.frustumCulled = false; for (let i = 0; i < NB; i++) traits.setMatrixAt(i, rien); scene.add(traits); let iT = 0
  const etinceler = (p, nb, f, genre = 'etincelle', t = 0.1, vie = 0.35) => { for (let i = 0; i < nb; i++) souffler(p.x, p.y, p.z, (Math.random() - 0.5) * f, Math.random() * f * 0.6, (Math.random() - 0.5) * f, genre, t * (0.6 + Math.random()), vie * (0.6 + Math.random() * 0.8)) }

  // ---- bananes, bombes, auras
  const jaune = std(0xffd21f, 0.5), brun = std(0x5a3c10, 0.8), noirB = new THREE.MeshPhysicalMaterial({ color: 0x15171d, roughness: 0.25, clearcoat: 1 })
  const gBanane = fus([0, 1, 2, 3].map((i) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.5, 0], [0.1, 0.4, 0], [0.32, 0.2, 0], [0.52, 0.03, 0]].map((p) => new THREE.Vector3(...p))), 14, 0.075, 10).rotateY(i * 1.57))), gQueue = fus([barre([0, 0.45, 0], [0.02, 0.66, 0], 0.07, 0.045)])
  const gBombe = fus([new THREE.SphereGeometry(0.34, 32, 20), new THREE.CylinderGeometry(0.1, 0.12, 0.12, 20).translate(0, 0.35, 0)]), meche = fus([barre([0, 0.4, 0], [0.08, 0.6, 0], 0.02)])
  const verreB = new THREE.MeshPhysicalMaterial({ color: 0x38d0e8, emissive: 0x18a0c8, emissiveIntensity: 0.9, transparent: true, opacity: 0.09, roughness: 0.05, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide }), gSphere = new THREE.IcosahedronGeometry(1.45, 2), auras = new Map(), pieges = new Map()
  const ogiveR = vif(0xff3a18, 0.5), ogiveB = vif(0x2f8cff, 0.5)
  const ARC = ['rose', 'jaune', 'vert', 'bleu', 'feu']
  const roquettes = [], flashs = [], portees = new Map(), d = V()
  const eclair = (p, t, vie) => { const h = halo(p.x, p.y, p.z, t, 0xffa040, 1); h.t0 = t; h.vie = h.max = vie; flashs.push(h) }
  const boum = (r) => {
    scene.remove(r.m); eclair(r.p, BOUM[r.g] * 2.2, 0.4)
    etinceler(r.p, 34, 15, 'feu', 1.3, 0.5); etinceler(r.p, 30, 22, 'etincelle', 0.16, 0.9); etinceler(r.p, 22, 9, 'poussiere', 1.7, 1.6)
  }
  return {
    objets, eclair, etinceler, pieges,
    exploserA: (p) => boum({ m: new THREE.Group(), p, g: 1 }),
    prendre(n) { const g = objets[n]; if (!g.present) return; g.present = g.visible = false; etinceler(g.position, 14, 7, 'etincelle', 0.12, 0.5); if (g.type === 'mystere') for (const a of ARC) etinceler(g.position, 5, 8, a, 0.3, 0.6) },
    remettre(n, lieu) { const g = objets[n]; g.present = true; g.poser(lieu) },
    pieger(n, par, p) { const m = new THREE.Group(); net(gBanane, jaune, m); net(gQueue, brun, m); m.position.copy(p); m.rotation.y = n; scene.add(m); pieges.set(n, { m, p: p.clone(), par, vie: 60 }) },
    depieger(n) { const p = pieges.get(n); if (!p) return; scene.remove(p.m); pieges.delete(n); etinceler(p.p, 10, 6, 'jaune', 0.2, 0.4) },
    aura(cle, avatar, y, p) { // y : 1 étoile, 2 bouclier, 4 foudroyé
      let a = auras.get(cle); if (!a) { a = new THREE.Mesh(gSphere, verreB); scene.add(a); auras.set(cle, a) }
      a.visible = !!(y & 2) && avatar.racine.visible; a.position.copy(p); a.rotation.y += 0.02; if (!avatar.racine.visible) return
      if (y & 1) for (let i = 0; i < 1; i++) { const b = Math.random() * 6.28; souffler(p.x + Math.cos(b), p.y + Math.random() * 1.8 - 0.7, p.z + Math.sin(b), 0, 1.5, 0, ARC[Math.floor(Math.random() * 5)], 0.3, 0.6) }
      if (y & 4 && Math.random() < 0.4) etinceler(p, 2, 5, 'bleu', 0.16, 0.3)
    },
    porter(cle, avatar, genre) { // genre : -1 rien, 0 mitrailleuse, 1 lance-roquettes ; fixée à droite du guidon
      let p = portees.get(cle)
      if (p && p.genre !== genre) { scene.remove(p.m); portees.delete(cle); p = null }
      if (genre < 0) return
      if (!p) { p = { genre, m: modele(genre), tour: 0 }; portees.set(cle, p); scene.add(p.m) }
      p.m.visible = avatar.racine.visible; p.m.position.set(-0.36, 1.1, 0.38).applyMatrix4(avatar.moto.matrixWorld); avatar.moto.getWorldQuaternion(p.m.quaternion)
      if (p.m.canon) { p.tour *= 0.94; p.m.canon.rotation.z += p.tour }
    },
    retirer(cle) { this.porter(cle, null, -1); const a = auras.get(cle); if (a) { scene.remove(a); auras.delete(cle) } },
    bouche: (moto) => V().set(-0.36, 1.1, 1.15).applyMatrix4(moto.matrixWorld),
    balle(cle, de, vers, touche) {
      const l = d.copy(vers).sub(de).length(); if (l < 0.1) return
      pose.position.copy(de).lerp(vers, 0.5); pose.quaternion.setFromUnitVectors(Z, d.divideScalar(l)); pose.scale.set(1, 1, l); pose.updateMatrix(); traits.setMatrixAt(iT, pose.matrix); traits.instanceMatrix.needsUpdate = true; vies[iT] = 0.05; iT = (iT + 1) % NB
      eclair(de, 1.1, 0.05); etinceler(vers, touche ? 9 : 4, touche ? 7 : 4); if (!touche) etinceler(vers, 2, 2, 'poussiere', 0.4, 0.6)
      const p = portees.get(cle); if (p) p.tour = 0.6
    },
    // g : 1 roquette, 2 tête chercheuse, 3 chasse au premier, 4 bombe (retombe)
    roquette(par, p, dir, g = 1, cible = '') {
      const m = new THREE.Group(); if (g === 4) { net(gBombe, noirB, m); net(meche, brun, m) } else { net(G.fusee, kaki, m); const o = net(G.ogive, g === 3 ? ogiveB : ogiveR, m); o.position.z = -0.33; if (g > 1) m.scale.setScalar(1.5) }
      m.quaternion.setFromUnitVectors(Z, dir); m.position.copy(p); scene.add(m)
      roquettes.push({ par, m, g, cible, p: p.clone(), v: dir.clone().multiplyScalar(g === 4 ? 1 : g === 1 ? (cible ? GUIDEE : VITESSE) : 42), vie: g === 1 ? 5 : g === 4 ? 4 : 9 }); eclair(p, 2.6, 0.12); etinceler(p, 8, 4, 'poussiere', 0.7, 0.8)
    },
    menace(id) { let l = null; for (const r of roquettes) if (r.cible === id && r.par !== id && (!l || r.d < l.d)) l = r; return l }, // le missile qui nous suit
    // Montre une fois chaque modèle à la carte graphique : pas d'à-coup la première fois qu'il sert en jeu.
    prechauffer(compiler) { const g = new THREE.Group(); for (const m of [modele(0), modele(1)]) g.add(m); for (const [x, m] of [[gBanane, jaune], [gQueue, brun], [gBombe, noirB], [G.fusee, kaki], [G.ogive, ogiveR], [G.ogive, ogiveB], [gSphere, verreB]]) net(x, m, g); eclair(V(), 1, 0.01); g.traverse((o) => { o.frustumCulled = false }); scene.add(g); compiler(); scene.remove(g) },
    vider() { for (const r of roquettes) scene.remove(r.m); roquettes.length = 0; for (const n of [...pieges.keys()]) this.depieger(n); for (const c of [...portees.keys()]) this.retirer(c) },
    maj(dt, temps, cibles, exploser, oeil) {
      cube.emissiveIntensity = 0.7 + Math.sin(temps * 5) * 0.2; dessinerObjets(dt, temps, oeil)
      for (const [n, p] of pieges) if ((p.vie -= dt) <= 0) this.depieger(n)
      for (let i = 0; i < NB; i++) if (vies[i] > 0 && (vies[i] -= dt) <= 0) { traits.setMatrixAt(i, rien); traits.instanceMatrix.needsUpdate = true }
      for (let i = flashs.length - 1; i >= 0; i--) { const h = flashs[i]; h.vie -= dt; if (h.vie <= 0) { scene.remove(h); h.material.dispose(); flashs.splice(i, 1) } else { h.material.opacity = h.vie / h.max; h.scale.setScalar(h.t0 * (1.4 - 0.4 * h.vie / h.max)) } }
      for (let i = roquettes.length - 1; i >= 0; i--) {
        const r = roquettes[i], pas = Math.ceil(dt / 0.012); r.vie -= dt; let fin = r.vie <= 0
        const but = r.cible && r.g !== 4 && cibles.find((c) => c.id === r.cible)
        if (but && r.g === 3) { // la chasse au premier passe par le haut
          const l = d.copy(but.p).sub(r.p).length(); d.y += Math.min(30, Math.max(0, l - 12) * 0.8)
          r.v.lerp(d.normalize().multiplyScalar(58), 1 - Math.exp(-(l < 20 ? 9 : 4) * dt))
        } else if (but && r.g === 2) { guider(r.v, r.p, but.p, 3.2, dt); r.v.setLength(46) }
        else if (but) { if (guider(r.v, r.p, but.p, 1.1, dt) > 1.3) r.cible = '' } // dépassée : elle ne fait pas demi-tour
        else if (r.g === 4) r.v.y -= 16 * dt
        for (let k = 0; k < pas && !fin; k++) { r.p.addScaledVector(r.v, dt / pas); const sol = M.hauteur(r.p.x, r.p.z); if (but && (r.g !== 1 || r.p.y > sol - 0.5)) r.p.y = Math.max(r.p.y, sol + 0.7); fin = r.p.y < sol + 0.1 || ((!but || r.g === 1) && !!M.obstacleProche(r.p.x, r.p.y, r.p.z, 0.1)) || cibles.some((c) => c.id !== r.par && c.p.distanceTo(r.p) < 1.6) }
        r.d = but ? r.p.distanceTo(but.p) : 1e9; r.dir ??= V(); r.dir.copy(r.v).normalize(); r.m.position.copy(r.p); r.m.quaternion.setFromUnitVectors(Z, r.dir); if (r.g === 4) r.m.rotateX(temps * 6)
        if (r.g === 4) souffler(r.p.x, r.p.y + 0.4, r.p.z, 0, 2, 0, 'etincelle', 0.14, 0.4)
        else souffler(r.p.x - r.dir.x * 0.4, r.p.y - r.dir.y * 0.4, r.p.z - r.dir.z * 0.4, -r.dir.x * 6, -r.dir.y * 6, -r.dir.z * 6, 'feu', 0.5, 0.18); souffler(r.p.x, r.p.y, r.p.z, 0, 0.6, 0, 'beton', 0.4, 1.1)
        if (fin) { roquettes.splice(i, 1); boum(r); exploser(r.p, r.par, BOUM[r.g]) }
      }
    }
  }
}

// Ce que vise un tir : la première chose touchée sur la ligne (sol, décor), au plus loin à `max` mètres.
export function arret(de, dir, max = 140) {
  const p = V().copy(de)
  for (let l = 0; l < max; l += 1) { p.addScaledVector(dir, 1); if (p.y < M.hauteur(p.x, p.z) || M.obstacleProche(p.x, p.y, p.z, 0)) break }
  return p
}
