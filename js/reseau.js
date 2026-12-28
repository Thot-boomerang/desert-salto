// Le multijoueur : le navigateur de l'hôte fait serveur, les autres s'y connectent directement (WebRTC, mise en relation par PeerJS).
import { MOTOS, TETES } from './avatar.js'
import { FURIES } from './furies.js'
export const MAX_JOUEURS = 6, TOTAL = 10 // les bots complètent jusqu'à 10 sur la map
const BOTS = [['Biscotte', 4], ['Turbo', 1], ['Mochi', 2], ['Kevin', 3], ['Patate', 5], ['Rocky', 6], ['Nugget', 7], ['Pixel', 8], ['Gaston', 9]].map(([nom, tete], i) => ({ id: `bot-${i + 2}`, nom: `Bot ${nom}`, moto: (i * 3 + 1) % 10, tete, numero: i + 2, score: 0 }))
export const estBot = (id) => id.startsWith('bot-')
const PREFIXE = 'desert-salto-', SILENCE = 15000

const nb = (v, max = 1e7) => (Number.isFinite(v) ? Math.max(-max, Math.min(max, v)) : 0)
const vec = (a, n) => Array.from({ length: n }, (_, i) => nb(Array.isArray(a) ? a[i] : 0))
const ent = (v, max) => Math.max(0, Math.min(max, Math.trunc(nb(v))))
const txt = (v, l) => String(v ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e]/g, '').trim().slice(0, l)
export const profilPropre = (p) => ({ nom: txt(p?.nom, 16) || 'Pilote', moto: ent(p?.moto, MOTOS.length - 1), tete: ent(p?.tete, TETES.length - 1) })
const joueurPropre = (j) => ({ ...profilPropre(j), id: txt(j?.id, 60), numero: Math.max(1, ent(j?.numero, TOTAL)), score: ent(j?.score, 1e7) })
const liste = (l) => (Array.isArray(l) ? l.slice(0, TOTAL).map(joueurPropre) : [])
// Tout ce qui arrive d'un autre navigateur est remis en forme ici, jamais cru sur parole.
const LIRE = {
  bonjour: (m) => profilPropre(m.profil),
  bienvenue: (m) => ({ id: txt(m.id, 60), phase: m.phase === 'jeu' ? 'jeu' : 'salon', reste: nb(m.reste), tours: (Array.isArray(m.tours) ? m.tours.slice(0, 400) : []).map((v) => ent(v, 99999)), joueurs: liste(m.joueurs) }),
  joueurs: (m) => ({ joueurs: liste(m.joueurs) }),
  depart: (m) => ({ duree: ent(m.duree, 3600) }), temps: (m) => ({ reste: nb(m.reste) }), fin: (m) => ({ joueurs: liste(m.joueurs) }), plein: () => ({}),
  s: (m) => ({ t: nb(m.t, 1e13), m: ent(m.m, 5), p: vec(m.p, 3), q: vec(m.q, 4), v: vec(m.v, 3), d: nb(m.d, 1), o: ent(m.o, 7), f: ent(m.f, FURIES.length), ft: Math.max(0, nb(m.ft, 1)), r: vec(m.r, 3), h: nb(m.h, 100), c: nb(m.c, 1), n: ent(m.n, 1e7), i: !!m.i, g: nb(m.g, 1), z: !!m.z, u: !!m.u, w: ent(m.w, 2), y: ent(m.y, 7) }),
  coup: (m) => ({ a: txt(m.a, 60), g: ent(m.g, 4), d: vec(m.d, 2).map((v) => Math.max(-1, Math.min(1, v))), c: m.c < 0 ? -1 : 1 }),
  tir: (m) => ({ a: txt(m.a, 60), g: ent(m.g, 4), p: vec(m.p, 3), v: vec(m.v, 3) }),
  tombe: (m) => ({ par: txt(m.par, 60) }), objet: (m) => ({ n: ent(m.n, 1999), g: ent(m.g, 99999) }),
  effet: (m) => ({ g: ent(m.g, 1) }), piege: (m) => ({ n: ent(m.n, 1e7), p: vec(m.p, 3) }), finpiege: (m) => ({ n: ent(m.n, 1e7) })
}
const DU_JOUEUR = new Set(['s', 'coup', 'tir', 'tombe', 'objet', 'effet', 'piege', 'finpiege'])
const lire = (m) => (m && typeof m === 'object' && Object.hasOwn(LIRE, m.k) ? { ...LIRE[m.k](m), k: m.k } : null)

// shortcut: pas de relais (les gratuits sans compte ne répondent plus), en prendre un si un pote reste bloqué par sa box.
const OPTIONS = { config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] } }

export class Reseau {
  constructor(recevoir) { this.recevoir = recevoir; this.liens = new Map(); this.joueurs = []; this.hote = false; this.id = '' }

