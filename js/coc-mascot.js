/*
 * Linh vật Cóc Nghèo – hình 2D (SVG) với nhiều biểu cảm, dùng cho popup, hộp xác nhận, thông báo.
 *   window.cocSVG(mood)  mood: 'sad' (mặc định, mí sụp) | 'happy' | 'worry' | 'cry' | 'shock'
 */
(function () {
  const INK = '#15300d', SKIN = '#7cc243', LID = '#6aae35', BELLY = '#b8e27c';
  // Mùa đông (tháng 11 – tháng 2): mũ len & khăn quàng
  const WINTER = [10, 11, 0, 1].includes(new Date().getMonth());
  const HAT = `<path d="M23.5 22 a8.5 8.5 0 0 1 17 0 z" fill="#e63946" stroke="${INK}" stroke-width="1.8"/>
    <path d="M27 15.5 h10 M25 19 h14" stroke="#fff" stroke-width="1.6" opacity=".85"/>
    <rect x="22.5" y="20.5" width="19" height="4" rx="2" fill="#f4f1ea" stroke="${INK}" stroke-width="1.4"/>
    <circle cx="32" cy="12.2" r="3" fill="#f4f1ea" stroke="${INK}" stroke-width="1.4"/>`;
  const SCARF = `<path d="M11 50 Q32 58 53 50 L53 55 Q32 63 11 55 Z" fill="#e63946" stroke="${INK}" stroke-width="1.6"/>
    <path d="M18 53 l3 1 M28 56 l4 .5 M40 55.5 l4 -1" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M44 55 l3 8 l5 -2 l-2 -7 z" fill="#e63946" stroke="${INK}" stroke-width="1.4"/>`;

  const eyes = mood => {
    const big = mood === 'happy' || mood === 'shock';
    const pr = mood === 'shock' ? 1.8 : big ? 3.1 : 2.6;
    const py = mood === 'happy' ? 27 : 29;
    const lids = mood === 'sad' || mood === 'cry' || mood === 'worry'
      ? `<path d="M13.6 ${mood === 'worry' ? 26.5 : 28} a6.4 6.4 0 0 1 12.8 0 z" fill="${LID}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
         <path d="M37.6 ${mood === 'worry' ? 26.5 : 28} a6.4 6.4 0 0 1 12.8 0 z" fill="${LID}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`
      : '';
    const shine = big ? `<circle cx="19.6" cy="${py - 1.4}" r="1.1" fill="#fff"/><circle cx="42.6" cy="${py - 1.4}" r="1.1" fill="#fff"/>` : '';
    return `
      <circle cx="20" cy="27" r="9.5" fill="${SKIN}" stroke="${INK}" stroke-width="2.4"/>
      <circle cx="44" cy="27" r="9.5" fill="${SKIN}" stroke="${INK}" stroke-width="2.4"/>
      <circle cx="20" cy="28" r="6.2" fill="#fff"/><circle cx="44" cy="28" r="6.2" fill="#fff"/>
      <circle cx="21" cy="${py}" r="${pr}" fill="${INK}"/><circle cx="43" cy="${py}" r="${pr}" fill="${INK}"/>
      ${shine}${lids}`;
  };
  const MOUTH = {
    sad: 'M22 45 Q32 39 42 45',
    cry: 'M22 46 Q32 38 42 46',
    worry: 'M22 44 q2.5 -2.5 5 0 t5 0 t5 0 t5 0',
    happy: 'M21 41.5 Q32 51 43 41.5',
    shock: null,
  };
  const extras = mood => {
    let s = '';
    if (mood === 'happy') s += `<ellipse cx="13" cy="39" rx="4" ry="2.4" fill="#ff7aa8" opacity=".7"/><ellipse cx="51" cy="39" rx="4" ry="2.4" fill="#ff7aa8" opacity=".7"/>`;
    if (mood === 'worry' || mood === 'sad') s += `<path d="M54 12 q3 4.4 0 6.4 q-3 -2 0 -6.4 z" fill="#00e5ff" stroke="#0a3a44" stroke-width=".8" class="coc-sweat"/>`;
    if (mood === 'cry') s += `<path class="coc-tear" d="M15 33 q2.6 4 0 6 q-2.6 -2 0 -6z" fill="#00e5ff"/><path class="coc-tear r" d="M49 33 q2.6 4 0 6 q-2.6 -2 0 -6z" fill="#00e5ff"/>`;
    if (mood === 'shock') s += `<ellipse cx="32" cy="45" rx="3.6" ry="4.4" fill="${INK}"/><text x="53" y="16" font-family="Arial" font-weight="900" font-size="11" fill="#ffb020">!</text>`;
    return s;
  };

  window.cocSVG = function (mood) {
    mood = MOUTH.hasOwnProperty(mood) ? mood : 'sad';
    const mouth = MOUTH[mood] ? `<path d="${MOUTH[mood]}" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>` : '';
    return `<svg class="coc coc-${mood}" viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="43" rx="23" ry="15" fill="${SKIN}" stroke="${INK}" stroke-width="2.4"/>
      <ellipse cx="32" cy="48.5" rx="13" ry="6.5" fill="${BELLY}"/>
      <circle cx="15" cy="40" r="1.4" fill="#5a9a2c"/><circle cx="49" cy="38" r="1.4" fill="#5a9a2c"/>
      ${WINTER ? HAT : ''}${eyes(mood)}${mouth}${WINTER ? SCARF : ''}${extras(mood)}
    </svg>`;
  };
})();
