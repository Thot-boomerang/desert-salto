// Petits dessins des pouvoirs, pour la case en haut de l'écran.
const d = {
  nitro: '<path d="M17 14h14v26a4 4 0 0 1-4 4h-6a4 4 0 0 1-4-4z" fill="#2f8cff"/><path d="M20 14V9h8v5M18 6h12" stroke="#dfe9f5" stroke-width="3" fill="none"/><path d="m26 20-6 9h5l-3 9 8-12h-5l3-6z" fill="#fff"/>',
  x2: '<text x="24" y="34" text-anchor="middle" font-family="Impact" font-size="30" fill="#ff4fa8">×2</text>',
  mitrailleuse: '<path d="M4 20h28v8H4z" fill="#c8ccd4"/><path d="M4 23h28M4 26h28" stroke="#5a606c" stroke-width="1.4"/><path d="M28 16h15v15H33l-2 9h-6l3-12z" fill="#4a5262"/><path d="M20 28h7v9h-7z" fill="#ffc232"/>',
  roquette: '<path d="M8 40 14 30l4 4z" fill="#ffb13a"/><path d="M13 29 32 10l6 6-19 19z" fill="#6f8048"/><path d="M32 10 43 5l-5 11z" fill="#ff4b26"/><path d="m16 26-8 1 6 6zM22 32l-1 8-6-6z" fill="#46532c"/>',
  chercheuse: '<circle cx="24" cy="24" r="17" fill="none" stroke="#ff4030" stroke-width="3.5"/><path d="M24 2v11M24 35v11M2 24h11M35 24h11" stroke="#ff4030" stroke-width="3.5"/><path d="m18 32 3-10 9-6-3 11z" fill="#ffd9c8"/>',
  premier: '<path d="m7 15 9 8 8-14 8 14 9-8-4 22H11z" fill="#ffc232"/><circle cx="24" cy="29" r="4" fill="#2f8cff"/><path d="M11 41h26" stroke="#2f8cff" stroke-width="4"/>',
  banane: '<path d="M12 7c-2 19 7 32 27 33 3 0 4-4 1-5C27 32 20 23 18 7c-1-3-5-3-6 0z" fill="#ffd93a"/><path d="M12 9c-1-4 5-5 6-1l1 5-6 1zM37 40c4 1 6-3 3-5z" fill="#6b4a12"/>',
  bombe: '<circle cx="21" cy="29" r="15" fill="#23262e"/><path d="m29 16 5-5c3-3 6-2 8 0" stroke="#d8c49a" stroke-width="3" fill="none"/><circle cx="42" cy="11" r="4" fill="#ff8a2a"/><circle cx="15" cy="23" r="4" fill="#78808f"/>',
  etoile: '<path d="m24 3 6.300 13.500 14.700 1.700-11 10 3 14.600L24 35.500l-13 7.300 3-14.600-11-10 14.700-1.700z" fill="#ffe04a" stroke="#ff9d1c" stroke-width="2"/><path d="M19 21v6M29 21v6" stroke="#3a2508" stroke-width="3" stroke-linecap="round"/>',
  foudre: '<path d="M28 2 9 27h12l-4 19 21-27H25z" fill="#ffe94a" stroke="#ff9d1c" stroke-width="2"/>',
  turbo3: '<path d="M8 38V22l8-10 8 10v16l-8-5zM24 38V22l8-10 8 10v16l-8-5z" fill="#49a5ff"/><path d="m11 40 5 6 5-6M27 40l5 6 5-6" fill="#ff8a2a"/><circle cx="16" cy="23" r="3" fill="#fff"/><circle cx="32" cy="23" r="3" fill="#fff"/>',
  bouclier: '<path d="M24 4 41 10v13c0 11-7 18-17 22C14 41 7 34 7 23V10z" fill="#38d0e8"/><path d="M24 9v31c-7-3-12-9-12-17v-9z" fill="#b8f4ff"/>',
  encre: '<path d="M24 5c10 0 15 7 15 15 0 5 6 6 5 12-1 4-6 4-8 1 0 7-7 8-8 2-2 9-9 9-9 0-3 5-9 3-8-4-5 2-9-4-5-8 3-3 3-6 3-9C9 11 15 5 24 5z" fill="#3a2a5c"/><circle cx="18" cy="19" r="4" fill="#fff"/><circle cx="30" cy="19" r="4" fill="#fff"/><path d="M18 19h1M30 19h1" stroke="#000" stroke-width="3" stroke-linecap="round"/>',
  ressort: '<path d="M10 42h28M12 37l24-5M12 30l24-5M12 23l24-5" stroke="#5be07a" stroke-width="4.500" stroke-linecap="round"/><path d="m24 2 9 11H15z" fill="#fff"/>'
}
export const icone = (t) => `<svg viewBox="0 0 48 48" aria-hidden="true">${d[t] ?? ''}</svg>`
