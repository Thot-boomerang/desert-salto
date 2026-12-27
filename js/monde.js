// La map : relief, skatepark, objets. Aucun rendu ici, tout le monde calcule la même map à partir de la même graine.
export const DEMI = 512, N = DEMI * 2 + 1
export const PARC_X = 95, PARC_Z = 65
export const NIVEAU_PARC = 0.05

export function alea(graine) {
  return () => {
    graine = (graine + 0x6d2b79f5) | 0
    let t = Math.imul(graine ^ (graine >>> 15), 1 | graine)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const borne = (v, a, b) => (v < a ? a : v > b ? b : v)
export const lisse = (a, b, v) => { const t = borne((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const melange = (a, b, t) => a + (b - a) * t

const PERM = new Uint8Array(512), GX = new Float32Array(256), GZ = new Float32Array(256)
{
  const r = alea(2027), p = [...Array(256).keys()]
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]] }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]
  for (let i = 0; i < 256; i++) { const a = (i / 256) * Math.PI * 2; GX[i] = Math.cos(a); GZ[i] = Math.sin(a) }
}
// Bruit de Perlin ; `periode` le rend répétable (textures).
export function bruit(x, z, periode = 256) {
  const X = Math.floor(x), Z = Math.floor(z), fx = x - X, fz = z - Z
  const m = (v) => ((v % periode) + periode) % periode
  const x0 = m(X), x1 = m(X + 1), z0 = m(Z), z1 = m(Z + 1)
  const g = (ix, iz, dx, dz) => { const h = PERM[PERM[ix] + iz]; return GX[h] * dx + GZ[h] * dz }
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10)
  const a = g(x0, z0, fx, fz), b = g(x1, z0, fx - 1, fz), c = g(x0, z1, fx, fz - 1), d = g(x1, z1, fx - 1, fz - 1)
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5
}
export function fbm(x, z, oct, periode = 256) {
  let s = 0, a = 0.5, f = 1
  for (let i = 0; i < oct; i++) { s += a * bruit(x * f, z * f, Math.min(256, periode * f)); a *= 0.5; f *= 2 }
  return s
}

// ---------------------------------------------------------------- montagnes
export const MONTAGNES = [58, 82, 52, 90, 64, 74].map((H, i) => {
  const a = (i / 6) * Math.PI * 2 + 0.3
  return { x: Math.cos(a) * 285, z: Math.sin(a) * 285, H, R: 125 + (i % 3) * 8, a }
})

function brut(x, z) {
  const r = Math.hypot(x, z)
  const crete = 1 - Math.abs(bruit(x / 58 + bruit(x / 120, z / 120), z / 84))
  let h = (crete * crete * 5 + (fbm(x / 95, z / 95, 3) + 0.5) * 6) * lisse(125, 200, r)
  const deform = fbm(x / 62, z / 62, 4)
  let m = 0
  for (const M of MONTAGNES) {
    const d = Math.hypot(x - M.x, z - M.z) / M.R + deform * 0.3
    if (d < 1) { const t = 1 - d; m += M.H * t * t * (3 - 2 * t) * (0.88 + 0.35 * (1 - Math.abs(bruit(x / 26, z / 26)) * 2)) }
  }
  const bord = lisse(415, 495, r + deform * 40)
  m += bord * (85 + bruit(x / 40, z / 40) * 40)
  // Strates : des marches douces dans la roche.
  if (m > 1) { const p = 9, q = m / p, e = Math.floor(q); m = melange(m, (e + lisse(0.25, 0.75, q - e)) * p, 0.4) }
  return h + m
}

export const H = new Float32Array(N * N)      // hauteurs, 1 m par case
export const PISTE = new Float32Array(N * N)  // 0..1 : terre tassée (pistes, tremplins)
export const TREMPLINS = []                   // { x, z, dx, dz } au bout de chaque tremplin (drapeaux)
const idx = (i, j) => j * N + i

function hGrille(x, z) {
  const gx = borne(x + DEMI, 0, N - 1.001), gz = borne(z + DEMI, 0, N - 1.001)
  const i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, k = idx(i, j)
  // Même découpe en triangles que l'affichage : les roues touchent ce qu'on voit.
  return u + v <= 1
    ? H[k] + (H[k + 1] - H[k]) * u + (H[k + N] - H[k]) * v
    : H[k + N + 1] + (H[k + N] - H[k + N + 1]) * (1 - u) + (H[k + 1] - H[k + N + 1]) * (1 - v)
}

