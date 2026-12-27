// Les effets d'image : ombres de contact (AO), halo des lumières, couleurs de fin de journée.
import * as THREE from '../vendor/three.module.js'

const VERT = 'varying vec2 uv_; void main(){ uv_ = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
const passe = (fragmentShader, uniforms, plus = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...plus })
const u = (value) => ({ value })

export function creerPost(renderer, scene, camera) {
  const demi = { type: THREE.HalfFloatType, depthBuffer: false }
  const image = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); image.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType)
  const ao = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), halos = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(4, 4, demi))
  const ecran = new THREE.Mesh(tri); ecran.frustumCulled = false; const s2 = new THREE.Scene(); s2.add(ecran); const c2 = new THREE.Camera()
  const tracer = (mat, cible) => { ecran.material = mat; renderer.setRenderTarget(cible); renderer.render(s2, c2) }

  const mAO = passe(`varying vec2 uv_; uniform sampler2D prof; uniform mat4 inv, proj; uniform vec2 px;
    vec3 vue(vec2 uv){ vec4 p = inv * vec4(vec3(uv, textureLod(prof, uv, 0.0).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
    void main(){
      vec3 p = vue(uv_); float d = -p.z; if (d > 90.0) { gl_FragColor = vec4(1.0); return; }
      vec3 r = vue(uv_ + vec2(px.x, 0.0)) - p, l = p - vue(uv_ - vec2(px.x, 0.0)), t = vue(uv_ + vec2(0.0, px.y)) - p, b = p - vue(uv_ - vec2(0.0, px.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, o = 0.0;
      float R = 0.45 + d * 0.018, ec = min(R * proj[1][1] / d * 0.5, 0.18);
      for (int i = 0; i < 12; i++) {
        float f = (float(i) + 0.5) / 12.0, g = a + float(i) * 2.39996;
        vec3 v = vue(uv_ + vec2(cos(g) * px.y / px.x * px.x / px.y * proj[0][0] / proj[1][1], sin(g)) * sqrt(f) * ec) - p;
        float q = length(v); o += max(0.0, dot(n, v) / (q + 1e-4) - 0.12) * smoothstep(R * 1.6, R * 0.4, q);
      }
      gl_FragColor = vec4(vec3(mix(max(0.0, 1.0 - o / 12.0 * 2.6), 1.0, smoothstep(50.0, 90.0, d))), 1.0);
    }`, { prof: u(image.depthTexture), inv: u(camera.projectionMatrixInverse), proj: u(camera.projectionMatrix), px: u(new THREE.Vector2()) })
  const mBas = passe(`varying vec2 uv_; uniform sampler2D t; uniform vec2 px; uniform float seuil;
    void main(){ vec3 c = vec3(0.0); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += min(texture2D(t, uv_ + vec2(i, j) * px * 1.2).rgb, vec3(20.0)) * (i == 0 ? 2.0 : 1.0) * (j == 0 ? 2.0 : 1.0) / 16.0;
      float l = max(c.r, max(c.g, c.b)); if (seuil > 0.0) c *= smoothstep(seuil, seuil * 2.6, l); gl_FragColor = vec4(c, 1.0); }`, { t: u(null), px: u(new THREE.Vector2()), seuil: u(0) })
  const mHaut = passe('varying vec2 uv_; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.0); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture2D(t, uv_ + vec2(i, j) * px).rgb / 9.0; gl_FragColor = vec4(c, 1.0); }', { t: u(null), px: u(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending, transparent: true })
  const mFin = passe(`varying vec2 uv_; uniform sampler2D img, tao, halo; uniform vec2 px; uniform float avecAO, vit, temps;
    vec3 aces(vec3 v){ v = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v; v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081); return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * v, 0.0, 1.0); }
    void main(){
      vec2 c = uv_ - 0.5; float r2 = dot(c, c);
      vec3 col = texture2D(img, uv_).rgb;
      if (vit > 0.01 && r2 > 0.03) { vec3 s = col; for (int i = 1; i < 6; i++) s += textureLod(img, uv_ - c * (r2 - 0.03) * vit * float(i) * 0.055, 0.0).rgb; col = s / 6.0; } // flou de vitesse sur les bords
      if (avecAO > 0.5) { float a = 0.0; for (int i = -1; i <= 1; i += 2) for (int j = -1; j <= 1; j += 2) a += texture2D(tao, uv_ + vec2(i, j) * px).r; a /= 4.0; col *= mix(vec3(0.16, 0.10, 0.16), vec3(1.0), a); }
      col += texture2D(halo, uv_).rgb * 0.085;
      col = aces(col * 1.22);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, 1.06);
      col = mix(col * vec3(0.93, 0.92, 1.09), col * vec3(1.05, 1.0, 0.93), smoothstep(0.08, 0.6, l)); // ombres violettes, lumières dorées
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.32);
      col *= 1.0 - smoothstep(0.16, 0.62, r2) * 0.55;
      vec3 e = mix(col * 12.92, 1.055 * pow(max(col, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
      gl_FragColor = vec4(e + (fract(sin(dot(gl_FragCoord.xy + temps, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.014, 1.0);
    }`, { img: u(image.texture), tao: u(ao.texture), halo: u(halos[0].texture), px: u(ao.texture ? new THREE.Vector2() : null), avecAO: u(1), vit: u(0), temps: u(0) })

  return {
    ao: true, image,
    lisser(n) { if (image.samples !== n) { image.samples = n; image.dispose() } },
    taille() {
      const t = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(8, t.x), h = Math.max(8, t.y)
      image.setSize(w, h); ao.setSize(w >> 1, h >> 1); mAO.uniforms.px.value.set(2 / w, 2 / h); mFin.uniforms.px.value.set(2 / w, 2 / h)
      halos.forEach((r, i) => r.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
    },
    rendre(vitesse = 0) {
      renderer.setRenderTarget(image); renderer.render(scene, camera)
      if (this.ao) tracer(mAO, ao)
      let src = image
      halos.forEach((r, i) => { mBas.uniforms.t.value = src.texture; mBas.uniforms.px.value.set(1 / src.width, 1 / src.height); mBas.uniforms.seuil.value = i ? 0 : 1.0; tracer(mBas, r); src = r })
      const auto = renderer.autoClear; renderer.autoClear = false
      for (let i = halos.length - 1; i > 0; i--) { mHaut.uniforms.t.value = halos[i].texture; mHaut.uniforms.px.value.set(1 / halos[i].width, 1 / halos[i].height); tracer(mHaut, halos[i - 1]) }
      renderer.autoClear = auto
      mFin.uniforms.avecAO.value = this.ao ? 1 : 0; mFin.uniforms.vit.value = vitesse; mFin.uniforms.temps.value = Math.random() * 90; tracer(mFin, null)
    }
  }
}