  creer(profil, etat) { // etat() : { phase, reste } pour ceux qui arrivent
    this.hote = true
    this.code = Array.from(crypto.getRandomValues(new Uint8Array(6)), (v) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[v % 31]).join('')
    return new Promise((ok, non) => {
      const p = this.peer = new Peer(PREFIXE + this.code, OPTIONS)
      p.on('open', (id) => { if (this.id) return; this.id = id; this.joueurs = [{ ...profil, id, numero: 1, score: 0 }]; this.completer(); ok(this.code) })
      p.on('error', (e) => { if (!this.id) non(new Error('Impossible d’ouvrir le serveur. Vérifie ta connexion et réessaie.')); else console.warn(e) })
      p.on('disconnected', () => setTimeout(() => { if (!p.destroyed) p.reconnect() }, 1500)) // sinon plus personne ne pourrait entrer
      p.on('connection', (c) => {
        c.on('data', (brut) => {
          const m = lire(brut); if (!m) return
          c.vu = performance.now()
          if (m.k === 'bonjour') {
            if (this.liens.has(c.peer)) return
            const pris = this.joueurs.filter((j) => !estBot(j.id)).map((j) => j.numero), numero = [1, 2, 3, 4, 5, 6].find((n) => !pris.includes(n))
            if (!numero) { c.send({ k: 'plein' }); return setTimeout(() => c.close(), 800) }
            this.liens.set(c.peer, c); this.joueurs.push({ nom: m.nom, moto: m.moto, tete: m.tete, id: c.peer, numero, score: 0 }); this.completer()
            c.send({ k: 'bienvenue', id: c.peer, joueurs: this.joueurs, ...etat() }); this.annoncer()
          } else if (this.liens.has(c.peer) && DU_JOUEUR.has(m.k)) {
            m.i_ = c.peer
            if (m.k === 's') { const j = this.joueurs.find((j) => j.id === c.peer); if (j) j.score = m.n }
            for (const [id, l] of this.liens) if (id !== c.peer) l.send(m)
            this.recevoir(m, c.peer)
          }
        })
        const partir = () => { if (this.liens.get(c.peer) !== c) return; this.liens.delete(c.peer); this.joueurs = this.joueurs.filter((j) => j.id !== c.peer); this.annoncer() }
        c.on('close', partir); c.on('error', partir)
        c.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') partir() })
      })
      setInterval(() => { for (const c of this.liens.values()) if (performance.now() - c.vu > SILENCE) c.close() }, 3000)
    })
  }
  // Un bot par numéro libre : quelqu'un arrive, son bot s'en va ; quelqu'un part, le bot revient.
  completer() { const h = this.joueurs.filter((j) => !estBot(j.id)); this.joueurs = [...h, ...BOTS.filter((b) => !h.some((j) => j.numero === b.numero)).map((b) => this.joueurs.find((j) => j.id === b.id) ?? { ...b })] }
  annoncer() { this.completer(); const m = { k: 'joueurs', joueurs: this.joueurs }; this.envoyer(m); this.recevoir(m) }

  rejoindre(code, profil) {
    return new Promise((ok, non) => {
      const p = this.peer = new Peer(OPTIONS); let entre = false
      const rater = (t) => { clearTimeout(delai); if (!entre) { non(new Error(t)); p.destroy() } }
      const delai = setTimeout(() => rater('Le serveur ne répond pas. Vérifie que l’hôte a la page ouverte. Si oui, ta box bloque sûrement la connexion : essaie avec le partage de connexion de ton téléphone.'), 20000)
      p.on('error', (e) => rater(e.type === 'peer-unavailable' ? 'Ce serveur n’existe plus. Demande un nouveau lien à l’hôte.' : 'Connexion impossible. Vérifie ta connexion et réessaie.'))
      p.on('open', () => {
        const c = p.connect(PREFIXE + code, { reliable: false, serialization: 'json' })
        c.on('open', () => c.send({ k: 'bonjour', profil }))
        const perdu = () => { if (!entre) return rater('Connexion bloquée, sûrement par ta box ou celle de l’hôte. Essaie avec le partage de connexion de ton téléphone.'); if (!this.fini) { this.fini = true; this.recevoir({ k: 'perdu' }) } }
        c.on('close', perdu); c.on('iceStateChanged', (s) => { if (s === 'failed') perdu() })
        c.on('data', (brut) => {
          const m = lire(brut); if (!m) return
          c.vu = performance.now()
          if (m.k === 'plein') return rater('Le serveur est complet (6 joueurs).')
          if (m.k === 'bienvenue') { entre = true; clearTimeout(delai); this.id = m.id; this.liens.set('hote', c); setInterval(() => { if (performance.now() - c.vu > SILENCE) perdu() }, 3000); ok(m) }
          if (m.joueurs) this.joueurs = m.joueurs
          if (m.k !== 'bienvenue') this.recevoir(m, txt(brut.i_, 60))
        })
      })
    })
  }
  envoyer(m) {
    this.surEnvoi?.(m)
    for (const c of this.liens.values()) {
      // Liaison saturée : on saute une position plutôt que d'accumuler du retard.
      if (c.open && !(m.k === 's' && c.dataChannel?.bufferedAmount > 60000)) c.send(m)
    }
  }
}