// Pose sur le relief une bande de profil prof(s), le long de (dx,dz).
function poser(x, z, dx, dz, L, demi, fondu, prof, fonduFin = 3) {
  const m = demi + fondu + 2, ex = x + dx * L, ez = z + dz * L
  const i0 = Math.max(0, Math.floor(Math.min(x, ex) - m + DEMI)), i1 = Math.min(N - 1, Math.ceil(Math.max(x, ex) + m + DEMI))
  const j0 = Math.max(0, Math.floor(Math.min(z, ez) - m + DEMI)), j1 = Math.min(N - 1, Math.ceil(Math.max(z, ez) + m + DEMI))
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const px = i - DEMI - x, pz = j - DEMI - z, s = px * dx + pz * dz, t = Math.abs(-px * dz + pz * dx)
    const w = (1 - lisse(demi, demi + fondu, t)) * lisse(-fondu, 0, s) * (1 - borne((s - L) / fonduFin, 0, 1))
    if (w <= 0) continue
    const k = idx(i, j)
    H[k] = melange(H[k], prof(borne(s, 0, L)), w)
    PISTE[k] = Math.max(PISTE[k], w * (1 - lisse(demi * 0.8, demi + 1.5, t)))
  }
}

// Tremplin posé sur le relief : montée douce, lèvre nette.
function tremplin(x, z, a, L, haut, demi, fondu = 5) {
  const dx = Math.cos(a), dz = Math.sin(a), g0 = hGrille(x, z), g1 = hGrille(x + dx * L, z + dz * L)
  poser(x, z, dx, dz, L, demi, fondu, (s) => melange(g0, g1, s / L) + haut * Math.pow(s / L, 1.8))
  TREMPLINS.push({ x: x + dx * L, z: z + dz * L, dx, dz, demi })
}

for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[idx(i, j)] = brut(i - DEMI, j - DEMI)

export const MEGAS = []
for (const M of MONTAGNES) {
  const ux = Math.cos(M.a), uz = Math.sin(M.a), px = -uz, pz = ux, T = M.H * 0.92 + 8
  const en = (r, c) => [ux * r + px * c, uz * r + pz * c]
  // Plateau au sommet.
  let [x, z] = en(262, 0)
  poser(x, z, ux, uz, 42, 32, 22, () => T, 20)
  // Route pour monter.
  ;[x, z] = en(138, 24)
  const g0 = hGrille(x, z)
  poser(x, z, ux, uz, 130, 6.5, 13, (s) => { const t = s / 130; return melange(g0, T, melange(t, t * t * (3 - 2 * t), 0.45)) }, 14)
  // Méga tremplin : grande descente vers le parc, puis la lèvre.
  ;[x, z] = en(272, -14)
  const bas = Math.max(T * 0.3, 11), L = 97
  poser(x, z, -ux, -uz, L, 7.5, 13, (s) => s < 8 ? T : s < 73 ? melange(T, bas, lisse(8, 73, s)) : bas + 7.5 * ((s - 73) / 24) ** 2)
  TREMPLINS.push({ x: x - ux * L, z: z - uz * L, dx: -ux, dz: -uz, demi: 7.5 })
  MEGAS.push({ x, z, dx: -ux, dz: -uz, L, T })
}
{
  const r = alea(77)
  // Crêtes naturelles : longues rampes de sable qui finissent en falaise.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3 + Math.PI / 6
    tremplin(Math.cos(a) * 330, Math.sin(a) * 330, a + Math.PI + (r() - 0.5) * 0.5, 62, 15, 10, 14)
    tremplin(Math.cos(a) * 175, Math.sin(a) * 175, a + (r() - 0.5) * 0.4, 34, 7, 6, 7)
  }
  // Petits tremplins en terre, en couronne autour du parc.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.55, R = 148 + (i % 2) * 14
    tremplin(Math.cos(a) * R, Math.sin(a) * R, a + Math.PI / 2 + (r() - 0.5) * 0.4, 13, 3.6, 3.6, 3)
  }
}

// ---------------------------------------------------------------- skatepark
const arc = (R, s) => R - Math.sqrt(Math.max(0, R * R - s * s))
const elements = []
export const COPINGS = [] // tubes en métal au bord des courbes
const poserElement = (x, z, a, L, demi, prof, cote = 1.1) =>
  elements.push({ x, z, dx: Math.cos(a), dz: Math.sin(a), L, demi, prof, cote })
