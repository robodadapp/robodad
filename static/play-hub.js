/* RoboDad Play hub: the Play sheet as a game hub.
 * Your player card (level, XP, play streak), today's three quests and the daily chest, the weekly challenge,
 * then every game sorted into Quick Play, Brain & Logic and Word Adventures, each with its own drawn card.
 * Progress comes from window.RoboXP (static/robo-xp.js). Buttons carry data-go, so index.html's Play sheet
 * opens the game and brings you back to Play when you close it, the same way the old tiles did.
 * index.html calls PlayHub.render() whenever the Play sheet opens. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
  const safeNo = () => { const n = new Date(); return Math.floor((Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) - Date.UTC(2026, 10, 16)) / 86400000) + 1; };

  // ---------- the drawings: one little scene per game (viewBox 0 0 160 96) ----------
  const ART = {
    chess: `<svg viewBox="0 0 160 96" aria-hidden="true"><defs><linearGradient id="phc1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3B2A7A"/><stop offset="1" stop-color="#171236"/></linearGradient></defs>
      <rect width="160" height="96" fill="url(#phc1)"/><g opacity=".9">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path d="M${20 + i * 15} 96 L${44 + i * 9} 66 L${53 + i * 9} 66 L${35 + i * 15} 96Z" fill="${i % 2 ? "#E9E1FF" : "#6D5BC9"}"/>`).join("")}</g>
      <path d="M0 66 H160" stroke="#B8A8FF" stroke-opacity=".5"/><circle cx="132" cy="20" r="9" fill="#FFE27A" opacity=".9"/>
      <g transform="translate(46 10)"><path d="M8 54 h34 v-6 h-3 c-1-10-3-15-1-24 c-4-9-13-13-21-11 l-3-6 -4 7 c-5 4-9 10-9 16 l6 4 7-5 c1 6-2 11-6 19 h-0z" fill="#F5F1FF" stroke="#2A1F5C" stroke-width="2.5" stroke-linejoin="round"/><circle cx="21" cy="17" r="2" fill="#2A1F5C"/></g>
      <g transform="translate(92 6)"><path d="M10 58 h26 v-6 h-3 l-3-22 h4 v-5 h-6 l3-6 h-4 v-4 h-3 v4 h-4 l3 6 h-6 v5 h4 l-3 22 h-3z" fill="#2A1F5C" stroke="#E9E1FF" stroke-width="2"/></g></svg>`,
    tiles: `<svg viewBox="0 0 160 96" aria-hidden="true"><rect width="160" height="96" fill="#0E3B2E"/>
      <g stroke="#1E6B52" stroke-width="1">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => `<path d="M${i * 16} 0 V96 M0 ${i * 16} H160"/>`).join("")}</g>
      ${[["D", 2, 30, 28, -8], ["A", 1, 66, 22, 4], ["D", 2, 102, 30, -3]].map(([l, p, x, y, r]) => `<g transform="translate(${x} ${y}) rotate(${r} 16 18)"><rect width="32" height="36" rx="5" fill="#C9F27A" stroke="#5D8A1A" stroke-width="2"/><rect y="30" width="32" height="6" rx="3" fill="#9BCB45"/><text x="15" y="25" text-anchor="middle" font-size="22" font-weight="900" fill="#1D3A05" font-family="Nunito,sans-serif">${l}</text><text x="27" y="31" text-anchor="middle" font-size="8" font-weight="900" fill="#1D3A05">${p}</text></g>`).join("")}
      <rect x="6" y="6" width="22" height="14" rx="3" fill="#B8336A"/><text x="17" y="16" text-anchor="middle" font-size="8" font-weight="900" fill="#fff">3W</text></svg>`,
    run: `<svg viewBox="0 0 160 96" aria-hidden="true"><defs><linearGradient id="phr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF8A3D"/><stop offset="1" stop-color="#C2185B"/></linearGradient></defs>
      <rect width="160" height="96" fill="url(#phr)"/><path d="M10 80 C40 60 60 88 90 66 S140 40 152 18" fill="none" stroke="#FFE9C7" stroke-width="3" stroke-dasharray="2 8" stroke-linecap="round"/>
      ${[[18, 76], [50, 70], [82, 70], [116, 48]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="9" fill="#fff"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="10" font-weight="900" fill="#C2185B">${i + 1}</text>`).join("")}
      <circle cx="146" cy="20" r="12" fill="#2A0A1E" stroke="#FFD166" stroke-width="3"/><text x="146" y="25" text-anchor="middle" font-size="13" fill="#FFD166">★</text>
      <path d="M70 6 L56 34 h12 l-6 22 22-30 h-12 l8-20z" fill="#FFE066" stroke="#7A2E00" stroke-width="2" stroke-linejoin="round"/>
      <text x="12" y="22" font-size="16" fill="#fff">♥♥♥</text></svg>`,
    escape: `<svg viewBox="0 0 160 96" aria-hidden="true"><rect width="160" height="96" fill="#2B3440"/><path d="M14 30 L80 8 L146 30 V96 H14Z" fill="#46525F"/>
      <rect x="36" y="38" width="88" height="58" fill="#9AA6B2"/>${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="36" y="${40 + i * 9}" width="88" height="2" fill="#6B7783"/>`).join("")}
      <rect x="130" y="50" width="12" height="18" rx="2" fill="#1C232B" stroke="#F2B533"/>${[0, 1, 2].map((r) => [0, 1].map((c) => `<rect x="${132 + c * 5}" y="${53 + r * 5}" width="3" height="3" fill="#F2B533"/>`).join("")).join("")}
      <rect x="44" y="18" width="72" height="14" rx="3" fill="#111" stroke="#5EEA9A"/><text x="80" y="29" text-anchor="middle" font-size="10" font-weight="900" fill="#5EEA9A" font-family="monospace" letter-spacing="3">1 _ _ _</text></svg>`,
    duel: `<svg viewBox="0 0 160 96" aria-hidden="true"><defs><linearGradient id="phd" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3A1C71"/><stop offset=".5" stop-color="#D76D77"/><stop offset="1" stop-color="#3A1C71"/></linearGradient></defs>
      <rect width="160" height="96" fill="url(#phd)"/><g stroke="#2A0A2E" stroke-width="2.5" stroke-linecap="round">
      <path d="M44 80 L104 20" stroke="#E8ECF5" stroke-width="6"/><path d="M116 80 L56 20" stroke="#E8ECF5" stroke-width="6"/><path d="M38 70 l16 16 M122 70 l-16 16" stroke="#FFD166" stroke-width="5"/></g>
      <text x="80" y="58" text-anchor="middle" font-size="24" font-weight="900" fill="#FFE066" stroke="#2A0A2E" stroke-width="1.5" font-family="Nunito,sans-serif">VS</text>
      <rect x="10" y="10" width="44" height="7" rx="3.5" fill="#2A0A2E"/><rect x="11" y="11" width="30" height="5" rx="2.5" fill="#5EEA9A"/>
      <rect x="106" y="10" width="44" height="7" rx="3.5" fill="#2A0A2E"/><rect x="107" y="11" width="16" height="5" rx="2.5" fill="#FF6B6B"/>
      <text x="12" y="88" font-size="11" fill="#fff" font-weight="900">Aa</text><text x="134" y="88" font-size="11" fill="#fff" font-weight="900">Zz</text></svg>`,
    tm: `<svg viewBox="0 0 160 96" aria-hidden="true"><rect width="160" height="96" fill="#0E1124"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<circle cx="${(i * 37) % 160}" cy="${(i * 23) % 96}" r="1" fill="#fff" opacity=".6"/>`).join("")}
      <g transform="translate(112 48)"><circle r="34" fill="none" stroke="#4FD8FF" stroke-width="3" stroke-dasharray="40 14" opacity=".8"/><circle r="24" fill="none" stroke="#B48CFF" stroke-width="3" stroke-dasharray="26 10"/><circle r="14" fill="#4FD8FF" opacity=".25"/><text y="6" text-anchor="middle" font-size="16">🚀</text></g>
      <g transform="translate(44 52)"><path d="M-34 22 A36 36 0 0 1 34 22" fill="none" stroke="#2C3460" stroke-width="9" stroke-linecap="round"/><path d="M-34 22 A36 36 0 0 1 34 22" fill="none" stroke="#F5B04A" stroke-width="3" stroke-linecap="round"/>
      <path d="M0 22 L14 -6" stroke="#FF5A6E" stroke-width="3.5" stroke-linecap="round"/><circle cy="22" r="5" fill="#fff"/><text x="-30" y="-2" font-size="7" font-weight="900" fill="#F5B04A">PAST</text><text x="12" y="-14" font-size="7" font-weight="900" fill="#4FD8FF">FUTURE</text></g></svg>`,
    pairs: `<svg viewBox="0 0 160 96" aria-hidden="true"><rect width="160" height="96" fill="#E9EEF7"/><rect x="40" y="-6" width="80" height="108" rx="12" fill="#1C2438"/><rect x="45" y="6" width="70" height="84" rx="4" fill="#F4F7FC"/>
      <rect x="50" y="14" width="44" height="14" rx="7" fill="#fff" stroke="#C9D3E6"/><rect x="55" y="19" width="30" height="4" rx="2" fill="#9AA6C0"/>
      <rect x="66" y="34" width="44" height="14" rx="7" fill="#3E8ED0"/><rect x="71" y="39" width="30" height="4" rx="2" fill="#fff"/>
      <rect x="66" y="54" width="44" height="14" rx="7" fill="#2E8B57"/><text x="88" y="64" text-anchor="middle" font-size="9" fill="#fff" font-weight="900">✓ sent</text>
      <rect x="50" y="74" width="34" height="12" rx="6" fill="#fff" stroke="#C9D3E6"/><text x="67" y="83" text-anchor="middle" font-size="8">👍</text>
      <text x="16" y="34" font-size="22">⏰</text><text x="126" y="72" font-size="20">💬</text></svg>`,
    spot: `<svg viewBox="0 0 160 96" aria-hidden="true"><rect width="160" height="96" fill="#2F3345"/><rect y="18" width="160" height="18" fill="#3A3F52"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<rect x="${i * 20}" y="18" width="10" height="18" fill="#454B61"/>`).join("")}
      <g transform="translate(54 6) rotate(-6)"><rect width="56" height="26" rx="5" fill="#FFF8E1" stroke="#F2B533" stroke-width="2"/><rect x="7" y="8" width="40" height="3" rx="1.5" fill="#9A7B2F"/><rect x="7" y="15" width="28" height="3" rx="1.5" fill="#9A7B2F"/></g>
      ${[["≈", "#3E8ED0", 10], ["=", "#B8336A", 60], ["⚙", "#2E8B57", 110]].map(([g, c, x]) => `<path d="M${x} 52 h40 l-4 40 h-32z" fill="${c}"/><rect x="${x - 3}" y="48" width="46" height="7" rx="3" fill="${c}" opacity=".8"/><text x="${x + 20}" y="80" text-anchor="middle" font-size="20" font-weight="900" fill="#fff">${g}</text>`).join("")}</svg>`,
    finish: `<svg viewBox="0 0 160 96" aria-hidden="true"><rect width="160" height="96" fill="#14532D"/>
      ${[["🐟", 8, "#22C55E"], ["🌊", 44, "#16A34A"], ["🐦", 84, "#22C55E"], ["?", 120, "#FACC15"]].map(([t, x, c]) => `<rect x="${x}" y="30" width="32" height="36" rx="8" fill="${c}" stroke="#052E16" stroke-width="2"/><text x="${x + 16}" y="55" text-anchor="middle" font-size="18" font-weight="900" fill="#052E16">${t}</text>`).join("")}
      <text x="40" y="54" text-anchor="middle" font-size="10" font-weight="900" fill="#BBF7D0">:</text><text x="80" y="54" text-anchor="middle" font-size="10" font-weight="900" fill="#BBF7D0">::</text><text x="116" y="54" text-anchor="middle" font-size="10" font-weight="900" fill="#BBF7D0">:</text>
      <text x="80" y="18" text-anchor="middle" font-size="9" font-weight="900" fill="#BBF7D0" letter-spacing="2">FISH : WATER :: BIRD : ?</text></svg>`,
    daily: `<svg viewBox="0 0 160 96" aria-hidden="true"><rect width="160" height="96" fill="#1D4ED8"/><rect x="44" y="12" width="72" height="72" rx="10" fill="#fff"/><rect x="44" y="12" width="72" height="20" rx="10" fill="#EF4444"/><rect x="44" y="24" width="72" height="8" fill="#EF4444"/>
      <text x="80" y="27" text-anchor="middle" font-size="10" font-weight="900" fill="#fff">TODAY</text><text x="80" y="70" text-anchor="middle" font-size="32" font-weight="900" fill="#1D4ED8">×2</text><text x="20" y="40" font-size="18">✨</text><text x="126" y="80" font-size="18">🧠</text></svg>`,
    blitz: `<svg viewBox="0 0 160 96" aria-hidden="true"><rect width="160" height="96" fill="#111827"/><circle cx="80" cy="50" r="34" fill="#1F2937" stroke="#FBBF24" stroke-width="4"/><path d="M80 50 V24" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M80 50 L98 60" stroke="#FBBF24" stroke-width="4" stroke-linecap="round"/>
      <path d="M80 16 A34 34 0 0 1 112 38" fill="none" stroke="#EF4444" stroke-width="6"/><text x="80" y="92" text-anchor="middle" font-size="10" font-weight="900" fill="#FBBF24" letter-spacing="2">60 SECONDS</text>
      ${[[18, 20], [30, 60], [130, 24], [140, 64]].map(([x, y]) => `<rect x="${x}" y="${y}" width="10" height="10" rx="2" fill="#FDE68A"/>`).join("")}</svg>`,
    // Word Blaster: letter meteors, the word being spelled on the ground
    blastWords: `<svg viewBox="0 0 160 96" aria-hidden="true"><defs><linearGradient id="phblastWords" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E0A24"/><stop offset="1" stop-color="#241048"/></linearGradient></defs>
      <rect width="160" height="96" fill="url(#phblastWords)"/>${[[20, 14], [64, 40], [130, 10], [150, 60], [10, 70]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#fff" opacity=".7"/>`).join("")}
      ${[["V", 30, 26, 10], ["I", 58, 40, 10], ["D", 104, 22, 10], ["Q", 132, 44, 10], ["V", 84, 50, 10]].map(([t, x, y, r]) => `<path d="M${x - r * 0.5} ${y - r * 0.3} L${x} ${y - r * 1.8} L${x + r * 0.5} ${y - r * 0.3}z" fill="#FFB547" opacity=".55"/><circle cx="${x}" cy="${y}" r="${r}" fill="#7C5BD0" stroke="#3A2A7A" stroke-width="3"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="${r > 15 ? 11 : 9}" font-weight="900" fill="#fff" font-family="Nunito,sans-serif">${t}</text>`).join("")}
      <path d="M0 80 H160 V96 H0z" fill="#3A2A7A"/><path d="M80 86 L80 70" stroke="#E8ECF5" stroke-width="5" stroke-linecap="round"/><circle cx="80" cy="86" r="8" fill="#E8ECF5"/><path d="M80 70 L84 50" stroke="#E9E1FF" stroke-width="2" stroke-dasharray="3 3"/>
      ${["B", "R", "A", "", ""].map((c, i) => `<rect x="${96 + i * 12}" y="84" width="10" height="10" rx="2" fill="${c ? "rgba(255,255,255,.2)" : "rgba(0,0,0,.35)"}"/><text x="${101 + i * 12}" y="92" text-anchor="middle" font-size="8" font-weight="900" fill="#fff" font-family="Nunito,sans-serif">${c}</text>`).join("")}<rect x="4" y="74" width="20" height="20" rx="5" fill="rgba(255,255,255,.12)" stroke="rgba(255,255,255,.4)" stroke-width="1.5"/><circle cx="14" cy="83" r="5.5" fill="#C9D3DC"/><circle cx="12" cy="82" r="1" fill="#1B1530"/><circle cx="16" cy="82" r="1" fill="#1B1530"/><path d="M11.5 85 Q14 87 16.5 85" stroke="#1B1530" stroke-width="1" fill="none"/></svg>`,
    // Maths Meteors: the wrong answers get shot, the right one heads for the reactor
    blastMaths: `<svg viewBox="0 0 160 96" aria-hidden="true"><defs><linearGradient id="phblastMaths" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1A0F08"/><stop offset="1" stop-color="#3A1D0B"/></linearGradient></defs>
      <rect width="160" height="96" fill="url(#phblastMaths)"/>${[[20, 14], [64, 40], [130, 10], [150, 60], [10, 70]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#fff" opacity=".7"/>`).join("")}
      ${[["81", 30, 30, 14], ["−5", 136, 22, 12]].map(([t, x, y, r]) => `<path d="M${x - r * 0.5} ${y - r * 0.3} L${x} ${y - r * 1.8} L${x + r * 0.5} ${y - r * 0.3}z" fill="#FFB547" opacity=".55"/><circle cx="${x}" cy="${y}" r="${r}" fill="#E08A0B" stroke="#7C2D12" stroke-width="3"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="${r > 15 ? 11 : 9}" font-weight="900" fill="#fff" font-family="Nunito,sans-serif">${t}</text>`).join("")}
      <g opacity=".9"><circle cx="112" cy="36" r="13" fill="none" stroke="#FFE066" stroke-width="2" stroke-dasharray="4 3"/><path d="M106 30 L118 42 M118 30 L106 42" stroke="#FFE066" stroke-width="3" stroke-linecap="round"/></g>
      <path d="M0 86 H160 V96 H0z" fill="#7C2D12"/><circle cx="80" cy="84" r="16" fill="#5EEA9A" opacity=".25"/><path d="M68 86 A12 12 0 0 1 92 86z" fill="#1B3A2A" stroke="#5EEA9A" stroke-width="2"/>
      <circle cx="80" cy="60" r="11" fill="#E08A0B" stroke="#5EEA9A" stroke-width="3"/><text x="80" y="64" text-anchor="middle" font-size="10" font-weight="900" fill="#fff" font-family="Nunito,sans-serif">24</text>
      <path d="M80 72 V78" stroke="#5EEA9A" stroke-width="2" stroke-dasharray="2 2"/><rect x="4" y="74" width="20" height="20" rx="5" fill="rgba(255,255,255,.12)" stroke="rgba(255,255,255,.4)" stroke-width="1.5"/><circle cx="14" cy="83" r="5.5" fill="#C9D3DC"/><circle cx="12" cy="82" r="1" fill="#1B1530"/><circle cx="16" cy="82" r="1" fill="#1B1530"/><path d="M11.5 85 Q14 87 16.5 85" stroke="#1B1530" stroke-width="1" fill="none"/></svg>`,
    // Phrase Meteors: the tractor beam pulls the next word in, a decoy waits to be shot
    blastPhrase: `<svg viewBox="0 0 160 96" aria-hidden="true"><defs><linearGradient id="phblastPhrase" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04161A"/><stop offset="1" stop-color="#0B3A40"/></linearGradient></defs>
      <rect width="160" height="96" fill="url(#phblastPhrase)"/>${[[20, 14], [64, 40], [130, 10], [150, 60], [10, 70]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#fff" opacity=".7"/>`).join("")}
      <path d="M78 74 L104 30 L124 40 L82 74z" fill="#7CF5FF" opacity=".28"/>
      ${[["bien", 114, 34, 15], ["Ça", 36, 26, 13], ["gato", 64, 46, 14]].map(([t, x, y, r]) => `<path d="M${x - r * 0.5} ${y - r * 0.3} L${x} ${y - r * 1.8} L${x + r * 0.5} ${y - r * 0.3}z" fill="#FFB547" opacity=".55"/><circle cx="${x}" cy="${y}" r="${r}" fill="#1FA89B" stroke="#0E5E57" stroke-width="3"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="${r > 15 ? 11 : 9}" font-weight="900" fill="#fff" font-family="Nunito,sans-serif">${t}</text>`).join("")}
      <path d="M0 80 H160 V96 H0z" fill="#0E5E57"/><path d="M80 86 L80 70" stroke="#E8ECF5" stroke-width="5" stroke-linecap="round"/><circle cx="80" cy="86" r="8" fill="#E8ECF5"/>
      <text x="122" y="91" text-anchor="middle" font-size="9" font-weight="900" fill="#fff" font-family="Nunito,sans-serif">Ça va ▢</text><rect x="4" y="74" width="20" height="20" rx="5" fill="rgba(255,255,255,.12)" stroke="rgba(255,255,255,.4)" stroke-width="1.5"/><circle cx="14" cy="83" r="5.5" fill="#C9D3DC"/><circle cx="12" cy="82" r="1" fill="#1B1530"/><circle cx="16" cy="82" r="1" fill="#1B1530"/><path d="M11.5 85 Q14 87 16.5 85" stroke="#1B1530" stroke-width="1" fill="none"/></svg>`,
    // Meteor Storm: all three kinds at once
    blastStorm: `<svg viewBox="0 0 160 96" aria-hidden="true"><defs><linearGradient id="phblastStorm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#120A2E"/><stop offset="1" stop-color="#3A1240"/></linearGradient></defs>
      <rect width="160" height="96" fill="url(#phblastStorm)"/>${[[20, 14], [64, 40], [130, 10], [150, 60], [10, 70]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="#fff" opacity=".7"/>`).join("")}
      ${[["A", 28, 26, 11, "#7C5BD0", "#3A2A7A"], ["7", 64, 46, 12, "#E08A0B", "#7C2D12"], ["Hola", 108, 24, 15, "#1FA89B", "#0E5E57"], ["Q", 140, 52, 10, "#7C5BD0", "#3A2A7A"], ["½", 46, 10, 9, "#E08A0B", "#7C2D12"]].map(([t, x, y, r, f, e]) => `<path d="M${x - r * 0.5} ${y - r * 0.3} L${x} ${y - r * 1.8} L${x + r * 0.5} ${y - r * 0.3}z" fill="#FFB547" opacity=".55"/><circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${e}" stroke-width="3"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="${r > 15 ? 11 : 9}" font-weight="900" fill="#fff" font-family="Nunito,sans-serif">${t}</text>`).join("")}
      <path d="M0 86 H160 V96 H0z" fill="#3A1240"/><path d="M80 86 L80 70" stroke="#E8ECF5" stroke-width="5" stroke-linecap="round"/><circle cx="80" cy="86" r="8" fill="#E8ECF5"/><rect x="4" y="74" width="20" height="20" rx="5" fill="rgba(255,255,255,.12)" stroke="rgba(255,255,255,.4)" stroke-width="1.5"/><circle cx="14" cy="83" r="5.5" fill="#C9D3DC"/><circle cx="12" cy="82" r="1" fill="#1B1530"/><circle cx="16" cy="82" r="1" fill="#1B1530"/><path d="M11.5 85 Q14 87 16.5 85" stroke="#1B1530" stroke-width="1" fill="none"/></svg>`,
  };
  // the hands-on games already have drawn thumbnails in brain.js: reuse them so the card matches the game
  const brainThumb = (k) => (window.BrainGame?.thumb?.(k) || "").replace("<svg ", '<svg aria-hidden="true" preserveAspectRatio="xMidYMid slice" ');
  const art = (g) => (g.thumb ? brainThumb(g.thumb) : ART[g.art || g.k] || brainThumb(g.k)) || ART.daily;

  // ---------- the games, sorted ----------
  // go: an index.html GO route (data-go); href: its own page
  const CATS = [
    { id: "brain", icon: "🧠", name: "Brain & Logic", blurb: "Think it through, beat the dad", games: [
      { k: "chess", title: "Beat Dad at Chess", sub: "Nine dads, beginner to boss", href: "/chess", feat: true, tag: "Classic" },
      { k: "run", title: "Puzzle Run", sub: "5 stops, 3 hearts, 1 boss", go: "b-run", tag: "3 min" },
      { k: "escape", title: "Escape Dad's Garage", sub: "4 rooms, 1 secret code", go: "b-escape", tag: "Story" },
      { k: "lights", title: "Blackout", sub: "Switch the whole house off", go: "b-lights" },
      { k: "lock", title: "Crack Dad's Safe", sub: "Code-breaking with clues", go: "b-lock" },
      { k: "river", title: "Crossings", sub: "Dog, cat, pizza and a boat", go: "b-river" },
      { k: "scramble", thumb: "tiles", title: "Scramble", sub: "Slide the picture back", go: "b-tiles" },
    ] },
    { id: "words", icon: "📚", name: "Word Adventures", blurb: "Words, grammar and big comebacks", games: [
      { k: "tiles", title: "Tile Talk", sub: "Build words, beat Dad on the board", href: "/tiles", feat: true, tag: "Classic" },
      { k: "duel", title: "Vocab Duel", sub: "Battle 6 dads with words", go: "v-duel", tag: "Battle" },
      { k: "warp", art: "tm", title: "Time Warp", sub: "Fly through the right verb", href: "/motion?g=warp", tag: "Motion" },
      { k: "dash", art: "pairs", title: "Tense Dash", sub: "Fly through the reply that means it", href: "/motion?g=dash", tag: "Motion" },
      { k: "sort", art: "spot", title: "Sort It!", sub: "Swipe falling sentences into bins", href: "/motion?g=sort", tag: "Motion" },
      { k: "lanes", art: "finish", title: "Analogy Lanes", sub: "Steer into the missing word", href: "/motion?g=lanes", tag: "Motion" },
    ] },
    { id: "blast", icon: "☄️", name: "Blast & Learn", blurb: "Spell it, build it, defend it", games: [
      { k: "blastWords", title: "Word Blaster", sub: "Spell it, letter by letter", href: "/motion?g=words", tag: "Motion" },
      { k: "blastPhrase", title: "Phrase Meteors", sub: "Catch the words in order", href: "/motion?g=phrase", tag: "Motion" },
      { k: "blastMaths", title: "Maths Meteors", sub: "Shoot the wrong answers", href: "/motion?g=maths", tag: "Motion" },
      { k: "blastStorm", title: "Meteor Storm", get sub() { return stormDone() ? "Weathered today ✓" : "Spell, build, defend. New daily"; }, get done() { return stormDone(); }, href: "/motion?g=storm", tag: "Daily" },
    ] },
  ];
  // Meteor Storm (static/motion.js) marks the day it was finished
  const stormDone = () => (read("robodad.motion") || {}).stormDay === new Date().toLocaleDateString("en-CA");
  const QUEST_GO = { duel: "v-duel", safe: "b-safe", run: "b-run", lights: "b-lights" };
  const QUEST_HREF = { chess: "/chess", tiles: "/tiles", tm: "/motion?g=warp", pairs: "/motion?g=dash" };

  function quick() {
    const b = (read("robodad.langProgress") || {}).brain || {}, no = safeNo();
    const sd = b.safeDay && b.safeDay.no === no ? b.safeDay : null, safeDone = sd && (sd.won || sd.lost);
    const dailyDone = b.daily === new Date().toLocaleDateString("en-CA");
    return [
      { k: "lock", thumb: "lock", title: `Dad's Safe #${no}`, sub: safeDone ? (sd.won ? "Cracked ✓" : "Stayed shut") : "Same code for everyone", go: "b-safe", done: safeDone, tag: "Daily" },
      { k: "daily", title: "Today's Puzzle", sub: dailyDone ? "Solved ✓" : "Double points today", go: "b-daily", done: dailyDone, tag: "Daily" },
      { k: "blitz", title: "Blackout Blitz", sub: "How many in 60 s?", go: "b-blitz", tag: "1 min" },
      { k: "duel", title: "Quick Duel", sub: "8 words, 2 minutes", go: "v-duel", tag: "2 min" },
    ];
  }

  function card(g, cls = "") {
    const inner = `<span class="ph-art">${art(g)}</span>${g.tag ? `<span class="ph-tag">${esc(g.tag)}</span>` : ""}${g.done ? `<span class="ph-done" aria-hidden="true">✓</span>` : ""}
      <span class="ph-tx"><b>${esc(g.title)}</b><small>${esc(g.sub)}</small></span>`;
    const c = `ph-game${g.feat ? " feat" : ""}${g.done ? " is-done" : ""}${cls ? " " + cls : ""}`;
    return g.href ? `<a class="${c}" href="${g.href}">${inner}</a>` : `<button class="${c}" type="button" data-go="${g.go}">${inner}</button>`;
  }

  function questRow(q) {
    const pct = Math.round(100 * Math.min(q.prog, q.n) / q.n);
    const goAttr = QUEST_HREF[q.go] ? `href="${QUEST_HREF[q.go]}"` : QUEST_GO[q.go] ? `data-go="${QUEST_GO[q.go]}"` : q.go === "challenge" ? `data-ph="challenge"` : "";
    const go = q.done ? `<span class="ph-qok">✓</span>` : goAttr ? (QUEST_HREF[q.go] ? `<a class="ph-qgo" ${goAttr}>Go</a>` : `<button class="ph-qgo" type="button" ${goAttr}>Go</button>`) : "";
    return `<li class="ph-q${q.done ? " done" : ""}"><span class="ph-qic" aria-hidden="true">${q.icon}</span>
      <span class="ph-qtx"><b>${esc(q.text)}</b><span class="ph-qbar" role="progressbar" aria-valuemin="0" aria-valuemax="${q.n}" aria-valuenow="${Math.min(q.prog, q.n)}" aria-label="${esc(q.text)}"><i style="width:${pct}%"></i></span>
      <small>${Math.min(q.prog, q.n)} / ${q.n} · <b>+${q.xp} XP</b></small></span>${go}</li>`;
  }

  const CHEST = (open) => `<svg viewBox="0 0 64 56" aria-hidden="true"><path d="M6 26 h52 v24 a4 4 0 0 1-4 4 H10 a4 4 0 0 1-4-4z" fill="#B45309" stroke="#5A2A02" stroke-width="2.5"/>
    <path d="M6 34 h52" stroke="#F59E0B" stroke-width="4"/><g class="lid" ${open ? 'transform="rotate(-28 6 26)"' : ""}><path d="M6 26 v-8 a14 14 0 0 1 14-14 h24 a14 14 0 0 1 14 14 v8z" fill="#D97706" stroke="#5A2A02" stroke-width="2.5"/><path d="M6 20 h52" stroke="#F59E0B" stroke-width="4"/></g>
    <rect x="27" y="24" width="10" height="14" rx="2" fill="#FDE68A" stroke="#5A2A02" stroke-width="2"/></svg>`;

  let root = null, picker = false, chestAnim = false, questsOpen = false;   // quests fold away so the games come first
  function render() {
    root = document.getElementById("playHub");
    if (!root || !window.RoboXP) return;
    addCSS();
    const I = RoboXP.info(), R = window.RDPlay || {};
    const name = (R.name && R.name()) || "";
    const av = (R.avatar && R.avatar()) || "";
    const st = I.streak.n;
    const W = I.weekly, wpct = Math.round(100 * Math.min(W.prog, W.n) / W.n);
    const chestState = I.chest.opened ? "opened" : I.chest.ready ? "ready" : "locked";
    const doneN = I.quests.filter((q) => q.done).length;
    root.innerHTML = `
      ${I.welcome ? `<div class="ph-welcome" role="status"><b>🎉 RoboDad XP is here.</b> Every game now levels you up. We counted the games you already played: you start at <b>Level ${I.level}</b>. <button type="button" class="ghost" data-ph="welcome">Nice!</button></div>` : ""}
      <button class="ph-me c-${esc(I.card)}" type="button" data-ph="me" aria-expanded="${picker}" aria-label="Level ${I.level}, ${esc(I.title)}. ${I.xp} XP. Tap to change your card style">
        <span class="ph-av" aria-hidden="true">${av ? `<svg viewBox="0 0 64 64">${av}</svg>` : "🤖"}</span>
        <span class="ph-metx"><small>${esc(name ? name + " · " : "")}${esc(I.title)}</small>
          <b>Level ${I.level}</b>
          <span class="ph-xpbar" role="progressbar" aria-valuemin="0" aria-valuemax="${I.need}" aria-valuenow="${I.into}" aria-label="XP to the next level"><i style="width:${I.pct}%"></i></span>
          <small>${I.into} / ${I.need} XP${I.nextTitle ? ` · ${esc(I.nextTitle)} at Lv ${I.nextTitleAt}` : ""}</small></span>
        <span class="ph-chips"><span class="ph-chip${st ? " hot" : ""}" title="Play streak">🔥 ${st}</span><span class="ph-chip" title="Total XP">⭐ ${I.xp}</span></span>
      </button>
      ${picker ? `<div class="ph-cards" role="group" aria-label="Player card styles">${I.cards.map((c) => `<button type="button" class="ph-cs c-${c.id}${c.id === I.card ? " on" : ""}" data-ph-card="${c.id}" ${c.open ? "" : "disabled"} aria-pressed="${c.id === I.card}"><span>${c.open ? esc(c.name) : "🔒 Lv " + c.lv}</span></button>`).join("")}</div>` : ""}

      <details class="ph-today"${questsOpen || chestState === "ready" ? " open" : ""}>
        <summary class="ph-qsum"><span class="ph-qsic" aria-hidden="true">🎯</span>
          <span class="ph-qstx"><b id="phQuestsH">Daily quests</b><small>${doneN} of 3 done${chestState === "ready" ? " · chest ready!" : chestState === "opened" ? " · chest opened" : ""} · weekly ${Math.min(W.prog, W.n)}/${W.n}</small></span>
          <span class="ph-pips" aria-hidden="true">${I.quests.map((q) => `<i class="${q.done ? "on" : ""}"></i>`).join("")}<span class="ph-minichest ${chestState}">${CHEST(chestState === "opened")}</span></span>
          <span class="ph-caret" aria-hidden="true">▾</span></summary>
        <small class="ph-qnote">New quests at midnight. Finish all 3 to open the chest.</small>
        <ul class="ph-qs">${I.quests.map(questRow).join("")}</ul>
        <div class="ph-chest ${chestState}">
          <button type="button" class="ph-chestbtn" data-ph="chest" ${chestState === "ready" ? "" : "disabled"} aria-label="${chestState === "ready" ? "Open the daily chest" : chestState === "opened" ? "Daily chest opened" : "Daily chest: finish all three quests to open it"}">${CHEST(chestState === "opened")}</button>
          <span><b>${chestState === "ready" ? "Chest ready! Tap to open" : chestState === "opened" ? "Chest opened. See you tomorrow!" : "Daily chest"}</b><small>${chestState === "locked" ? "Finish all 3 quests for a surprise XP bonus" : chestState === "ready" ? "A surprise is inside…" : "New quests and a new chest at midnight"}</small></span>
        </div>
        <div class="ph-week${W.done ? " done" : ""}"><span class="ph-qic" aria-hidden="true">${W.icon}</span>
          <span class="ph-qtx"><small class="ph-wk">WEEKLY CHALLENGE · ${W.done ? "complete!" : W.daysLeft + (W.daysLeft === 1 ? " day" : " days") + " left"}</small><b>${esc(W.text)}</b>
          <span class="ph-qbar" role="progressbar" aria-valuemin="0" aria-valuemax="${W.n}" aria-valuenow="${Math.min(W.prog, W.n)}" aria-label="Weekly challenge"><i style="width:${wpct}%"></i></span>
          <small>${Math.min(W.prog, W.n)} / ${W.n} · <b>+${W.xp} XP</b></small></span></div>
      </details>

      <a class="ph-otto" href="/otto"><span aria-hidden="true"><i></i><i></i></span><b>${navigator.onLine === false ? "No signal? Otto's got you" : "Otto's offline shelf"}<small>${navigator.onLine === false ? "20 games that need no internet" : "3 new games, and 17 that work with no internet"}</small></b></a>

      <div class="ph-h2"><h3>⚡ Quick Play</h3><small>Daily boards and 1-minute games</small></div>
      <div class="ph-rail">${quick().map((g) => card(g, "mini")).join("")}</div>
      ${CATS.map((c) => `<div class="ph-h2"><h3>${c.icon} ${esc(c.name)}</h3><small>${esc(c.blurb)}</small></div>
        <div class="ph-grid">${c.games.map((g) => card(g)).join("")}</div>`).join("")}
      <div class="ph-h2"><h3>👨‍👦 Play with your real dad</h3><small>Do it together, off the screen</small></div>`;
    root.querySelector("details.ph-today")?.addEventListener("toggle", (e) => { questsOpen = e.target.open; window.RoboSfx?.play?.("toggle"); });
  }

  function onClick(e) {
    const t = e.target.closest("[data-ph], [data-ph-card]"); if (!t || !root?.contains(t)) return;
    e.stopPropagation();
    const a = t.dataset.ph;
    if (t.dataset.phCard) { RoboXP.setCard(t.dataset.phCard); window.RoboSfx?.play("select"); render(); return; }
    if (a === "me") { picker = !picker; window.RoboSfx?.play("toggle"); render(); return; }
    if (a === "welcome") { RoboXP.seenWelcome(); render(); return; }
    if (a === "challenge") {
      const ch = document.querySelector("#playDlg .sheet-ch"); if (!ch) return;
      ch.scrollIntoView({ behavior: "smooth", block: "center" }); ch.classList.remove("ph-pulse"); void ch.offsetWidth; ch.classList.add("ph-pulse");
      return;
    }
    if (a === "chest") {
      const box = t.closest(".ph-chest"); if (!box || box.classList.contains("opening")) return;
      box.classList.add("opening"); window.RoboSfx?.play("rummage"); chestAnim = true;
      setTimeout(() => {
        const xp = RoboXP.openChest();
        box.classList.remove("opening"); box.classList.add("burst");
        box.insertAdjacentHTML("beforeend", `<span class="ph-loot" aria-live="polite">+${xp} XP!</span>${Array.from({ length: 12 }, (_, i) => `<i class="ph-coin" style="--a:${i * 30}deg"></i>`).join("")}`);
        window.RoboSfx?.play("prize"); try { navigator.vibrate?.([20, 40, 60]); } catch {}
        setTimeout(() => { chestAnim = false; render(); }, 1800);
      }, 900);
    }
  }

  const CSS = `
#playHub{display:flex; flex-direction:column; gap:12px}
.ph-h2{display:flex; align-items:baseline; justify-content:space-between; gap:8px; margin:8px 2px -4px}
.ph-h2 h3{margin:0; font:900 1.05rem/1.2 var(--display, Nunito), Nunito, sans-serif; color:var(--ink)} .ph-h2 small{color:var(--muted); font-weight:700; font-size:.75rem; text-align:right}
.ph-welcome{padding:10px 12px; border-radius:16px; font-weight:700; font-size:.88rem; color:var(--ink); background:color-mix(in srgb, var(--mustard) 22%, var(--surface)); border:1px dashed var(--mustard)}
.ph-otto{display:flex; align-items:center; gap:12px; padding:12px 14px; border-radius:18px; background:#111827; border:1px solid #2F8EE0; color:#F3F7FC !important; text-decoration:none}
.ph-otto span{display:flex; gap:8px} .ph-otto i{width:20px; height:20px; border-radius:50%; border:4px solid #7FD8FF; background:#1A2A44; box-shadow:0 0 10px rgba(127,216,255,.6)}
.ph-otto b{line-height:1.25} .ph-otto small{display:block; color:#A3AEBF; font-weight:700}
.ph-welcome button{margin-left:6px; padding:4px 10px}
.ph-me{position:relative; display:grid; grid-template-columns:64px 1fr auto; gap:12px; align-items:center; width:100%; padding:12px 14px; border:0; border-radius:22px; text-align:left; cursor:pointer;
  color:#fff; font:inherit; box-shadow:0 8px 22px rgba(0,0,0,.25), inset 0 1px 0 rgba(255,255,255,.25); overflow:hidden; isolation:isolate}
.ph-me::after{content:""; position:absolute; inset:0; z-index:-1; background:radial-gradient(120% 90% at 0% 0%, rgba(255,255,255,.28), transparent 50%)}
.ph-av{width:64px; height:64px; border-radius:50%; display:grid; place-items:center; background:rgba(255,255,255,.18); box-shadow:0 0 0 3px rgba(255,255,255,.35); font-size:34px; overflow:hidden}
.ph-av svg{width:58px; height:58px}
.ph-metx{min-width:0; display:flex; flex-direction:column; gap:3px} .ph-metx small{opacity:.9; font-weight:800; font-size:.75rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis}
.ph-metx b{font:900 1.4rem/1 var(--display, Nunito), Nunito, sans-serif; text-shadow:0 2px 0 rgba(0,0,0,.2)}
.ph-xpbar{display:block; height:10px; border-radius:6px; background:rgba(0,0,0,.28); overflow:hidden} .ph-xpbar i{display:block; height:100%; border-radius:6px; background:linear-gradient(90deg, #FFE27A, #FF9F1C); box-shadow:0 0 10px rgba(255,214,102,.7)}
.ph-chips{display:flex; flex-direction:column; gap:6px} .ph-chip{padding:4px 9px; border-radius:999px; background:rgba(0,0,0,.25); font-weight:900; font-size:.8rem; white-space:nowrap}
.ph-chip.hot{background:linear-gradient(180deg, #FF8A3D, #E63946); animation:ph-flame 1.6s ease-in-out infinite}
@keyframes ph-flame{50%{box-shadow:0 0 12px rgba(255,138,61,.8)}}
.c-classic{background:linear-gradient(135deg, var(--denim, #2E5C8A), color-mix(in srgb, var(--denim, #2E5C8A) 55%, #000))}
.c-sunset{background:linear-gradient(135deg, #FF7A59, #C2185B 60%, #5B1A6B)} .c-neon{background:linear-gradient(135deg, #0D0A26, #2A0E5C); box-shadow:0 0 0 2px #FF3EA5, 0 0 22px rgba(255,62,165,.5)}
.c-ocean{background:linear-gradient(135deg, #0EA5E9, #1E3A8A)} .c-gold{background:linear-gradient(135deg, #F7D774, #C68A0E 55%, #7A4A00); color:#2A1700}
.c-galaxy{background:radial-gradient(circle at 70% 30%, #7C3AED, transparent 40%), radial-gradient(circle at 20% 80%, #DB2777, transparent 45%), #0B0B2A}
.c-lava{background:linear-gradient(135deg, #F97316, #DC2626 50%, #7F1D1D)} .c-holo{background:linear-gradient(120deg, #A5F3FC, #C4B5FD, #FBCFE8, #FDE68A, #A7F3D0); color:#1E1B4B}
.c-gold .ph-xpbar, .c-holo .ph-xpbar{background:rgba(0,0,0,.18)}
.ph-cards{display:grid; grid-template-columns:repeat(4, 1fr); gap:6px; margin-top:-4px}
.ph-cs{height:46px; border:2px solid transparent; border-radius:12px; color:#fff; font:800 .68rem/1.1 Nunito, sans-serif; cursor:pointer; padding:4px} .ph-cs span{text-shadow:0 1px 2px rgba(0,0,0,.5)}
.ph-cs.on{border-color:var(--ink)} .ph-cs:disabled{filter:grayscale(.85) brightness(.7); cursor:not-allowed}
.ph-today{display:flex; flex-direction:column; gap:10px; padding:8px 12px; border-radius:18px; background:var(--surface); border:1px solid var(--line)}
.ph-today[open]{padding-bottom:12px}
.ph-qsum{display:grid; grid-template-columns:32px 1fr auto auto; gap:10px; align-items:center; cursor:pointer; list-style:none; min-height:44px}
.ph-qsum::-webkit-details-marker{display:none}
.ph-qsic{width:32px; height:32px; display:grid; place-items:center; border-radius:10px; font-size:17px; background:color-mix(in srgb, var(--mustard) 25%, transparent)}
.ph-qstx{display:flex; flex-direction:column; min-width:0} .ph-qstx b{font-size:.92rem; color:var(--ink)} .ph-qstx small{font-size:.72rem; color:var(--muted); font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis}
.ph-pips{display:flex; align-items:center; gap:4px} .ph-pips i{width:10px; height:10px; border-radius:50%; background:color-mix(in srgb, var(--ink) 15%, transparent)} .ph-pips i.on{background:var(--ok)}
.ph-minichest{width:26px; height:22px; margin-left:4px} .ph-minichest svg{width:100%; height:100%} .ph-minichest.locked svg{filter:grayscale(.7) opacity(.7)} .ph-minichest.ready{animation:ph-wiggle 1.4s ease-in-out infinite}
.ph-caret{color:var(--muted); transition:transform .2s} .ph-today[open] .ph-caret{transform:rotate(180deg)}
.ph-qnote{color:var(--muted); font-weight:700; font-size:.72rem; margin-top:-4px}
.ph-me{padding:8px 12px; grid-template-columns:48px 1fr auto; gap:10px; border-radius:18px} .ph-me .ph-av{width:48px; height:48px; font-size:26px} .ph-me .ph-av svg{width:44px; height:44px}
.ph-me .ph-metx b{font-size:1.15rem} .ph-me .ph-chips{flex-direction:row}
.ph-today .ph-h2{margin:0}
#playHub .ph-qs{list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:8px} #playHub .ph-qs li{margin:0}
.ph-q, .ph-week{display:grid; grid-template-columns:36px 1fr auto; gap:10px; align-items:center; padding:8px 10px; border-radius:14px; background:color-mix(in srgb, var(--ink) 5%, var(--surface)); border:1px solid var(--line)}
.ph-q.done{background:color-mix(in srgb, var(--ok) 14%, var(--surface)); border-color:color-mix(in srgb, var(--ok) 45%, transparent)}
.ph-qic{width:36px; height:36px; display:grid; place-items:center; border-radius:12px; font-size:19px; background:color-mix(in srgb, var(--mustard) 25%, transparent)}
.ph-qtx{min-width:0; display:flex; flex-direction:column; gap:3px} .ph-qtx b{font-size:.88rem; color:var(--ink)} .ph-qtx small{font-size:.72rem; color:var(--muted); font-weight:700} .ph-qtx small b{font-size:inherit; color:var(--ink)}
.ph-qbar{display:block; height:7px; border-radius:5px; background:color-mix(in srgb, var(--ink) 12%, transparent); overflow:hidden} .ph-qbar i{display:block; height:100%; border-radius:5px; background:linear-gradient(90deg, var(--ok), color-mix(in srgb, var(--ok) 60%, #FFE27A)); transition:width .6s}
.ph-qgo{padding:7px 14px; border-radius:999px; border:0; font:900 .8rem Nunito, sans-serif; cursor:pointer; text-decoration:none; color:var(--denim-ink, #fff); background:var(--denim)}
.ph-qok{width:30px; height:30px; display:grid; place-items:center; border-radius:50%; background:var(--ok); color:#fff; font-weight:900}
.ph-chest{position:relative; display:flex; align-items:center; gap:12px; padding:8px 12px; border-radius:16px; border:2px dashed color-mix(in srgb, var(--mustard) 60%, transparent); background:color-mix(in srgb, var(--mustard) 10%, transparent)}
.ph-chest span b{display:block; color:var(--ink); font-size:.9rem} .ph-chest span small{color:var(--muted); font-weight:700; font-size:.75rem}
.ph-chestbtn{flex:none; width:64px; height:56px; padding:0; border:0; background:none; cursor:pointer} .ph-chestbtn svg{width:100%; height:100%; overflow:visible}
.ph-chestbtn:disabled{cursor:default} .ph-chest.locked .ph-chestbtn svg{filter:grayscale(.7) opacity(.75)}
.ph-chest.ready{border-style:solid; border-color:var(--mustard); box-shadow:0 0 0 4px color-mix(in srgb, var(--mustard) 25%, transparent)} .ph-chest.ready .ph-chestbtn{animation:ph-wiggle 1.4s ease-in-out infinite}
.ph-chest .lid{transform-origin:6px 26px; transition:transform .4s cubic-bezier(.2,1.6,.4,1)}
.ph-chest.opening .ph-chestbtn{animation:ph-shake .15s linear infinite} .ph-chest.burst .lid{transform:rotate(-35deg)}
.ph-loot{position:absolute; left:20px; top:-12px; padding:4px 10px; border-radius:999px; background:#FFD666; color:#3A2200; font:900 1rem Nunito, sans-serif; animation:ph-loot 1.6s ease-out forwards; box-shadow:0 4px 14px rgba(0,0,0,.3)}
.ph-coin{position:absolute; left:44px; top:30px; width:10px; height:10px; border-radius:50%; background:radial-gradient(circle at 35% 30%, #FFF3B0, #FFC93C 50%, #E59A12); animation:ph-coin .9s ease-out forwards}
@keyframes ph-wiggle{0%,70%,100%{transform:none} 75%{transform:rotate(-8deg)} 85%{transform:rotate(8deg)} 95%{transform:rotate(-4deg)}}
@keyframes ph-shake{25%{transform:translate(-2px, 1px) rotate(-3deg)} 75%{transform:translate(2px, -1px) rotate(3deg)}}
@keyframes ph-loot{0%{transform:scale(.3); opacity:0} 20%{transform:scale(1.2); opacity:1} 100%{transform:translateY(-24px); opacity:0}}
@keyframes ph-coin{0%{transform:rotate(var(--a)) translateX(0); opacity:1} 100%{transform:rotate(var(--a)) translateX(70px); opacity:0}}
.ph-week{border-style:dashed} .ph-week.done{border-style:solid; border-color:var(--ok)} .ph-wk{letter-spacing:.08em; font-weight:900 !important; color:var(--denim) !important}
.ph-rail{display:flex; gap:10px; overflow-x:auto; scroll-snap-type:x mandatory; padding:2px 2px 8px; margin:0 -2px; scrollbar-width:none} .ph-rail::-webkit-scrollbar{display:none}
.ph-grid{display:grid; grid-template-columns:1fr 1fr; gap:10px}
.ph-game{position:relative; display:flex; flex-direction:column; padding:0; border-radius:18px; overflow:hidden; text-align:left; cursor:pointer; text-decoration:none; font:inherit; color:var(--ink);
  background:var(--surface); border:1px solid var(--line); box-shadow:0 3px 0 var(--line); transition:transform .15s cubic-bezier(.3,1.6,.5,1), box-shadow .15s}
#playHub a.ph-game, #playHub a.ph-game b{color:var(--ink)} #playHub a.ph-qgo{color:var(--denim-ink, #fff)}
.ph-game:hover{transform:translateY(-3px); box-shadow:0 6px 0 var(--line), 0 10px 22px rgba(0,0,0,.18)} .ph-game:active{transform:translateY(2px); box-shadow:0 1px 0 var(--line)}
.ph-game:focus-visible{outline:3px solid var(--mustard); outline-offset:2px}
.ph-art{display:block; aspect-ratio:16 / 9; overflow:hidden; background:#1B2547} .ph-art svg{display:block; width:100%; height:100%; transition:transform .4s}
.ph-game:hover .ph-art svg{transform:scale(1.06)}
.ph-tx{display:flex; flex-direction:column; gap:2px; padding:8px 10px 10px} .ph-tx b{font-size:.92rem; line-height:1.15} .ph-tx small{color:var(--muted); font-weight:700; font-size:.74rem; line-height:1.2}
.ph-tag{position:absolute; top:8px; left:8px; padding:3px 8px; border-radius:999px; font:900 .62rem/1.2 Nunito, sans-serif; letter-spacing:.06em; text-transform:uppercase; color:#2A1700; background:#FFD666; box-shadow:0 2px 0 rgba(0,0,0,.25)}
.ph-done{position:absolute; top:8px; right:8px; width:24px; height:24px; display:grid; place-items:center; border-radius:50%; background:var(--ok); color:#fff; font-weight:900; font-size:.8rem; box-shadow:0 2px 0 rgba(0,0,0,.25)}
.ph-game.feat{grid-column:1 / -1; flex-direction:row; align-items:stretch} .ph-game.feat .ph-art{flex:0 0 55%; aspect-ratio:auto; min-height:110px} .ph-game.feat .ph-tx{justify-content:center; padding:12px} .ph-game.feat .ph-tx b{font-size:1.1rem}
.ph-game.mini{flex:0 0 148px; scroll-snap-align:start} .ph-game.is-done .ph-art{filter:saturate(.5) brightness(.85)}
#playDlg .sheet-ch.ph-pulse{animation:ph-pulse 1.2s ease-out}
@keyframes ph-pulse{0%{box-shadow:0 0 0 0 var(--mustard)} 100%{box-shadow:0 0 0 18px transparent}}
@media (min-width:700px){ .ph-grid{grid-template-columns:repeat(3, 1fr)} }
@media (prefers-reduced-motion: reduce){ .ph-game, .ph-art svg, .ph-chest *, .ph-chip.hot{animation:none !important; transition:none !important} }
`;
  function addCSS() { if (document.getElementById("ph-css")) return; const st = document.createElement("style"); st.id = "ph-css"; st.textContent = CSS; document.head.append(st); }

  // re-draw when XP changes while Play is open (a quest done in another tab of the sheet, the chest)
  let pending = false;
  function onXP() { if (pending || chestAnim) return; pending = true; requestAnimationFrame(() => { pending = false; const dlg = document.getElementById("playDlg"); if (dlg && !dlg.hidden) render(); }); }
  function init() {
    root = document.getElementById("playHub"); if (!root) return;
    root.addEventListener("click", onClick);
    window.RoboXP?.on(onXP);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.PlayHub = { render, CATS, ART };
})();
