// Clavier-souris et manette, ramenés aux mêmes commandes.
const touches = new Set(), appuis = new Set()
export const souris = { dx: 0, dy: 0, depuis: 9 }
let actif = false, zone, pause = () => {}
export const surPause = (f) => { pause = f }
export const manette = { presente: false, utilisee: false }
let derniere = -1 // la manette dont on s'est servi en dernier
// Firefox ne remet pas les manettes PlayStation dans l'ordre standard : on le fait.
const CROIX = [[12], [12, 15], [15], [15, 13], [13], [13, 14], [14], [14, 12]]
function standard(g) {
  if (g.mapping === 'standard') return g
  if (!/054c|playstation|dualse|dualshock/i.test(g.id) || g.buttons.length < 10) return null
  const b = [1, 2, 0, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => g.buttons[i] ?? { value: 0 }), c = g.axes.length > 9 ? CROIX[Math.round((g.axes[9] + 1) * 3.5)] ?? [] : []
  return { index: g.index, axes: [g.axes[0], g.axes[1], g.axes[2], g.axes[5] ?? 0], buttons: [...b, ...[12, 13, 14, 15].map((i) => ({ value: c.includes(i) || g.buttons[i + 2]?.value ? 1 : 0 }))] }
}
const remue = (g) => g.buttons.some((q) => q.value > 0.3) || Math.abs(g.axes[0]) > 0.4 || Math.abs(g.axes[1]) > 0.4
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
export function activer(oui) { actif = oui; touches.clear(); appuis.clear(); if (!oui && document.pointerLockElement) document.exitPointerLock() }
export function lire(dt, aPied) {
  const t = (...c) => (c.some((x) => touches.has(x)) ? 1 : 0), vu = (c) => appuis.has(c)
  const av = t('KeyW', 'ArrowUp'), ar = t('KeyS', 'ArrowDown')
  const e = { gaz: av, frein: ar, dir: t('KeyA', 'ArrowLeft') - t('KeyD', 'ArrowRight'), pitch: av - ar, stick: 0, vrille: t('KeyA', 'ArrowLeft') - t('KeyD', 'ArrowRight'), stickY: 0, roll: t('KeyQ'), style: !!t('KeyE'), saut: !!t('Space'), nitro: vu('ShiftLeft') || vu('ShiftRight'), poing: vu('clicG'), tir: !!t('clicG'), reprendre: vu('KeyT'), muet: vu('m'), menu: vu('KeyH') || vu('Escape') }
  appuis.clear(); souris.depuis += dt
  const pads = [...(navigator.getGamepads?.() ?? [])].filter((g) => g?.connected).map(standard).filter(Boolean), m = pads.find(remue) ?? pads.find((g) => g.index === derniere) ?? pads[0] ?? null
  if (m) derniere = m.index
  manette.presente = !!m
  if (m && actif) {
    const b = (i) => m.buttons[i]?.value ?? 0, zm = (v) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84), neuf = (i) => { const a = b(i) > 0.5, n = a && !boutons[i]; boutons[i] = a; return n }
    const x = zm(m.axes[0]), y = zm(m.axes[1])
    if (x || y || m.buttons.some((q) => q.value > 0.3)) manette.utilisee = true
    e.gaz = Math.max(e.gaz, aPied ? Math.max(0, -y) : b(7)); e.frein = Math.max(e.frein, aPied ? Math.max(0, y) : b(6))
    e.dir ||= -x; e.stick = Math.abs(y) > 0.3 ? -Math.sign(y) * Math.min(1, (Math.abs(y) - 0.3) / 0.5) : 0; e.stickY = Math.abs(x) > 0.45 ? -Math.sign(x) * Math.min(1, (Math.abs(x) - 0.45) / 0.4) : 0; e.roll ||= b(4) > 0.5 ? 1 : 0; e.style ||= b(5) > 0.5; e.saut ||= b(0) > 0.5
    e.tir ||= b(2) > 0.5; e.nitro ||= neuf(1); e.poing ||= neuf(2)
    e.menu = neuf(9) || e.menu; e.reprendre = neuf(8) || e.reprendre
    const cx = zm(m.axes[2]), cy = zm(m.axes[3]); if (cx || cy) { souris.dx += cx * dt * 1100; souris.dy += cy * dt * 700; souris.depuis = 0 }
  }
  return e
}