// Quarter : courbe, plateau, puis pente pour redescendre derrière (et y monter depuis le désert).
function quarter(x, z, a, demi, R, plateau, dos = 0.58) {
  const lx = R * Math.sin(1.06), haut = arc(R, lx), L = lx + plateau + haut / dos
  poserElement(x, z, a, L, demi, (s) => s < lx ? arc(R, s) : s < lx + plateau ? haut : haut - (s - lx - plateau) * dos)
  COPINGS.push({ x: x + Math.cos(a) * lx, z: z + Math.sin(a) * lx, a, demi: demi - haut / 1.1, y: haut + NIVEAU_PARC })
}
const bosse = (L, k, haut) => (s) => s < k ? haut * (s / k) ** 1.7 : s > L - k ? haut * ((L - s) / k) ** 1.7 : haut
for (const cx of [-41, 41]) { quarter(cx, 44, Math.PI / 2, 29, 9, 3.5); quarter(cx, -44, -Math.PI / 2, 29, 9, 3.5) }
quarter(74, 0, 0, 30, 9, 3.5); quarter(-74, 0, Math.PI, 30, 9, 3.5)
poserElement(-20, 0, 0, 40, 6, bosse(40, 11, 4.4))                       // grande table au centre
poserElement(8, -25, 0, 9, 4.5, (s) => 3.4 * (s / 9) ** 1.8, 3)            // gap : tremplin...
poserElement(29, -25, 0, 13, 5, (s) => 3 * (1 - s / 13), 3)               // ...et réception
quarter(-33.5, -25, 0, 9, 6, 0.1, 1.2)                                     // spine
quarter(-43.5, 25, Math.PI, 11, 6, 2); quarter(-31, 25, 0, 11, 6, 2)      // half-pipe
for (const a of [0, Math.PI / 2]) poserElement(a ? 3 : -6, a ? 16 : 25, a, 18, 9, bosse(18, 7, 2.8), 0.4) // pyramide
export const BOWL = { x: 45, z: 24, R: 15, P: 3.6 }

function hParc(x, z) {
  let h = 0
  const b = Math.hypot(x - BOWL.x, z - BOWL.z)
  if (b < BOWL.R) h = -BOWL.P * lisse(0, 0.62, 1 - b / BOWL.R)
  for (const e of elements) {
    const px = x - e.x, pz = z - e.z, s = px * e.dx + pz * e.dz
    if (s < 0 || s > e.L) continue
    const t = e.demi - Math.abs(-px * e.dz + pz * e.dx)
    if (t > 0) h = Math.max(h, Math.min(e.prof(s), t * e.cote))
  }
  return h + NIVEAU_PARC
}
export const dansParc = (x, z) => Math.abs(x) < PARC_X && Math.abs(z) < PARC_Z
export const hauteur = (x, z) => (dansParc(x, z) ? hParc(x, z) : hGrille(x, z))
export function normale(x, z, out, e = 0.35) {
  out.set(hauteur(x - e, z) - hauteur(x + e, z), 2 * e, hauteur(x, z - e) - hauteur(x, z + e))
  return out.normalize()
}
export const piste = (x, z) => PISTE[idx(borne(Math.round(x + DEMI), 0, N - 1), borne(Math.round(z + DEMI), 0, N - 1))]

// ---------------------------------------------------------------- rails (a -> b)
export const RAILS = []
const rail = (x0, z0, x1, z1, h0, h1 = h0) => RAILS.push({ a: [x0, hauteur(x0, z0) + h0, z0], b: [x1, hauteur(x1, z1) + h1, z1] })
rail(-16, 11, 16, 11, 1.1); rail(-16, -11, 16, -11, 1.1); rail(-62, -36, -28, -36, 1.2); rail(20, 37, 58, 37, 1.2); rail(62, -20, 62, 14, 1.2)
RAILS.push({ a: [-9, 5.5, 0], b: [9, 5.5, 0] }) // sur la grande table
// Grands pipelines dans le désert, avec un tremplin pour monter dessus.
for (let i = 0; i < 3; i++) {
  const a = (i / 3) * Math.PI * 2 + 0.3 + Math.PI / 6, t = a + Math.PI / 2, cx = Math.cos(a) * 225, cz = Math.sin(a) * 225
  const dx = Math.cos(t), dz = Math.sin(t), ax = cx - dx * 35, az = cz - dz * 35, bx = cx + dx * 35, bz = cz + dz * 35
  tremplin(ax - dx * 15, az - dz * 15, t, 11, 3.2, 3.5, 3)
  let sur = 0
  for (let s = 0; s <= 1; s += 0.05) sur = Math.max(sur, hauteur(melange(ax, bx, s), melange(az, bz, s)) - melange(hauteur(ax, az), hauteur(bx, bz), s))
  RAILS.push({ a: [ax, hauteur(ax, az) + sur + 2.4, az], b: [bx, hauteur(bx, bz) + sur + 2.4, bz], gros: true })
}

