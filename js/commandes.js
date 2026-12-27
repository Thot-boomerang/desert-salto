// Clavier-souris et manette, ramenés aux mêmes commandes.
const touches = new Set(), appuis = new Set()
export const souris = { dx: 0, dy: 0, depuis: 9 }
let actif = false, zone
export const manette = { presente: false, utilisee: false }
const boutons = {}
export function brancher(canvas) {
  zone = canvas
  addEventListener('keydown', (e) => { if (!actif || e.target.matches?.('input')) return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (!e.repeat) { appuis.add(e.code); appuis.add(e.key.toLowerCase()) } touches.add(e.code); manette.utilisee = false })
  addEventListener('keyup', (e) => touches.delete(e.code)); addEventListener('blur', () => touches.clear())
  canvas.addEventListener('mousedown', (e) => {
    if (!actif) return
    if (document.pointerLockElement !== canvas) canvas.requestPointerLock()?.catch?.(() => {})
    appuis.add(e.button === 2 ? 'clicD' : 'clicG')
  })
  addEventListener('contextmenu', (e) => { if (actif) e.preventDefault() })
  addEventListener('mousemove', (e) => { if (actif && document.pointerLockElement === canvas) { souris.dx += e.movementX; souris.dy += e.movementY; souris.depuis = 0 } })
}
export function activer(oui) { actif = oui; touches.clear(); appuis.clear(); if (!oui && document.pointerLockElement) document.exitPointerLock() }
export function lire(dt, aPied) {
  const t = (...c) => (c.some((x) => touches.has(x)) ? 1 : 0), vu = (c) => appuis.has(c)
  const av = t('KeyW', 'ArrowUp'), ar = t('KeyS', 'ArrowDown')
  const e = { gaz: av, frein: ar, dir: t('KeyA', 'ArrowLeft') - t('KeyD', 'ArrowRight'), pitch: av - ar, roll: t('KeyQ') - t('KeyE'), saut: !!t('Space'), nitro: vu('ShiftLeft') || vu('ShiftRight'), pose: t('KeyR') ? 1 : t('KeyF') ? 2 : t('KeyC') ? 3 : 0, poing: vu('clicG'), pied: vu('clicD'), reprendre: vu('KeyT'), muet: vu('m'), aide: vu('KeyH') }
  appuis.clear(); souris.depuis += dt
  const m = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected && g.mapping === 'standard') ?? null
  manette.presente = !!m
  if (m && actif) {
    const b = (i) => m.buttons[i]?.value ?? 0, zm = (v) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84), neuf = (i) => { const a = b(i) > 0.5, n = a && !boutons[i]; boutons[i] = a; return n }
    const x = zm(m.axes[0]), y = zm(m.axes[1])
    if (x || y || m.buttons.some((q) => q.value > 0.3)) manette.utilisee = true
    e.gaz = Math.max(e.gaz, aPied ? Math.max(0, -y) : b(7)); e.frein = Math.max(e.frein, aPied ? Math.max(0, y) : b(6))
    e.dir ||= -x; e.pitch ||= -y; e.roll ||= (b(4) > 0.5 ? 1 : 0) - (b(5) > 0.5 ? 1 : 0); e.saut ||= b(0) > 0.5
    e.nitro = neuf(1) || e.nitro; e.poing = neuf(2) || e.poing; e.pied = neuf(3) || e.pied; e.reprendre = neuf(8) || e.reprendre
    e.pose ||= b(12) > 0.5 ? 1 : b(14) > 0.5 ? 2 : b(15) > 0.5 ? 3 : 0
    const cx = zm(m.axes[2]), cy = zm(m.axes[3]); if (cx || cy) { souris.dx += cx * dt * 1100; souris.dy += cy * dt * 700; souris.depuis = 0 }
  }
  return e
}
