// Le décor : ciel, relief, skatepark, rochers, cactus, objets, poussière.
import * as THREE from '../vendor/three.module.js'
import { mergeGeometries, mergeVertices } from '../vendor/BufferGeometryUtils.js'
import * as M from './monde.js'
import { Semis, trierSemis } from './semis.js'

export const SOLEIL = new THREE.Vector3(0.66, 0.40, 0.45).normalize()
const BRUME = new THREE.Color(0.36, 0.25, 0.27)

// Une texture de bruit : R grandes taches, G grain, B rides de sable, A fissures.
export function textureBruit() {
  const T = 512, d = new Uint8Array(T * T * 4), oct = (v) => M.borne(v * 255, 0, 255)
  for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
    const u = i / T, v = j / T, k = (j * T + i) * 4, w = M.fbm(u * 8, v * 8, 2, 8)
    d[k] = oct(0.5 + M.fbm(u * 4, v * 4, 5, 4) * 0.9)
    d[k + 1] = oct(0.5 + M.bruit(u * 128, v * 128, 128) * 0.35 + M.bruit(u * 256, v * 256) * 0.35)
    d[k + 2] = oct(0.5 + 0.5 * Math.sin((v * 26 + w * 1.6) * Math.PI * 2) * (0.6 + M.bruit(u * 8, v * 8, 8) * 0.5))
    d[k + 3] = oct(1 - Math.abs(M.fbm(u * 8 + 3, v * 8, 5, 8)) * 2.4)
  }
  const t = new THREE.DataTexture(d, T, T)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8
  t.needsUpdate = true
  return t
}

// Le détail vu de près : R cailloux, G fissures, B grain, A teinte de chaque caillou.
function textureDetail() {
  const T = 512, d = new Uint8Array(T * T * 4), r = M.alea(31), semis = (n) => Array.from({ length: n * n }, () => [r(), r(), r(), r()]), oct = (v) => M.borne(v * 255, 0, 255)
  const A = 22, B = 9, pierres = semis(A), dalles = semis(B)
  for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
    const u = i / T, v = j / T, k = (j * T + i) * 4; let haut = 0, teinte = 0.5, f1 = 9, f2 = 9
    const x = u * A, y = v * A, cx = Math.floor(x), cy = Math.floor(y), px = u * B + M.fbm(u * 8, v * 8, 3, 8) * 0.5, py = v * B + M.fbm(u * 8 + 4, v * 8, 3, 8) * 0.5, dx = Math.floor(px), dy = Math.floor(py)
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const p = pierres[((cy + b + A) % A) * A + (cx + a + A) % A], R = p[2] < 0.62 ? 0.01 : 0.10 + (p[2] - 0.62) ** 2 * 3, q = 1 - ((cx + a + p[0] - x) ** 2 * (1 + p[3]) + (cy + b + p[1] - y) ** 2 * (2 - p[3])) / (R * R)
      if (q > 0 && Math.sqrt(q) * R > haut) { haut = Math.sqrt(q) * R; teinte = p[3] }
      const c = dalles[((dy + b + B * 2) % B) * B + (dx + a + B * 2) % B], e = Math.hypot(dx + a + c[0] - px, dy + b + c[1] - py); if (e < f1) { f2 = f1; f1 = e } else if (e < f2) f2 = e
    }
    d[k] = oct(haut * 2); d[k + 1] = oct(1 - (f2 - f1) / 0.035); d[k + 2] = oct(0.5 + M.bruit(u * 24, v * 24, 24) * 0.2 + M.bruit(u * 64, v * 64, 64) * 0.3 + M.bruit(u * 128, v * 128, 128) * 0.3 + M.bruit(u * 256, v * 256, 256) * 0.25); d[k + 3] = oct(teinte)
  }
  const t = new THREE.DataTexture(d, T, T); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true
  return t
}

