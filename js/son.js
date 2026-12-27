// Tous les sons sont fabriqués à la volée, aucun fichier.
let ctx, sortie, bruit
export function demarrerSon() {
  if (ctx) return ctx.resume()
  ctx = new AudioContext(); sortie = ctx.createDynamicsCompressor(); const g = ctx.createGain(); g.gain.value = 0.55; sortie.connect(g).connect(ctx.destination); sortie.volume = g
  bruit = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = bruit.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
}
export function couper() { if (!ctx) return false; const g = sortie.volume.gain; g.value = g.value > 0 ? 0 : 0.55; return g.value === 0 }
export class Moteur {
  constructor() {
    if (!ctx) return
    const o = (type) => { const x = ctx.createOscillator(); x.type = type; x.start(); return x }
    this.a = o('sawtooth'); this.b = o('square'); this.lfo = o('square'); this.f = ctx.createBiquadFilter(); this.f.type = 'lowpass'; this.f.Q.value = 2
    this.g = ctx.createGain(); this.g.gain.value = 0; this.am = ctx.createGain(); this.am.gain.value = 0.7; const p = ctx.createGain(); p.gain.value = 0.3; this.lfo.connect(p).connect(this.am.gain)
    const mb = ctx.createGain(); mb.gain.value = 0.5; this.pan = ctx.createStereoPanner()
    this.a.connect(this.f); this.b.connect(mb).connect(this.f); this.f.connect(this.am).connect(this.g).connect(this.pan).connect(sortie)
  }
  regler(regime, volume, pan = 0) {
    if (!this.g) return
    const t = ctx.currentTime, f = 34 + regime * 118 + Math.random() * 2
    for (const [p, v] of [[this.a.frequency, f], [this.b.frequency, f / 2], [this.lfo.frequency, f / 4], [this.f.frequency, 220 + regime * 1700], [this.g.gain, volume * (0.07 + regime * 0.13)], [this.pan.pan, pan]]) p.setTargetAtTime(v, t, 0.04)
  }
  arreter() { if (this.g) for (const o of [this.a, this.b, this.lfo]) o.stop() }
}
function souffle(duree, freq, vol, type = 'lowpass', fin = freq) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime
  s.buffer = bruit; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(fin, t + duree); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + duree)
  s.connect(f).connect(g).connect(sortie); s.start(t, Math.random()); s.stop(t + duree)
}
function note(f, duree, vol, type = 'triangle', retard = 0, fin = f) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + retard
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(fin, t + duree); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + duree); o.connect(g).connect(sortie); o.start(t); o.stop(t + duree)
}
const SONS = {
  pose: (v) => { note(95, 0.18, 0.5 * v, 'sine', 0, 40); souffle(0.22, 700, 0.35 * v) },
  chute: () => { souffle(0.5, 1400, 0.7, 'lowpass', 200); note(120, 0.3, 0.6, 'sine', 0, 35); souffle(0.25, 3200, 0.2, 'bandpass') },
  coup: () => { souffle(0.12, 1800, 0.7, 'lowpass', 300); note(170, 0.14, 0.6, 'sine', 0, 60) }, vent: () => souffle(0.18, 900, 0.25, 'bandpass', 2400),
  choc: () => { souffle(0.18, 2600, 0.5, 'bandpass'); note(110, 0.15, 0.5, 'sine', 0, 50) }, nitro: () => souffle(1.6, 500, 0.6, 'bandpass', 3000), grind: () => souffle(0.4, 4200, 0.3, 'bandpass'),
  objet: () => { note(660, 0.12, 0.3); note(990, 0.22, 0.3, 'triangle', 0.09) }, figure: (v) => [0, 4, 7, 12].slice(0, 2 + Math.round(v * 2)).forEach((n, i) => note(440 * 2 ** (n / 12), 0.25, 0.22, 'triangle', i * 0.07)),
  bois: () => { souffle(0.16, 2400, 0.8, 'bandpass', 700); souffle(0.3, 500, 0.6); note(150, 0.1, 0.4, 'square', 0, 70) }, klaxon: () => { note(370, 0.5, 0.18, 'sawtooth'); note(466, 0.5, 0.18, 'sawtooth') },
  pleine: () => [0, 7, 12, 19, 24].forEach((n, i) => note(330 * 2 ** (n / 12), 0.3, 0.25, 'square', i * 0.06)), furie: () => { souffle(1.3, 300, 0.8, 'bandpass', 5000); [0, 3, 7, 12].forEach((n) => note(220 * 2 ** (n / 12), 1.2, 0.14, 'sawtooth', 0, 440 * 2 ** (n / 12))) },
  tir: (v) => { souffle(0.08, 2600, 0.5 * v, 'lowpass', 300); note(190, 0.06, 0.35 * v, 'square', 0, 60) }, fusee: (v) => { souffle(0.7, 2600, 0.8 * v, 'bandpass', 500); note(90, 0.2, 0.6 * v, 'sine', 0, 40) }, vide: () => souffle(0.05, 3000, 0.3, 'bandpass'),
  vise: () => note(880, 0.06, 0.2, 'square'), verrou: () => { note(1320, 0.09, 0.25, 'square'); note(1320, 0.16, 0.25, 'square', 0.12) }, alerte: () => note(1050, 0.06, 0.22, 'square', 0, 900),
  boum: (v) => { souffle(1.1, 900, v, 'lowpass', 60); note(80, 0.7, 0.9 * v, 'sine', 0, 26) },
  defile: () => note(700 + Math.random() * 500, 0.05, 0.16, 'square'), gagne: () => [0, 4, 7, 12, 16].forEach((n, i) => note(523 * 2 ** (n / 12), 0.16, 0.22, 'square', i * 0.05)),
  bouclier: () => { note(900, 0.4, 0.4, 'sine', 0, 300); souffle(0.3, 3500, 0.3, 'bandpass', 900) }, ressort: () => note(180, 0.45, 0.5, 'triangle', 0, 900), foudre: () => { souffle(1.4, 5000, 1, 'lowpass', 90); note(60, 1, 0.7, 'sawtooth', 0, 30) },
  etoile: () => [0, 4, 7, 12, 7, 4, 0, 4, 7, 12].forEach((n, i) => note(660 * 2 ** (n / 12), 0.11, 0.2, 'square', i * 0.09)), glisse: () => note(1200, 0.5, 0.4, 'sine', 0, 200), encre: () => { souffle(0.3, 500, 0.8, 'lowpass', 120); note(200, 0.3, 0.4, 'sine', 0, 70) },
  tole: () => { souffle(0.25, 2800, 0.5, 'bandpass', 900); note(320, 0.3, 0.3, 'square', 0, 90) }, mou: () => { souffle(0.18, 700, 0.7, 'lowpass', 150); note(130, 0.12, 0.4, 'sine', 0, 60) }, terre: () => { souffle(0.22, 4200, 0.6, 'bandpass', 1800); note(1500, 0.08, 0.15, 'triangle', 0.03) },
  bip: () => note(520, 0.15, 0.35, 'square'), go: () => note(1040, 0.5, 0.35, 'square'), demarre: () => { souffle(0.25, 300, 0.7); note(45, 0.4, 0.5, 'sawtooth', 0.05, 90) }, fin: () => [0, 4, 7, 12, 16].forEach((n, i) => note(330 * 2 ** (n / 12), 0.5, 0.25, 'triangle', i * 0.13))
}
export const jouer = (nom, v = 1) => { if (ctx && ctx.state === 'running') SONS[nom]?.(v) }
