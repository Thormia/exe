/*
 * Bộ icon nét (SVG) thống nhất cho ReMarket – thay emoji ở khung giao diện.
 *   window.ico(name, extraClass)  → chuỗi <svg> dùng màu chữ hiện tại (currentColor).
 */
(function () {
  const P = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chat: '<path d="M4 5.5h16v10.5H9.5L5 20v-4H4z"/><path d="M8 10.5h.01M12 10.5h.01M16 10.5h.01"/>',
    user: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
    gift: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5v8h14v-8M12 8.5v12"/><path d="M12 8.5S10.5 4 8 4.5 7 8.5 12 8.5zM12 8.5S13.5 4 16 4.5 17 8.5 12 8.5z"/>',
    gem: '<path d="M6.5 4h11l3.5 5-9 11L3 9z"/><path d="M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
    cart: '<path d="M3 4.5h2.5l2.2 10h10.6l2-7.5H7"/><circle cx="9.5" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
    bolt: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
    pin: '<path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15.2 12 21 12 21z"/><circle cx="12" cy="10" r="2.3"/>',
    sparkle: '<path d="M12 3.5 13.8 9 19.5 10.5 13.8 12 12 17.5 10.2 12 4.5 10.5 10.2 9z"/><path d="M18.5 16.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
    map: '<path d="M3.5 6.5 9 4l6 2.5L20.5 4v13.5L15 20l-6-2.5L3.5 20z"/><path d="M9 4v13.5M15 6.5V20"/>',
    shield: '<path d="M12 3 19.5 6v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
    up: '<circle cx="12" cy="12" r="8.5"/><path d="M12 16.5v-9M8 11l4-4 4 4"/>',
    file: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M12 11v6M9 14h6"/>',
    flag: '<path d="M5.5 21V4M5.5 4.5h12l-2.5 4 2.5 4h-12"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7"/><path d="M12 17h.01"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M2.5 12H5M19 12h2.5M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8"/>',
    moon: '<path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z"/>',
    phone: '<path d="M5 4h4l1.5 4.5-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2L20 15v4a1.5 1.5 0 0 1-1.6 1.5C10.5 20 4 13.5 3.5 5.6A1.5 1.5 0 0 1 5 4z"/>',
    swap: '<path d="M4 8.5h14l-3.5-3.5M20 15.5H6l3.5 3.5"/>',
    coin: '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>',
    handshake: '<path d="m2.5 11.5 4-4.5 3 1.5 2.5-1.5 4 .5 5.5 4.5"/><path d="m6.5 7 5.5 6.5a1.4 1.4 0 0 1-2 2l-1.5-1.5M14 15.5l-1.5-1.5M16 13.5l-2-2M17.5 11.5 12 7"/><path d="M2.5 11.5 8 17l1 .5M21.5 11.5 15 18l-1.5-.5"/>',
    broom: '<path d="M14.5 3.5 11 11"/><path d="M8 10.5h7.5l3 9.5H5z"/><path d="M9 20l1-4.5M13 20l.5-4.5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    tag: '<path d="M3.5 12.5V4.5h8l9 9-8 8z"/><circle cx="8" cy="9" r="1.5"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>',
    headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3.5" y="14" width="4" height="6.5" rx="1.5"/><rect x="16.5" y="14" width="4" height="6.5" rx="1.5"/>',
    chair: '<path d="M7 3.5h10v8H7z"/><path d="M5.5 11.5h13v3h-13zM7 14.5 6 20.5M17 14.5l1 6M9 14.5v3M15 14.5v3"/>',
    pot: '<path d="M4.5 9.5h15v7a3.5 3.5 0 0 1-3.5 3.5H8a3.5 3.5 0 0 1-3.5-3.5z"/><path d="M2.5 11h2M19.5 11h2M8 9.5V8a4 4 0 0 1 8 0v1.5M12 4v.01"/>',
    shirt: '<path d="m8.5 3.5-5 3 2 4.5 2-1V20.5h9V10l2 1 2-4.5-5-3a3.5 3.5 0 0 1-7 0z"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-1.5h13.5v15H6A2 2 0 0 0 4 20z"/><path d="M4 20a2 2 0 0 0 2 1h13.5v-2.5M8.5 7.5h7"/>',
    bike: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-7.5h5.5L18 16M10 8.5 8.5 5.5H6.5M13 16l2.5-7.5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    banner: '<path d="M4 4.5h16v10H4z"/><path d="M8 14.5 6.5 20M16 14.5l1.5 5.5M8 8h8M8 11h5"/>',
  };
  window.ico = function (name, cls) {
    const d = P[name] || P.help;
    return `<svg class="ico${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  };
  // Danh mục → icon
  window.catIco = { 'dien-tu': 'headphones', 'noi-that': 'chair', 'gia-dung': 'pot', 'quan-ao': 'shirt', 'hoc-tap': 'book', 'xe-the-thao': 'bike' };
})();