// Matière standard dont la couleur, le relief fin et la rugosité sont calculés à partir de la position dans le monde.
export function matiereMonde(bruit, params, { couleur, relief = '', extra = false }) {
  const m = new THREE.MeshStandardMaterial(params)
  m.onBeforeCompile = (s) => {
    s.uniforms.tBruit = { value: bruit }; s.uniforms.tDetail = { value: bruit.detail ??= textureDetail() }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vMonde; varying vec3 vNm; varying vec2 vExtra;${extra ? ' attribute vec2 extra;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vExtra = ${extra ? 'extra' : 'vec2(0.0, 1.0)'};
        #ifdef USE_INSTANCING
          vMonde = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz; vNm = normalize(mat3(instanceMatrix) * normal);
        #else
          vMonde = (modelMatrix * vec4(position, 1.0)).xyz; vNm = normal;
        #endif`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vMonde; varying vec3 vNm; varying vec2 vExtra; uniform sampler2D tBruit, tDetail; float rug = 0.95;
        vec2 penteD(vec2 uv, int c, float e) { float h = texture2D(tDetail, uv)[c]; return vec2(texture2D(tDetail, uv + vec2(e, 0.0))[c] - h, texture2D(tDetail, uv + vec2(0.0, e))[c] - h) / (e * 512.0); }
        vec2 pente(vec2 uv, int c, float e) { float h = texture2D(tBruit, uv)[c]; return vec2(texture2D(tBruit, uv + vec2(e, 0.0))[c] - h, texture2D(tBruit, uv + vec2(0.0, e))[c] - h) / (e * 512.0); }
        vec4 tri(vec3 p, vec3 w) { return texture2D(tBruit, p.zy) * w.x + texture2D(tBruit, p.xz) * w.y + texture2D(tBruit, p.xy) * w.z; }
        vec3 roche(vec3 p, vec3 n, out float creux) {
          vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
          vec4 a = tri(p * 0.045, w), b = tri(p * 0.21, w);
          creux = a.a * 0.6 + b.a * 0.4;
          float bande = texture2D(tBruit, vec2(p.y * 0.021 + a.r * 0.09, 0.37)).r, fine = texture2D(tBruit, vec2(p.y * 0.13 + a.r * 0.12, 0.71)).r;
          vec3 c = mix(vec3(0.21, 0.075, 0.042), vec3(0.42, 0.20, 0.105), smoothstep(0.32, 0.62, bande));
          c = mix(c, vec3(0.55, 0.36, 0.22), smoothstep(0.58, 0.72, fine) * 0.55);
          vec4 d = texture2D(tDetail, p.zy * 0.16) * w.x + texture2D(tDetail, p.xz * 0.16) * w.y + texture2D(tDetail, p.xy * 0.16) * w.z; // éclats et fissures de près
          c *= (0.72 + 0.56 * d.b) * (1.0 - 0.5 * d.g) * (0.82 + 0.18 * smoothstep(0.0, 0.06, abs(fine - 0.55)));
          return c * (0.45 + 0.75 * creux) * (0.8 + 0.4 * b.g);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n vec3 nm = normalize(vNm); float dCam = length(vMonde - cameraPosition), loin = smoothstep(140.0, 20.0, dCam), pres = smoothstep(55.0, 10.0, dCam);\n${couleur}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = rug;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { vec3 g = vec3(0.0); ${relief} normal = normalize((viewMatrix * vec4(normalize(nm - (g - nm * dot(g, nm))), 0.0)).xyz); }`)
      .replace('#include <fog_fragment>', 'float fgF = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth); vec2 fgD = normalize(vMonde.xz - cameraPosition.xz); gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, vec3(1.15, 0.55, 0.23), pow(max(0.0, dot(fgD, vec2(0.826, 0.563))), 3.0) * 0.8), fgF);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse *= vExtra.y; reflectedLight.directSpecular *= vExtra.y;')
  }
  m.customProgramCacheKey = () => couleur + relief + extra
  return m
}

export function creerDecor(scene, renderer) {
  const bruit = textureBruit(), maj = []
  scene.fog = new THREE.FogExp2(BRUME, 0.00135)

  // ---- ciel
  const ciel = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { s: { value: SOLEIL }, tBruit: { value: bruit }, t: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 d; uniform vec3 s; uniform sampler2D tBruit; uniform float t;
      void main(){ vec3 v = normalize(d); float h = max(v.y, 0.0), c = max(dot(v, s), 0.0);
        vec2 az = normalize(v.xz + 1e-5); float cote = pow(max(0.0, dot(az, normalize(s.xz))) , 2.0);
        vec3 col = mix(mix(vec3(0.34, 0.23, 0.27), vec3(1.25, 0.60, 0.24), cote), vec3(0.24, 0.21, 0.33), smoothstep(0.0, 0.3, h));
        col = mix(col, vec3(0.075, 0.085, 0.19), smoothstep(0.15, 0.85, h));
        col += vec3(1.0, 0.62, 0.30) * (pow(c, 8.0) * 0.5 + pow(c, 90.0) * 1.6) + vec3(1.0, 0.9, 0.7) * smoothstep(0.9993, 0.9997, c) * 14.0;
        vec2 uv = v.xz / (h + 0.18) * 0.09 + t * 0.0006;
        float n = texture2D(tBruit, uv).r * 0.65 + texture2D(tBruit, uv * vec2(2.3, 4.1)).r * 0.35;
        float n2 = texture2D(tBruit, uv + s.xz * 0.03).r * 0.65 + texture2D(tBruit, (uv + s.xz * 0.03) * vec2(2.3, 4.1)).r * 0.35;
        vec3 nue = mix(vec3(0.13, 0.115, 0.17), mix(vec3(0.42, 0.30, 0.34), vec3(1.7, 0.80, 0.34), pow(c, 2.0)), clamp(0.35 + (n - n2) * 4.5, 0.0, 1.0));
        col = mix(col, nue, smoothstep(0.40, 0.66, n) * smoothstep(0.0, 0.16, h) * 0.85);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }))
  ciel.mobile = true; ciel.frustumCulled = false; ciel.renderOrder = -1
  const sc = new THREE.Scene(); sc.add(ciel)
  const sol = new THREE.Mesh(new THREE.CircleGeometry(2500, 32).rotateX(-Math.PI / 2).translate(0, -40, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.24, 0.13, 0.08) })); sc.add(sol)
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(sc, 0, 1, 5000).texture; scene.environmentIntensity = 0.95
  scene.add(ciel)

  const lumiere = new THREE.DirectionalLight(new THREE.Color(1, 0.68, 0.38), 5.8)
  lumiere.castShadow = true; lumiere.shadow.mapSize.set(2048, 2048); lumiere.shadow.normalBias = 0.03; lumiere.shadow.bias = -0.0001
  Object.assign(lumiere.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 190 })
  lumiere.mobile = lumiere.target.mobile = true; scene.add(lumiere, lumiere.target)

  // ---- ombre des montagnes, précalculée tous les 4 m
  const O = M.DEMI / 2 + 1, ombre = new Float32Array(O * O)
  const lx = SOLEIL.x / Math.hypot(SOLEIL.x, SOLEIL.z), lz = SOLEIL.z / Math.hypot(SOLEIL.x, SOLEIL.z), tan = SOLEIL.y / Math.hypot(SOLEIL.x, SOLEIL.z)
  for (let j = 0; j < O; j++) for (let i = 0; i < O; i++) {
    const x = i * 4 - M.DEMI, z = j * 4 - M.DEMI, h = M.hauteur(x, z) + 1; let o = 1
    for (let s = 6; s < 260 && o > 0; s += 5) { const X = x + lx * s, Z = z + lz * s; if (Math.abs(X) < M.DEMI && Math.abs(Z) < M.DEMI) o = Math.min(o, M.borne(0.5 + (h + tan * s - M.hauteur(X, Z)) / (2 + s * 0.05), 0, 1)) }
    ombre[j * O + i] = o
  }
  const lireOmbre = (x, z) => {
    const gx = M.borne((x + M.DEMI) / 4, 0, O - 1.001), gz = M.borne((z + M.DEMI) / 4, 0, O - 1.001), i = gx | 0, j = gz | 0, k = j * O + i
    return M.melange(M.melange(ombre[k], ombre[k + 1], gx - i), M.melange(ombre[k + O], ombre[k + O + 1], gx - i), gz - j)
  }

  // ---- relief : des morceaux, plus ou moins détaillés selon la distance
  const matSol = matiereMonde(bruit, {}, {
    extra: true,
    couleur: `
      vec4 g1 = texture2D(tBruit, vMonde.xz * 0.006), g2 = texture2D(tBruit, vMonde.xz * 0.07), g3 = texture2D(tBruit, vMonde.xz * 0.9);
      vec3 sable = mix(vec3(0.40, 0.235, 0.135), vec3(0.58, 0.37, 0.225), smoothstep(0.3, 0.7, g1.r * 0.7 + g2.r * 0.3));
      sable *= 0.86 + 0.28 * mix(0.5, g3.g, loin);
      vec4 cx = texture2D(tDetail, vMonde.xz * 0.42); float cail = smoothstep(0.46, 0.72, g2.r * 0.6 + g1.a * 0.4 + 0.10 * vExtra.x) * pres, pierre = smoothstep(0.12, 0.3, cx.r) * cail;
      sable *= 0.88 + 0.24 * cx.b;
      float cr; vec3 ro = roche(vMonde, nm, cr);
      float rocheux = smoothstep(0.86, 0.72, nm.y + (g2.a - 0.6) * 0.16 + (g1.r - 0.5) * 0.12) * (1.0 - vExtra.x);
      vec3 terre = mix(vec3(0.27, 0.15, 0.085), vec3(0.38, 0.215, 0.12), g2.r) * (0.75 + 0.5 * mix(0.5, g3.g, loin)) * (0.8 + 0.4 * cx.b);
      vec3 sol = mix(sable, terre, vExtra.x * 0.9);
      sol = mix(sol * (1.0 - 0.35 * cail * smoothstep(0.0, 0.12, cx.r)), mix(vec3(0.23, 0.12, 0.075), vec3(0.52, 0.37, 0.26), cx.a) * (0.7 + 0.6 * cx.r), pierre); // cailloux et leur ombre au ras du sol
      diffuseColor.rgb = mix(sol, ro, rocheux);
      rug = mix(0.96, 0.85, rocheux);`,
    relief: `
      vec2 r1 = pente(vMonde.xz * 0.11, 2, 0.004) * 3.2, r2 = pente(vMonde.xz * 0.35, 1, 0.003) * 1.2, r3 = pente(vMonde.xz * 0.05, 3, 0.004) * 3.0;
      vec2 s = mix((r1 + r2) * loin + r3 * 0.25, r2 * loin * 1.6, vExtra.x);
      s += penteD(vMonde.xz * 0.42, 0, 0.004) * 5.0 * cail + penteD(vMonde.xz * 0.42, 2, 0.004) * 1.3 * pres;
      g = vec3(s.x, 0.0, s.y);
      vec3 w = abs(nm); vec2 a = pente(vMonde.zy * 0.06, 3, 0.004), b = pente(vMonde.xy * 0.06, 3, 0.004);
      vec3 gr = (vec3(0.0, a.y, a.x) * w.x + vec3(b.x, b.y, 0.0) * w.z + vec3(r3.x, 0.0, r3.y) * 0.3 * w.y) * 5.0;
      vec2 e1 = penteD(vMonde.zy * 0.16, 2, 0.004), e2 = penteD(vMonde.xy * 0.16, 2, 0.004); gr += (vec3(0.0, e1.y, e1.x) * w.x + vec3(e2.x, e2.y, 0.0) * w.z) * 1.6 * pres;
      g = mix(g, gr, rocheux);`
  })
  const C = 64, nb = M.DEMI * 2 / C, index = [1, 2, 4, 8].map((p) => {
    const t = [], r = C + 1, at = (i, j) => j * r + i, jupe = r * r
    for (let j = 0; j < C; j += p) for (let i = 0; i < C; i += p) t.push(at(i, j), at(i, j + p), at(i + p, j), at(i + p, j), at(i, j + p), at(i + p, j + p))
    for (let i = 0; i < C; i += p) { // jupes : cachent les fentes entre deux niveaux de détail
      for (const [a, b, k] of [[at(i, 0), at(i + p, 0), 0], [at(i + p, C), at(i, C), 1], [at(0, i + p), at(0, i), 2], [at(C, i), at(C, i + p), 3]]) {
        const ja = jupe + k * r + (k === 1 || k === 2 ? i + p : i), jb = jupe + k * r + (k === 1 || k === 2 ? i : i + p)
        t.push(a, b, ja, b, jb, ja)
      }
    }
    return new THREE.BufferAttribute(new Uint16Array(t), 1)
  })
  const morceaux = []
  for (let cj = 0; cj < nb; cj++) for (let ci = 0; ci < nb; ci++) {
    const r = C + 1, total = r * r + 4 * r, pos = new Float32Array(total * 3), nor = new Int8Array(total * 4), ex = new Uint8Array(total * 2)
    const ecrire = (k, i, j, bas) => {
      const I = ci * C + i, J = cj * C + j, x = I - M.DEMI, z = J - M.DEMI, K = J * M.N + I
      const gx = M.H[K - (I > 0 ? 1 : 0)] - M.H[K + (I < M.N - 1 ? 1 : 0)], gz = M.H[K - (J > 0 ? M.N : 0)] - M.H[K + (J < M.N - 1 ? M.N : 0)], l = 127 / Math.hypot(gx, 2, gz)
      const sous = Math.abs(x) < M.PARC_X && Math.abs(z) < M.PARC_Z ? 8 : 0
      pos[k * 3] = x; pos[k * 3 + 1] = M.H[K] - sous - bas; pos[k * 3 + 2] = z
      nor[k * 4] = gx * l; nor[k * 4 + 1] = 2 * l; nor[k * 4 + 2] = gz * l
      ex[k * 2] = M.PISTE[K] * 255; ex[k * 2 + 1] = lireOmbre(x, z) * 255
    }
    for (let j = 0; j < r; j++) for (let i = 0; i < r; i++) ecrire(j * r + i, i, j, 0)
    for (let i = 0; i < r; i++) { ecrire(r * r + i, i, 0, 6); ecrire(r * r + r + i, i, C, 6); ecrire(r * r + 2 * r + i, 0, i, 6); ecrire(r * r + 3 * r + i, C, i, 6) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('extra', new THREE.BufferAttribute(ex, 2, true))
    g.setIndex(index[3]); g.computeBoundingSphere()
    const m = new THREE.Mesh(g, matSol); m.receiveShadow = true; m.niveau = 3; m.matrixAutoUpdate = false
    scene.add(m); morceaux.push(m)
  }
  const horizon = new THREE.Mesh(new THREE.RingGeometry(M.DEMI - 4, 2600, 64, 6).rotateX(-Math.PI / 2).translate(0, 74, 0), new THREE.MeshStandardMaterial({ color: new THREE.Color(0.5, 0.25, 0.11), roughness: 1 }))
  scene.add(horizon)
  maj.push((dt, cam) => {
    for (const m of morceaux) {
      const d = cam.position.distanceTo(m.geometry.boundingSphere.center), n = d < 105 ? 0 : d < 190 ? 1 : d < 360 ? 2 : 3
      if (n !== m.niveau) { m.niveau = n; m.geometry.setIndex(index[n]) }
    }
  })

  const metal = new THREE.MeshStandardMaterial({ color: 0xb8bcc0, metalness: 0.95, roughness: 0.32 })
  const rouille = matiereMonde(bruit, { metalness: 0.5 }, { couleur: 'vec4 a = texture2D(tBruit, vec2(vMonde.x + vMonde.z, vMonde.y) * 0.18); diffuseColor.rgb = mix(vec3(0.05, 0.16, 0.17), vec3(0.26, 0.075, 0.025), smoothstep(0.38, 0.58, a.r)) * (0.7 + 0.6 * a.g); diffuseColor.rgb *= 0.7 + 0.6 * texture2D(tDetail, vec2(vMonde.x + vMonde.z, vMonde.y) * 0.5).b; rug = 0.6 + 0.35 * a.r;' })
  const beton = matiereMonde(bruit, {}, { couleur: 'vec4 a = texture2D(tBruit, vMonde.xz * 0.08); diffuseColor.rgb = vec3(0.42, 0.40, 0.37) * (0.7 + 0.5 * a.r); rug = 0.85;' })
  const ajouter = (geo, mat, ombreP = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = ombreP; m.receiveShadow = true; scene.add(m); return m }
  const barre = (a, b, r, seg = 12) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), seg)
    return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2)
  }

  const lueur = toile(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64) })
  const halo = (x, y, z, t, couleur, op) => { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: lueur, color: couleur, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending })); h.scale.setScalar(t); h.position.set(x, y, z); scene.add(h); return h }
  // ---- skatepark
  {
    const p = 0.5, nx = M.PARC_X * 2 / p + 1, nz = M.PARC_Z * 2 / p + 1, pos = new Float32Array(nx * nz * 3), nor = new Float32Array(nx * nz * 3), ind = [], n = new THREE.Vector3()
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = (j * nx + i) * 3, x = M.borne(i * p - M.PARC_X, -M.PARC_X + 0.001, M.PARC_X - 0.001), z = M.borne(j * p - M.PARC_Z, -M.PARC_Z + 0.001, M.PARC_Z - 0.001)
      const bord = i === 0 || j === 0 || i === nx - 1 || j === nz - 1
      pos[k] = x; pos[k + 1] = M.hauteur(x, z) - (bord ? 0.4 : 0); pos[k + 2] = z
      M.normale(x, z, n, 0.25); nor[k] = n.x; nor[k + 1] = n.y; nor[k + 2] = n.z
      if (i < nx - 1 && j < nz - 1) { const a = j * nx + i; ind.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1) }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(ind)
    ajouter(g, matiereMonde(bruit, {}, {
      couleur: `
        vec4 a = texture2D(tBruit, vMonde.xz * 0.02), b = texture2D(tBruit, vMonde.xz * 0.21), c = texture2D(tBruit, vMonde.xz * 1.3);
        vec3 bet = vec3(0.27, 0.255, 0.265) * (0.72 + 0.42 * a.r + 0.14 * (c.g - 0.5) * loin);
        vec4 de = texture2D(tDetail, vMonde.xz * 0.9), fi = texture2D(tDetail, vMonde.zx * 0.085); float fis = fi.g * smoothstep(0.50, 0.68, a.a * 0.5 + b.r * 0.5) * loin;
        bet *= (0.82 + 0.36 * de.b) * (1.0 - 0.22 * pres * step(0.72, de.a) * smoothstep(0.1, 0.3, de.r)); // granulats
        bet = mix(bet, bet * vec3(0.72, 0.62, 0.55), smoothstep(0.50, 0.75, fi.b * 0.3 + a.a * 0.7) * 0.6); // vieilles taches
        vec2 q = abs(fract(vMonde.xz / 5.0) - 0.5); float joint = smoothstep(0.494, 0.4975, max(q.x, q.y)) * smoothstep(0.97, 0.995, nm.y);
        float rampe = smoothstep(0.996, 0.98, nm.y);
        vec3 peint = vMonde.y < -0.15 ? vec3(0.03, 0.30, 0.34) : abs(vMonde.x) < 30.0 && abs(vMonde.z) < 34.0 ? vec3(0.62, 0.16, 0.035) : vec3(0.05, 0.22, 0.27);
        float use = smoothstep(0.12, 0.42, b.a * 0.55 + a.r * 0.5);
        bet = mix(bet, peint * (0.75 + 0.5 * b.r), rampe * (0.62 + 0.36 * use));
        // grandes bandes peintes au sol
        float d = vMonde.x * 0.8 + vMonde.z * 0.6, band = step(0.0, sin(d * 0.35)) * step(abs(vMonde.x + 60.0), 9.0) * step(abs(vMonde.z), 20.0);
        float rond = smoothstep(0.35, 0.2, abs(length(vMonde.xz - vec2(${M.BOWL.x}.0, ${M.BOWL.z}.0)) - 16.0));
        bet = mix(bet, mix(vec3(0.5, 0.46, 0.4), vec3(0.55, 0.13, 0.03), band), (step(abs(vMonde.x + 60.0), 9.0) * step(abs(vMonde.z), 20.0) * 0.8 + rond) * (1.0 - rampe) * use);
        // sable poussé par le vent
        float sab = smoothstep(0.56, 0.75, a.r + 0.25 * smoothstep(70.0, 95.0, abs(vMonde.x)) + 0.25 * smoothstep(48.0, 65.0, abs(vMonde.z))) * nm.y;
        bet = mix(bet, vec3(0.50, 0.27, 0.125), sab * 0.75);
        // traces de pneus
        bet *= 1.0 - 0.3 * smoothstep(0.86, 0.98, texture2D(tBruit, vMonde.xz * vec2(0.031, 0.16)).a) * smoothstep(0.45, 0.65, b.r) * (1.0 - sab);
        bet *= 1.0 - 0.5 * fis * (1.0 - sab);
        diffuseColor.rgb = bet * (1.0 - 0.55 * joint); vec2 lp = vec2(abs(abs(vMonde.x) - 46.0) > 23.0 ? (abs(vMonde.x) < 23.0 ? abs(vMonde.x) : 90.0 - abs(vMonde.x)) : 60.0, 58.0 - abs(vMonde.z)); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.62, 0.30) * 0.9 * exp(-dot(lp, lp) / 130.0); rug = mix(0.85, 0.78, rampe) + 0.12 * sab;`,
      relief: 'vec2 r = penteD(vMonde.xz * 0.9, 2, 0.004) * 0.9 * pres; g = vec3(r.x, 0.0, r.y);'
    }), false)
    const tubes = M.COPINGS.map((c) => { const dx = -Math.sin(c.a) * c.demi, dz = Math.cos(c.a) * c.demi; return barre([c.x - dx, c.y, c.z - dz], [c.x + dx, c.y, c.z + dz], 0.07) })
    for (const r of M.RAILS) if (!r.gros) {
      tubes.push(barre(r.a, r.b, 0.055)); const L = Math.hypot(r.b[0] - r.a[0], r.b[2] - r.a[2]), k = Math.ceil(L / 5)
      for (let i = 0; i <= k; i++) { const s = M.melange(0.02, 0.98, i / k), x = M.melange(r.a[0], r.b[0], s), z = M.melange(r.a[2], r.b[2], s); tubes.push(barre([x, M.hauteur(x, z), z], [x, M.melange(r.a[1], r.b[1], s), z], 0.045, 8)) }
    }
    ajouter(mergeGeometries(tubes), metal)
    // projecteurs et arche d'entrée
    const mats = []
    for (const [x, z] of [[-93, -63], [0, -66], [93, -63], [-93, 63], [0, 66], [93, 63]]) {
      mats.push(barre([x, 0, z], [x, 15, z], 0.17)); const a = Math.atan2(-x, -z)
      for (let i = -1; i <= 1; i++) mats.push(new THREE.BoxGeometry(1.1, 0.8, 0.3).rotateX(0.5).translate(i * 1.3, 15, 0.2).rotateY(a).translate(x, 0, z))
    }
    for (const x of [-7.5, 7.5]) mats.push(barre([x, 0, -66], [x, 8, -66], 0.22), barre([x, 0, 66], [x, 8, 66], 0.22))
    ajouter(mergeGeometries(mats), rouille)
    const lampes = []
    for (const [x, z] of [[-93, -63], [0, -66], [93, -63], [-93, 63], [0, 66], [93, 63]]) { const a = Math.atan2(-x, -z); for (let i = -1; i <= 1; i++) { const l = new THREE.Vector3(i * 1.3, 14.75, 0.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), a); lampes.push(new THREE.BoxGeometry(0.9, 0.6, 0.06).rotateX(0.5).translate(i * 1.3, 14.93, 0.38).rotateY(a).translate(x, 0, z)); halo(x + l.x, l.y, z + l.z, 5, 0xffb060, 0.5) } }
    const ml = new THREE.Mesh(mergeGeometries(lampes), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 6, 3) })); scene.add(ml)
    const t = toile(1024, 160, (c) => { c.fillStyle = '#c8481a'; c.fillRect(0, 0, 1024, 160); c.fillStyle = '#f3e7d3'; c.font = 'italic 900 118px Impact, "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('DÉSERT SALTO', 512, 86) })
    for (const z of [-66, 66]) { const b = ajouter(new THREE.BoxGeometry(15.4, 2.4, 0.15), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 })); b.position.set(0, 7.4, z) }
  }
  // ---- pipelines du désert
  {
    const g = [], pieds = []
    for (const r of M.RAILS) if (r.gros) {
      g.push(barre([r.a[0], r.a[1] - 0.42, r.a[2]], [r.b[0], r.b[1] - 0.42, r.b[2]], 0.42, 20))
      for (let i = 0; i <= 7; i++) { const s = M.melange(0.03, 0.97, i / 7), x = M.melange(r.a[0], r.b[0], s), y = M.melange(r.a[1], r.b[1], s), z = M.melange(r.a[2], r.b[2], s); pieds.push(barre([x, M.hauteur(x, z) - 1, z], [x, y - 0.5, z], 0.2)); const d = 0.004; g.push(barre([M.melange(r.a[0], r.b[0], s - d), y - 0.42, M.melange(r.a[2], r.b[2], s - d)], [M.melange(r.a[0], r.b[0], s + d), y - 0.42, M.melange(r.a[2], r.b[2], s + d)], 0.5, 20)) }
    }
    ajouter(mergeGeometries(g), rouille); ajouter(mergeGeometries(pieds), beton)
  }

  // ---- rochers, cactus, buissons, drapeaux
  const instances = (geo, mat, liste, regler, ombreP = true) => {
    const m = new THREE.InstancedMesh(geo, mat, liste.length), o = new THREE.Object3D()
    liste.forEach((e, i) => { o.rotation.set(0, e.rot ?? 0, 0); regler(o, e); o.updateMatrix(); m.setMatrixAt(i, o.matrix) })
    m.castShadow = ombreP; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); return m
  }
  const matRoche = matiereMonde(bruit, {}, { couleur: 'float cr; diffuseColor.rgb = roche(vMonde, nm, cr) * 1.15; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.35, 0.16), smoothstep(0.75, 0.98, nm.y) * 0.5); rug = 0.9;', relief: 'vec2 a = pente(vMonde.zy * 0.3, 3, 0.004), b = pente(vMonde.xy * 0.3, 3, 0.004); a += penteD(vMonde.zy * 0.4, 2, 0.004) * 0.3; b += penteD(vMonde.xy * 0.4, 2, 0.004) * 0.3; g = (vec3(0.0, a.y, a.x) * abs(nm.x) + vec3(b.x, b.y, 0.0) * abs(nm.z)) * 5.0;' })
  const rocher = (f, detail) => {
    let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-3)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = f * 17
      let k = 0.86 + 0.5 * M.fbm(x * 1.3 + s + y * 0.6, z * 1.3 + y * 0.8, 3) - 0.16 * Math.abs(M.bruit(x * 3 + s + y * 2, z * 3 - y * 2))
      // facettes : on coupe la boule par quelques plans
      for (let c = 0; c < 6; c++) { const a = c * 1.1 + s, b = Math.sin(c * 2.3 + s) * 0.7, d = x * Math.cos(a) * Math.cos(b) + y * Math.sin(b) + z * Math.sin(a) * Math.cos(b); if (d * k > 0.66) k = 0.66 / d + (k - 0.66 / d) * 0.18 }
      p.setXYZ(i, x * k, y * k * 0.85, z * k)
    }
    g.computeVertexNormals()
    return g
  }
  for (let f = 0; f < 4; f++) new Semis(scene, [[rocher(f, 8), matRoche]], [[rocher(f, 3), matRoche]], M.ROCHERS.filter((r) => r.forme === f), (o, r) => { o.position.set(r.x, r.y + r.t * 0.25, r.z); o.rotation.y = r.rot ?? 0; o.scale.setScalar(r.t) }, { proche: 60, portee: 700 })
  const tigeCactus = (pts, ray, nl = 18, nr = 48) => { // tige côtelée le long d'une courbe
    const courbe = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), pos = [], col = [], ind = [], P = new THREE.Vector3(), T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3()
    for (let i = 0; i <= nl; i++) {
      const u = i / nl; courbe.getPointAt(u, P); courbe.getTangentAt(u, T)
      A.set(0, 0, 1).addScaledVector(T, -T.z).normalize(); B.copy(T).cross(A)
      const r = ray * (0.88 + 0.12 * Math.sin(u * 5)) * Math.sqrt(Math.max(0.0004, 1 - M.lisse(0.86, 1, u) ** 2 * 0.999)) * (nr < 20 ? 1.03 : 1)
      for (let j = 0; j <= nr; j++) {
        const a = (j / nr) * Math.PI * 2, c = nr < 20 ? 0 : Math.cos(a * 12), k = r * (1 + 0.11 * c), v = 0.55 + 0.45 * (c * 0.5 + 0.5)
        pos.push(P.x + (A.x * Math.cos(a) + B.x * Math.sin(a)) * k, P.y + (A.y * Math.cos(a) + B.y * Math.sin(a)) * k, P.z + (A.z * Math.cos(a) + B.z * Math.sin(a)) * k)
        const e = c > 0.93 ? 0.35 : 0; col.push(0.12 * v + e, 0.21 * v + e, 0.075 * v + e * 0.6)
        if (i < nl && j < nr) { const q = i * (nr + 1) + j; ind.push(q, q + 1, q + nr + 1, q + 1, q + nr + 2, q + nr + 1) }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ind); g.computeVertexNormals(); return g
  }
  const matCactus = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })
  ;[
    [[[[0, -0.4, 0], [0, 1.8, 0], [0.03, 4, 0]], 0.27], [[[0.15, 1.5, 0], [0.75, 1.55, 0], [0.92, 2.1, 0], [0.9, 3, 0]], 0.17], [[[-0.15, 1.9, 0], [-0.62, 1.95, 0.05], [-0.8, 2.4, 0.05], [-0.78, 3.3, 0]], 0.16]],
    [[[[0, -0.4, 0], [0.02, 1.5, 0], [0, 3.4, 0]], 0.25], [[[0.1, 1.2, 0.05], [0.55, 1.3, 0.1], [0.7, 1.8, 0.1], [0.68, 2.5, 0.1]], 0.15]],
    [[[[0, -0.3, 0], [0, 1.1, 0], [0.05, 2.3, 0]], 0.3]]
  ].forEach((tiges, f) => { const faire = (nl, nr) => [[mergeGeometries(tiges.map(([p, r]) => tigeCactus(p, r, nl, nr))), matCactus]]; new Semis(scene, faire(18, 48), faire(8, 10), M.CACTUS.filter((c) => c.forme === f), (o, c) => { o.position.set(c.x, c.y, c.z); o.rotation.y = c.rot ?? 0; o.scale.setScalar(c.t) }, { proche: 38, portee: 520 }) })
  {
    const r = M.alea(9), pos = [], col = []
    for (let i = 0; i < 90; i++) {
      const a = r() * 6.28, b = 0.25 + r() * 1.1, l = 0.45 + r() * 0.4, x = Math.cos(a) * Math.cos(b) * l, y = Math.sin(b) * l, z = Math.sin(a) * Math.cos(b) * l, e = 0.018, c = 0.6 + r() * 0.6
      pos.push(-Math.sin(a) * e, 0, Math.cos(a) * e, Math.sin(a) * e, 0, -Math.cos(a) * e, x, y, z)
      for (let k = 0; k < 3; k++) { const s = k === 2 ? 1.5 : 0.6; col.push(0.26 * c * s, 0.19 * c * s, 0.075 * c * s) }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    const mb = [[g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 })]]; new Semis(scene, mb, null, M.BUISSONS, (o, b) => { o.position.set(b.x, b.y - 0.03, b.z); o.rotation.y = b.rot ?? 0; o.scale.setScalar(b.t * 1.5) }, { proche: 0, portee: 230 })
    const d = [], mat = new THREE.CylinderGeometry(0.035, 0.035, 3.4, 8).translate(0, 1.7, 0), voile = new THREE.PlaneGeometry(1.1, 0.7, 10, 1).translate(0.57, 2.95, 0), vp = voile.attributes.position
    for (let i = 0; i < vp.count; i++) vp.setZ(i, Math.sin(vp.getX(i) * 5) * 0.09)
    voile.computeVertexNormals()
    for (const t of M.TREMPLINS) for (const c of [-1, 1]) { const x = t.x - t.dz * c * (t.demi + 0.7) - t.dx * 0.8, z = t.z + t.dx * c * (t.demi + 0.7) - t.dz * 0.8; d.push({ x, z, y: M.hauteur(x, z) - 0.2, rot: 0.6 }) }
    const place = (o, e) => o.position.set(e.x, e.y, e.z)
    instances(mat, metal, d, place); instances(voile, new THREE.MeshStandardMaterial({ color: 0xe2501c, side: THREE.DoubleSide, roughness: 0.8 }), d, place)
  }

  // ---- poussière, flammes de nitro, étincelles
  const NP = 900, pp = new Float32Array(NP * 3), pc = new Float32Array(NP * 4), ps = new Float32Array(NP), part = Array.from({ length: NP }, () => ({ vie: 0 })); let tete = 0
  const gp = new THREE.BufferGeometry()
  gp.setAttribute('position', new THREE.BufferAttribute(pp, 3)); gp.setAttribute('teinte', new THREE.BufferAttribute(pc, 4)); gp.setAttribute('taille', new THREE.BufferAttribute(ps, 1))
  const nuage = new THREE.Points(gp, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { m: { value: lueur }, h: { value: 800 } },
    vertexShader: 'attribute vec4 teinte; attribute float taille; varying vec4 c; uniform float h; void main(){ c = teinte; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(300.0, taille * h / max(0.5, -p.z)); }',
    fragmentShader: 'uniform sampler2D m; varying vec4 c; void main(){ gl_FragColor = vec4(c.rgb, c.a * texture2D(m, gl_PointCoord).a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
  })); nuage.frustumCulled = false; scene.add(nuage)
  const TEINTES = { poussiere: [0.62, 0.36, 0.20], beton: [0.5, 0.42, 0.37], feu: [9.0, 3.2, 0.6], bleu: [1.6, 4.2, 11.0], etincelle: [12.0, 6.5, 1.8], rose: [10.0, 1.6, 5.0], vert: [2.0, 9.0, 2.2], jaune: [10.0, 8.0, 1.2], sang: [0.30, 0.008, 0.012], motte: [0.30, 0.16, 0.08], pulpe: [0.75, 0.05, 0.06] }
  const souffler = (x, y, z, vx, vy, vz, genre, taille, vie) => { const p = part[tete]; tete = (tete + 1) % NP; Object.assign(p, { x, y, z, vx, vy, vz, taille, vie, max: vie, genre, t: TEINTES[genre] }) }
  maj.push((dt, cam) => {
    ciel.position.copy(cam.position); ciel.material.uniforms.t.value += dt
    nuage.material.uniforms.h.value = renderer.domElement.height / (2 * Math.tan(cam.fov * Math.PI / 360))
    let vivant = false
    for (let i = 0; i < NP; i++) {
      const p = part[i]; if (p.vie <= 0) { ps[i] = 0; continue }
      vivant = true
      p.vie -= dt; const doux = p.genre === 'poussiere' || p.genre === 'beton', k = Math.max(0, p.vie / p.max)
      if (doux) { const f = Math.exp(-2.2 * dt); p.vx *= f; p.vy *= f; p.vz *= f } else if (p.genre === 'etincelle' || p.genre === 'sang' || p.genre === 'motte') p.vy -= 9 * dt
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
      pp[i * 3] = p.x; pp[i * 3 + 1] = p.y; pp[i * 3 + 2] = p.z; ps[i] = p.taille * (doux ? 1 + (1 - k) * 3 : 0.3 + k)
      pc[i * 4] = p.t[0]; pc[i * 4 + 1] = p.t[1]; pc[i * 4 + 2] = p.t[2]; pc[i * 4 + 3] = doux ? k * 0.55 * Math.min(1, (1 - k) * 8 + 0.3) : k
    }
    nuage.visible = vivant; if (vivant) for (const k of ['position', 'teinte', 'taille']) gp.attributes[k].needsUpdate = true
  })

  return {
    souffler, bruit, metal, rouille, beton, halo, ombreDe: lireOmbre,
    maj(dt, cam, centre) {
      // la zone d'ombre suit le joueur, calée sur sa grille pour ne pas scintiller
      const g = 84 / 2048 * 8, cx = Math.round(centre.x / g) * g, cy = Math.round(centre.y / g) * g, cz = Math.round(centre.z / g) * g
      lumiere.target.position.set(cx, cy, cz); lumiere.position.set(cx, cy, cz).addScaledVector(SOLEIL, 95)
      for (const f of maj) f(dt, cam)
      trierSemis(cam.position)
    }
  }
}

export function toile(l, h, dessiner) {
  const c = document.createElement('canvas'); c.width = l; c.height = h; dessiner(c.getContext('2d'))
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t
}
