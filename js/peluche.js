// Les pilotes en peluche : fourrure (couches superposées), yeux brillants, 10 animaux.
import * as THREE from '../vendor/three.module.js'
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js'

const c = (h) => new THREE.Color(h)
// a : pelage, b : rayures / taches, v : ventre et museau. motif : 0 uni, 1 tigré, 2 panda, 3 bouts foncés. oreilles : pointe, ronde, longue, tombante
export const ANIMAUX = [
  { a: c('#e2701c'), b: c('#3a1f14'), v: c('#fbeedd'), motif: 3, oreilles: 'pointe', iris: '#4fae4a' },   // renard
  { a: c('#a8692f'), b: c('#5f3413'), v: c('#f2dcb8'), motif: 3, oreilles: 'tombante', iris: '#7a4a1c' }, // chien
  { a: c('#f0dcb4'), b: c('#d9691a'), v: c('#fdf6ea'), motif: 1, oreilles: 'pointe', iris: '#f08a12' },   // chat tigré
  { a: c('#a9a3a6'), b: c('#a9a3a6'), v: c('#f7f2ee'), motif: 0, oreilles: 'longue', iris: '#d6457e' },   // lapin
  { a: c('#f7f2e9'), b: c('#1c1a1e'), v: c('#fffaf2'), motif: 2, oreilles: 'ronde', iris: '#6a4a2c' },    // panda
  { a: c('#7d4a26'), b: c('#7d4a26'), v: c('#d9a86e'), motif: 0, oreilles: 'ronde', iris: '#c98624' },    // ours
  { a: c('#e6a63c'), b: c('#8a4312'), v: c('#fbe6bd'), motif: 0, oreilles: 'ronde', iris: '#e0a010', criniere: true }, // lion
  { a: c('#7e8794'), b: c('#3e4450'), v: c('#f3f4f6'), motif: 3, oreilles: 'pointe', iris: '#56b4e8' },   // loup
  { a: c('#3f3846'), b: c('#3f3846'), v: c('#6a6074'), motif: 0, oreilles: 'pointe', iris: '#b7e02a' },   // chat noir
  { a: c('#f6f1ea'), b: c('#e6b9a0'), v: c('#ffffff'), motif: 3, oreilles: 'pointe', iris: '#3f9be8' }    // chat blanc
]
export const COUCHES = 14
const cache = new Map()
// zone : 0 corps, 1 membre, 2 tête, 3 patte, 4 ventre / museau, 5 crinière, 6 queue
function matiere(i, zone, long, couche) {
  const cle = [i, zone, long, couche].join(); if (cache.has(cle)) return cache.get(cle)
  const A = ANIMAUX[i], m = new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.8 })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cA: { value: A.a }, cB: { value: A.b }, cV: { value: A.v }, lg: { value: long } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying float vH; varying vec3 vN0; uniform float lg;')
      .replace('#include <begin_vertex>', `vec3 transformed = position; vP = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)); vN0 = normal; vH = ${couche ? `(float(gl_InstanceID) + 1.0) / ${COUCHES}.0` : '0.0'};
        transformed += normal * lg * vH; transformed += (vec4(0.0, -1.0, 0.0, 0.0) * modelMatrix).xyz * lg * vH * vH * 0.45;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying float vH; varying vec3 vN0; uniform vec3 cA, cB, cV;
      float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `
        ${couche ? `vec3 g = vP * 175.0 + n3(vP * 30.0) * 1.4, ce = floor(g), fr = fract(g) - 0.5; fr -= vN0 * dot(fr, vN0);
        float mch = h3(ce) * 0.75 + n3(vP * 60.0) * 0.4; if (vH > mch * (1.0 - dot(fr, fr) * 1.5)) discard;` : ''}
        vec3 col = cA; float bruit = n3(vP * 26.0);
        ${zone === 4 ? 'col = cV;' : zone === 5 ? 'col = mix(cB, cA, 0.15 + 0.25 * bruit);' : ''}
        ${zone === 0 ? 'col = mix(col, cV, smoothstep(0.35, 0.75, vN0.z + (bruit - 0.5) * 0.3));' : ''}
        ${A.motif === 1 && zone !== 4 ? `col = mix(col, cB, smoothstep(0.1, 0.45, sin(${zone === 2 ? '(vP.y * 1.0 - abs(vP.x) * 0.55) * 95.0' : 'vP.y * 72.0'} + bruit * 2.6)) * ${zone === 0 ? 'smoothstep(0.5, 0.1, vN0.z)' : zone === 2 ? 'smoothstep(0.75, 0.45, vN0.z)' : '1.0'});` : ''}
        ${A.motif === 2 ? (zone === 1 || zone === 3 || zone === 6 ? 'col = cB;' : zone === 0 ? 'col = mix(col, cB, smoothstep(0.30, 0.36, vP.y));' : zone === 2 ? 'vec2 oe = vec2(abs(vP.x) - 0.092, vP.y + 0.012) * vec2(1.0, 0.78); col = mix(col, cB, smoothstep(0.086, 0.074, length(oe)) * step(0.0, vN0.z));' : '') : ''}
        ${A.motif === 3 ? (zone === 1 ? 'col = mix(col, cB, smoothstep(0.17, 0.3, vP.y + bruit * 0.05));' : zone === 3 ? 'col = cB;' : zone === 6 ? 'col = mix(col, cV, smoothstep(0.30, 0.36, vP.y + bruit * 0.04));' : zone === 2 ? 'col = mix(col, cV, smoothstep(-0.02, -0.07, vP.y + (bruit - 0.5) * 0.04) * smoothstep(-0.2, 0.3, vN0.z));' : '') : zone === 3 ? 'col = mix(col, cV, 0.85);' : ''}
        diffuseColor.rgb = col * (0.86 + 0.28 * bruit) * mix(0.38, 1.12, vH);`)
      // un peu de lumière traverse les poils : contour lumineux, comme une vraie peluche
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * pow(1.0 - max(0.0, dot(normal, normalize(vViewPosition))), 3.0) * vH * vec3(0.95, 0.62, 0.42) * 0.7;\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey = () => ['poil', A.motif, zone, couche].join()
  cache.set(cle, m); return m
}
const UN = new THREE.Matrix4()
export function poilu(geo, i, zone, long = 0.02) {
  const base = new THREE.Mesh(geo, matiere(i, zone, long, false)); base.castShadow = base.receiveShadow = true
  const f = new THREE.InstancedMesh(geo, matiere(i, zone, long, true), COUCHES); for (let k = 0; k < COUCHES; k++) f.setMatrixAt(k, UN)
  f.receiveShadow = true; f.frustumCulled = false; f.fourrure = true; base.add(f); return base
}

const yeux = new Map()
function oeil(iris) {
  if (yeux.has(iris)) return yeux.get(iris)
  const k = document.createElement('canvas'); k.width = k.height = 256; const x = k.getContext('2d'), g = x.createRadialGradient(128, 150, 30, 128, 128, 118)
  x.fillStyle = '#120c0a'; x.fillRect(0, 0, 256, 256); g.addColorStop(0, '#fff2b0'); g.addColorStop(0.35, iris); g.addColorStop(0.85, iris); g.addColorStop(1, '#1a0f08')
  const disque = (cx, cy, r, f) => { x.fillStyle = f; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill() }
  disque(128, 128, 112, g); disque(128, 128, 70, '#050304'); disque(92, 82, 25, '#fff'); disque(156, 166, 12, 'rgba(255,255,255,.85)')
  const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  const m = new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.28 }); yeux.set(iris, m); return m
}
const gOeil = (() => { const g = new THREE.SphereGeometry(0.08, 32, 20, 0, 6.2832, 0, 1.35).rotateX(Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / 0.16, 0.5 + p.getY(i) / 0.16); return g })()
const ell = (r, x, y, z) => new THREE.SphereGeometry(r, 36, 26).scale(x, y, z)
const G = {
  tete: ell(0.2, 1.1, 0.92, 0.98), museau: ell(0.066, 1.28, 0.82, 0.8), criniere: new THREE.TorusGeometry(0.185, 0.075, 18, 40).scale(1.08, 1, 1),
  pointe: new THREE.LatheGeometry([[0.001, 0.15], [0.02, 0.125], [0.046, 0.06], [0.064, 0], [0.05, -0.03]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 24).scale(1.1, 1, 0.5),
  ronde: ell(0.066, 1, 1, 0.5), longue: ell(0.07, 0.72, 2.3, 0.42).translate(0, 0.12, 0), tombante: ell(0.07, 0.8, 1.7, 0.4).translate(0, -0.08, 0), nez: ell(0.02, 1.25, 0.85, 0.7)
}
const rose = new THREE.MeshStandardMaterial({ color: '#e58c86', roughness: 0.55 }), noir = new THREE.MeshStandardMaterial({ color: '#1a1013', roughness: 0.35 })
const bouche = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.044, -0.012, -0.012], [-0.022, -0.026, 0], [0, -0.008, 0.005], [0.022, -0.026, 0], [0.044, -0.012, -0.012]].map((p) => new THREE.Vector3(...p))), 24, 0.0035, 6)
const moustache = new THREE.CylinderGeometry(0.0004, 0.0012, 0.15, 4).rotateZ(-Math.PI / 2).translate(0.075, 0, 0)

export function faireVisage(i) {
  const A = ANIMAUX[i], moustaches = [], g = new THREE.Group(), add = (m, x, y, z) => { m.position.set(x, y, z); g.add(m); return m }, net = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; return m }
  add(poilu(G.tete, i, 2, 0.026), 0, 0, 0); add(poilu(G.museau, i, 4, 0.012), 0, -0.062, 0.172)
  if (A.criniere) add(poilu(G.criniere, i, 5, 0.075), 0, -0.005, -0.03)
  add(net(G.nez, i === 5 || i === 4 || i === 0 || i === 1 || i === 7 ? noir : rose), 0, -0.03, 0.226); add(net(bouche, noir), 0, -0.064, 0.228)
  for (const s of [1, -1]) {
    const o = add(net(gOeil, oeil(A.iris)), s * 0.09, 0.004, 0.139); o.rotation.y = s * 0.36
    const e = poilu(G[A.oreilles], i, A.oreilles === 'pointe' || A.motif === 2 ? 3 : 2, 0.014), t = { pointe: [0.17, 0.165, 0.01, -0.5], ronde: [0.185, 0.15, 0, -0.6], longue: [0.085, 0.17, -0.03, -0.2], tombante: [0.2, 0.09, 0, 0.35] }[A.oreilles]
    add(e, s * t[0], t[1], t[2]); e.rotation.z = s * t[3]; e.scale.setScalar(1.35)
    if (A.oreilles !== 'tombante') { const d = net(G[A.oreilles], rose); d.scale.set(0.62, 0.72, 0.5); d.position.z = 0.021; e.add(d) }
    for (const k of [-1, 0, 1]) { moustaches.push(moustache.clone().applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, s > 0 ? -0.15 : Math.PI + 0.15, k * 0.16 * s)).setPosition(s * 0.05, -0.06 + k * 0.011, 0.2))) }
  }
  g.add(new THREE.Mesh(mergeGeometries(moustaches), poilBlanc)); return g
}
const poilBlanc = new THREE.MeshBasicMaterial({ color: '#cfc3b4' })
export const coussinets = rose