// ---------------------------------------------------------------- décor (rochers, cactus, buissons)
export const ROCHERS = [], CACTUS = [], BUISSONS = []
const casier = new Map(), cle = (x, z) => Math.floor(x / 8) * 4096 + Math.floor(z / 8)
{
  const r = alea(5), n = { set(x, y, z) { this.x = x; this.y = y; this.z = z; return this }, normalize() { this.y /= Math.hypot(this.x, this.y, this.z); return this } }
  const semer = (liste, combien, penteMin, faire) => {
    for (let essais = 0; liste.length < combien && essais < combien * 12; essais++) {
      const a = r() * Math.PI * 2, R = 135 + Math.sqrt(r()) * 300, x = Math.cos(a) * R, z = Math.sin(a) * R
      if (normale(x, z, n, 1).y < penteMin) continue
      let libre = true
      for (let k = 0; k < 9 && libre; k++) libre = piste(x + (k % 3 - 1) * 5, z + (Math.floor(k / 3) - 1) * 5) < 0.05
      // Les couloirs d'atterrissage restent dégagés.
      for (const t of TREMPLINS) { const px = x - t.x, pz = z - t.z, s = px * t.dx + pz * t.dz; if (s > -5 && s < 75 && Math.abs(-px * t.dz + pz * t.dx) < t.demi + 4) libre = false }
      if (libre) liste.push({ x, z, y: hauteur(x, z), rot: r() * 6.28, ...faire(r) })
    }
  }
  semer(ROCHERS, 170, 0.7, (r) => { const t = 0.6 + r() ** 3 * 4.2; return { t, rayon: t * 0.9, haut: t * 0.9, forme: Math.floor(r() * 4) } })
  semer(CACTUS, 230, 0.88, (r) => { const t = 0.7 + r() * 0.7; return { t, rayon: 0.35 * t, haut: 4 * t, forme: Math.floor(r() * 3) } })
  semer(BUISSONS, 700, 0.8, (r) => ({ t: 0.5 + r() * 0.8 }))
  for (const o of [...ROCHERS, ...CACTUS]) { const c = cle(o.x, o.z); casier.has(c) ? casier.get(c).push(o) : casier.set(c, [o]) }
}
export function obstacleProche(x, y, z, marge) {
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
    for (const o of casier.get(cle(x + i * 8, z + j * 8)) ?? [])
      if (y < o.y + o.haut && Math.hypot(x - o.x, z - o.z) < o.rayon + marge) return o
  return null
}

// ---------------------------------------------------------------- objets à ramasser
export const OBJETS = []
{
  const mettre = (x, z, type, dessus = 1.1) => OBJETS.push({ x, z, y: hauteur(x, z) + dessus, type })
  mettre(0, 0, 'x2', 3.4); mettre(BOWL.x, BOWL.z, 'x2'); mettre(-37, 25, 'nitro'); mettre(23.5, -25, 'x2', 4.6)
  mettre(-60, 0, 'nitro'); mettre(60, -34, 'nitro'); mettre(3, 25, 'nitro', 1.8); mettre(-60, 34, 'x2')
  MONTAGNES.forEach((M, i) => {
    const c = Math.cos(M.a), s = Math.sin(M.a), en = (r, k) => [c * r - s * k, s * r + c * k]
    mettre(...en(285, 0), 'x2'); mettre(...en(277, -14), 'nitro'); mettre(...en(150, 24), i % 2 ? 'x2' : 'nitro')
    const b = M.a + Math.PI / 6; mettre(Math.cos(b) * 240, Math.sin(b) * 240, i % 2 ? 'nitro' : 'x2')
  })
}
export const DEPARTS = [...Array(6)].map((_, i) => ({ x: -58, z: -12.5 + i * 5, cap: Math.PI / 2 }))
