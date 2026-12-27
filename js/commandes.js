// Clavier-souris et manette, ramenés aux mêmes commandes.
const touches = new Set(), appuis = new Set()
export const souris = { dx: 0, dy: 0, depuis: 9 }
let actif = false, zone, pause = () => {}
export const surPause = (f) => { pause = f }
export const manette = { presente: false, utilisee: false }
const boutons = {}
export function brancher(canvas) {
  zone = canvas
  addEventListener('keydown', (e) => { if (!actif || e.target.matches?.('input')) return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (!e.repeat) { appuis.add(e.code); appuis.add(e.key.toLowerCase()) } touches.add(e.code); manette.utilisee = false })
  addEventListener('keyup', (e) => touches.delete(e.code)); addEventListener('blur', () => touches.clear())
  canvas.addEventListener('mousedown', (e) => {
    if (!actif) return
    if (document.pointerLockElement !== canvas) canvas.requestPointerLock()?.catch?.(() => {})
    const c = e.button === 2 ? 'clicD' : 'clicG'; appuis.add(c); touches.add(c)
  })
  addEventListener('mouseup', (e) => touches.delete(e.button === 2 ? 'clicD' : 'clicG'))
  // Échap rend la souris : le navigateur ne nous dit pas la touche, seulement que la souris est libre.
  document.addEventListener('pointerlockchange', () => { if (actif && document.pointerLockElement !== canvas) { appuis.clear(); touches.clear(); pause() } })
  addEventListener('contextmenu', (e) => { if (actif) e.preventDefault() })
  addEventListener('mousemove', (e) => { if (actif && document.pointerLockElement === canvas) { souris.dx += e.movementX; souris.dy += e.movementY; souris.depuis = 0 } })
}
export function activer(oui) { actif = oui; touches.clear(); touches.clear(); appuis.clear(); if (!oui && document.pointerLockElement) document.exitPointerLock() }
export function lire(dt, aPied, enAir) {
  const t = (...c) => (c.some((x) => touches.has(x)) ? 1 : 0), vu = (c) => appuis.has(c)
  const av = t('KeyW', 'ArrowUp'), ar = t('KeyS', 'ArrowDown')
  const e = { gaz: av, frein: ar, dir: t('KeyA', 'ArrowLeft') - t('KeyD', 'ArrowRight'), pitch: av - ar, vrille: t('KeyQ') - t('KeyE'), roll: t('clicG') - t('clicD'), saut: !!t('Space'), nitro: vu('ShiftLeft') || vu('ShiftRight'), pose: ['KeyR', 'KeyF', 'KeyC', 'KeyV', 'KeyG', 'KeyB'].findIndex((c) => t(c)) + 1, poing: vu('clicG'), pied: vu('clicD'), tir: !!t('clicG'), reprendre: vu('KeyT'), muet: vu('m'), menu: vu('KeyH') || vu('Escape') }
  appuis.clear(); souris.depuis += dt
  const m = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected && g.mapping === 'standard') ?? null
  manette.presente = !!m
  if (m && actif) {
    const b = (i) => m.buttons[i]?.value ?? 0, zm = (v) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84), neuf = (i) => { const a = b(i) > 0.5, n = a && !boutons[i]; boutons[i] = a; return n }
    const x = zm(m.axes[0]), y = zm(m.axes[1])
    if (x || y || m.buttons.some((q) => q.value > 0.3)) manette.utilisee = true
    e.gaz = Math.max(e.gaz, aPied ? Math.max(0, -y) : b(7)); e.frein = Math.max(e.frein, aPied ? Math.max(0, y) : b(6))
    e.dir ||= -x; e.pitch ||= -y; e.vrille ||= (b(4) > 0.5 ? 1 : 0) - (b(5) > 0.5 ? 1 : 0); e.roll ||= (b(6) > 0.4 ? 1 : 0) - (b(7) > 0.4 ? 1 : 0); e.saut ||= b(0) > 0.5
    // Au sol, B X Y servent à la nitro et aux coups ; en l'air, ce sont des figures.
    const [nB, nX, nY] = [neuf(1), neuf(2), neuf(3)]; e.tir ||= !enAir && b(2) > 0.5; if (!enAir) { e.nitro ||= nB; e.poing ||= nX; e.pied ||= nY }
    e.menu = neuf(9) || e.menu; e.reprendre = neuf(8) || e.reprendre
    if (enAir) e.pose ||= [2, 3, 1, 12, 14, 15].findIndex((i) => b(i) > 0.5) + 1
    const cx = zm(m.axes[2]), cy = zm(m.axes[3]); if (cx || cy) { souris.dx += cx * dt * 1100; souris.dy += cy * dt * 700; souris.depuis = 0 }
  }
  return e
}
