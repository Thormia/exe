/* Giao diện: router theo hash + các trang. Mọi dữ liệu lấy qua window.api */
(function () {
  const $app = document.getElementById('app');
  const R = api.ref;
  const P = R.pricing;
  const CID = 'hoalac';

  // ---------- Tiện ích ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  const money = n => Number(n || 0).toLocaleString('vi-VN') + 'đ';
  function timeAgo(t) {
    const s = Math.max(1, Math.floor((Date.now() - t) / 1000));
    if (s < 60) return 'vừa xong';
    if (s < 3600) return Math.floor(s / 60) + ' phút trước';
    if (s < 86400) return Math.floor(s / 3600) + ' giờ trước';
    if (s < 86400 * 30) return Math.floor(s / 86400) + ' ngày trước';
    return new Date(t).toLocaleDateString('vi-VN');
  }
  function timeLeft(t) {
    const s = Math.floor((t - Date.now()) / 1000);
    if (s <= 0) return 'đã hết hạn';
    if (s < 3600) return Math.ceil(s / 60) + ' phút';
    if (s < 86400) return Math.floor(s / 3600) + ' giờ';
    return Math.ceil(s / 86400) + ' ngày';
  }
  const fmtTime = t => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const fmtDate = t => new Date(t).toLocaleDateString('vi-VN');
  const areaName = a => (R.area(CID, a) || {}).name || '';
  const qs = o => { const p = new URLSearchParams(); Object.entries(o).forEach(([k, v]) => { if (v !== '' && v != null && v !== false) p.set(k, v); }); const s = p.toString(); return s ? '?' + s : ''; };
  const go = h => { location.hash = h; };

  function priceLabel(l) {
    if (l.type === 'free') return '<span class="price free">0đ · Cho tặng</span>';
    if (l.type === 'trade') return '<span class="price trade">Trao đổi</span>' + (l.price ? ` <small class="muted">hoặc ${money(l.price)}</small>` : '');
    return `<span class="price">${money(l.price)}</span>`;
  }
  const typeBadge = { sell: '<span class="badge b-sell">Bán</span>', trade: '<span class="badge b-trade">Trao đổi</span>', free: '<span class="badge b-free">Cho tặng</span>' };
  const doneLabel = l => ({ sell: 'Đã bán', free: 'Đã cho tặng', trade: 'Đã trao đổi' }[l.type] || 'Đã bán');
  const statusOverlay = l => ({
    sold: doneLabel(l), expired: 'Đã tự ẩn', hidden: 'Đang bị ẩn', removed: 'Đã bị gỡ',
  }[l.status]);

  function avatar(u, size) {
    if (!u) return '';
    const initials = u.name.split(' ').slice(-2).map(w => w[0]).join('').toUpperCase();
    let h = 0; for (const ch of u.id) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return `<span class="avatar ${size || ''}" style="background:hsl(${h} 55% 45%)">${esc(initials)}</span>`;
  }
  // Xác thực email chỉ để quản lý tài khoản, không phải cam kết an toàn giao dịch
  function emailBadge(u) {
    if (!u) return '';
    return u.emailVerified
      ? '<span class="vbadge ok" title="Xác thực email giúp quản lý tài khoản, không bảo đảm chất lượng giao dịch">✔ Email đã xác thực</span>'
      : '<span class="vbadge no">Chưa xác thực email</span>';
  }

  function thumb(l, cls) {
    const cat = R.category(l.cat) || R.categories[0];
    if (l.images && l.images.length) return `<div class="thumb ${cls || ''}"><img src="${l.images[0]}" alt="${esc(l.title)}" loading="lazy"></div>`;
    return `<div class="thumb ph ${cls || ''}" style="background:linear-gradient(135deg,${cat.color[0]},${cat.color[1]})"><span>${cat.icon}</span></div>`;
  }

  function card(l) {
    const seller = api.getUser(l.seller);
    const ov = statusOverlay(l);
    return `<a class="card" href="#/item/${l.id}">
      <div class="card-img">
        ${thumb(l)}
        <div class="card-badges">${typeBadge[l.type]}</div>
        ${l.boosted ? '<span class="badge b-boost corner">⚡ Ưu tiên</span>' : ''}
        ${ov ? `<div class="overlay">${ov}</div>` : ''}
      </div>
      <div class="card-body">
        <div class="card-title">${esc(l.title)}</div>
        <div>${priceLabel(l)}</div>
        <div class="card-meta">📍 ${esc(areaName(l.area))} · ${l.distance != null ? l.distance + ' km' : ''}</div>
        <div class="card-meta">${esc(seller ? seller.name : '')} · ${timeAgo(l.createdAt)}</div>
      </div>
    </a>`;
  }
  const grid = (ls, empty) => ls.length ? `<div class="grid">${ls.map(card).join('')}</div>` : `<div class="empty">${empty || 'Chưa có tin đăng nào.'}</div>`;

  // ---------- Toast & Modal ----------
  function toast(msg, kind) {
    const t = document.createElement('div');
    t.className = 'toast ' + (kind || '');
    const mood = kind === 'ok' ? 'happy' : kind === 'err' ? 'cry' : 'sad';
    t.innerHTML = `<span class="toast-coc">${window.cocSVG ? cocSVG(mood) : ''}</span><span>${esc(msg)}</span>`;
    document.getElementById('toasts').appendChild(t);
    setTimeout(() => t.classList.add('out'), 2600);
    setTimeout(() => t.remove(), 3000);
  }

  // Mọi popup đều có Cóc Nghèo ngồi trên mép; mood: sad | happy | worry | cry | shock
  function modal(title, bodyHtml, onMount, mood) {
    const root = document.getElementById('modal-root');
    root.innerHTML = `<div class="modal-bg"><div class="modal-shell">
      <button type="button" class="modal-coc" aria-label="Cóc Nghèo" title="Cóc Nghèo">${window.cocSVG ? cocSVG(mood || 'sad') : ''}</button>
      <div class="modal" role="dialog" aria-modal="true">
      <div class="modal-head"><h3>${title}</h3><button class="icon-btn" data-close aria-label="Đóng">✕</button></div>
      <div class="modal-body">${bodyHtml}</div></div></div></div>`;
    let onClose = null;
    const onKey = e => { if (e.key === 'Escape') close(); };
    const close = () => { document.removeEventListener('keydown', onKey); root.innerHTML = ''; if (onClose) { const f = onClose; onClose = null; f(); } };
    document.addEventListener('keydown', onKey);
    root.querySelector('.modal-bg').addEventListener('click', e => { if (e.target.classList.contains('modal-bg') || e.target.closest('[data-close]')) close(); });
    const cocBtn = root.querySelector('.modal-coc');
    cocBtn.onclick = () => {
      if (window.cocSound) cocSound.croak();
      cocBtn.classList.remove('hop'); void cocBtn.offsetWidth; cocBtn.classList.add('hop');
    };
    close.onClose = f => { onClose = f; };
    if (onMount) onMount(root.querySelector('.modal'), close);
    return close;
  }

  // Hộp xác nhận theo theme (thay confirm() của trình duyệt) – trả về Promise<boolean>
  function confirmBox(text, opts) {
    opts = opts || {};
    return new Promise(resolve => {
      let done = false;
      const finish = v => { if (!done) { done = true; resolve(v); } };
      modal(opts.title || 'Chắc chưa đó?', `
        <p class="confirm-text">${esc(text)}</p>
        <div class="confirm-actions">
          <button type="button" class="btn ghost" data-no>${esc(opts.cancel || 'Thôi, để cóc nghĩ lại')}</button>
          <button type="button" class="btn ${opts.danger ? 'danger' : 'primary'}" data-yes>${esc(opts.ok || 'Đồng ý')}</button>
        </div>`, (m, close) => {
        close.onClose(() => finish(false));
        m.querySelector('[data-no]').onclick = () => close();
        m.querySelector('[data-yes]').onclick = () => { finish(true); close(); };
        setTimeout(() => m.querySelector('[data-no]').focus(), 50);
      }, opts.mood || (opts.danger ? 'cry' : 'worry'));
    });
  }

  function guard(fn) {
    return function (...args) {
      try {
        const r = fn.apply(this, args);
        if (r && typeof r.then === 'function') r.catch(e => toast(e.message, 'err'));
        return r;
      } catch (e) { toast(e.message, 'err'); }
    };
  }
  // Khóa nút trong lúc chờ máy chủ, tránh bấm hai lần
  async function busy(btn, label, work) {
    const old = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.textContent = label; }
    try { return await work(); } finally { if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = old; } }
  }

  function requireLogin(msg) {
    if (api.currentUser()) return true;
    toast(msg || 'Bạn cần đăng nhập trước.', 'err');
    go('/login' + qs({ next: location.hash.slice(1) }));
    return false;
  }

  // ---------- Header ----------
  function renderHeader() {
    const me = api.currentUser();
    const admin = api.isAdmin(me);
    const unread = api.totalUnread();
    const notifs = me ? api.notifications() : [];
    const unreadN = notifs.filter(n => !n.read).length;
    document.getElementById('header').innerHTML = `
      <div class="container header-inner">
        <a href="#/" class="logo"><img class="logo-mark" src="assets/logo-coc.svg" alt=""><span>Re<b>Market</b></span></a>
        <a class="cluster-pill" href="#/search" title="ReMarket giai đoạn đầu phục vụ khu vực Hòa Lạc">${ico('pin')} Hòa Lạc</a>
        <form class="search" id="headerSearch">
          <input name="q" placeholder="Tìm quạt, bàn học, tai nghe, giáo trình..." value="${esc(currentQuery().q || '')}" autocomplete="off">
          <button aria-label="Tìm">${ico('search')}</button>
        </form>
        <nav class="header-actions">
          <button class="icon-btn theme-btn" id="themeBtn" title="Đổi giao diện sáng / tối" aria-label="Đổi giao diện sáng / tối"><span class="ic-moon">${ico('moon')}</span><span class="ic-sun">${ico('sun')}</span></button>
          ${admin ? `<a href="#/admin" class="hdr-link">${ico('shield')} Kiểm duyệt</a>` : ''}
          <a href="#/cho-tang" class="hdr-link hide-sm">${ico('gift')} Cho tặng</a>
          <a href="#/pricing" class="hdr-link hide-sm">${ico('gem')} Bảng giá</a>
          ${me ? `<div class="menu-wrap">
            <button class="icon-btn" id="bellBtn" title="Thông báo">${ico('bell')}${unreadN ? `<span class="dot">${unreadN}</span>` : ''}</button>
            <div class="menu notif-menu" id="bellMenu">
              <div class="menu-head notif-head">Thông báo ${unreadN ? `<button class="link-btn small" id="readAll">Đánh dấu đã đọc</button>` : ''}</div>
              ${notifs.length ? notifs.slice(0, 6).map(notifRow).join('') : '<div class="small muted pad">Chưa có thông báo.</div>'}
              <a href="#/notifications" class="menu-foot">Xem tất cả thông báo</a>
            </div></div>
            <a href="#/chat" class="icon-btn hide-sm" title="Tin nhắn">${ico('chat')}${unread ? `<span class="dot">${unread}</span>` : ''}</a>` : ''}
          ${admin ? '' : `<a href="#/post" class="btn primary hide-sm">${ico('plus')} Đăng bán</a>`}
          ${me ? `<div class="menu-wrap"><button class="avatar-btn" id="meBtn">${avatar(me)}</button>
            <div class="menu" id="meMenu">
              <div class="menu-head">${esc(me.name)}<div class="small muted">${esc(me.email)}</div></div>
              ${admin ? '<a href="#/admin">Kiểm duyệt báo cáo</a>' : `<a href="#/me">Tin của tôi</a>
              <a href="#/me?tab=payments">Gói đã mua & thanh toán</a>`}
              <a href="#/notifications">Thông báo</a>
              <a href="#/pricing">Bảng giá dịch vụ</a>
              <a href="#/me?tab=account">Tài khoản</a>
              <a href="#/user/${me.id}">Trang cá nhân công khai</a>
              <button id="logoutBtn">Đăng xuất</button>
            </div></div>` : `<a href="#/login" class="btn ghost hide-sm">Đăng nhập</a>`}
        </nav>
      </div>`;

    document.getElementById('bottomNav').innerHTML = `
      <a href="#/" data-nav="/">${ico('home')}<span>Trang chủ</span></a>
      <a href="${me ? '#/notifications' : '#/login'}" data-nav="/notifications">${ico('bell')}<span>Thông báo</span>${unreadN ? `<i class="dot">${unreadN}</i>` : ''}</a>
      <a href="#/post" class="post" data-nav="/post">${ico('plus')}<span>Đăng</span></a>
      <a href="#/chat" data-nav="/chat">${ico('chat')}<span>Tin nhắn</span>${unread ? `<i class="dot">${unread}</i>` : ''}</a>
      <a href="${me ? (admin ? '#/admin' : '#/me') : '#/login'}" data-nav="${admin ? '/admin' : '/me'}">${ico('user')}<span>${admin ? 'Kiểm duyệt' : 'Tôi'}</span></a>`;
    const p = currentPath();
    document.querySelectorAll('#bottomNav a').forEach(a => { if (a.dataset.nav === '/' ? p === '/' : p.startsWith(a.dataset.nav)) a.classList.add('active'); });

    document.getElementById('themeBtn').onclick = () => {
      const light = document.documentElement.dataset.theme !== 'light';
      if (light) document.documentElement.dataset.theme = 'light'; else delete document.documentElement.dataset.theme;
      document.querySelector('meta[name=theme-color]').content = light ? '#f5f3fb' : '#07070d';
      try { localStorage.setItem('rm-theme', light ? 'light' : 'dark'); } catch (e) {}
    };
    document.getElementById('headerSearch').onsubmit = e => {
      e.preventDefault();
      go('/search' + qs({ q: e.target.q.value.trim() }));
    };
    const meBtn = document.getElementById('meBtn');
    if (meBtn) {
      meBtn.onclick = e => { e.stopPropagation(); document.getElementById('bellMenu').classList.remove('open'); document.getElementById('meMenu').classList.toggle('open'); };
      document.getElementById('logoutBtn').onclick = () => { api.logout(); toast('Đã đăng xuất'); go('/'); render(); };
    }
    const bellBtn = document.getElementById('bellBtn');
    if (bellBtn) {
      bellBtn.onclick = e => { e.stopPropagation(); document.getElementById('meMenu').classList.remove('open'); document.getElementById('bellMenu').classList.toggle('open'); };
      document.getElementById('bellMenu').onclick = e => e.stopPropagation();
      bindNotifRows(document.getElementById('bellMenu'));
      const ra = document.getElementById('readAll');
      if (ra) ra.onclick = () => { api.markNotificationsRead(); renderHeader(); if (currentPath() === '/notifications') render(); };
    }
  }
  document.addEventListener('click', () => { ['meMenu', 'bellMenu'].forEach(id => { const m = document.getElementById(id); if (m) m.classList.remove('open'); }); });

  const notifIcon = { status: '📌', report: '🚩', pay: '💳', system: '📣' };

  // Bong bóng giải thích cho dấu ?: rê chuột hiện, chạm để bật / tắt, tự né mép màn hình
  let tipEl = null, tipFor = null;
  function hideTip() { if (tipEl) tipEl.remove(); tipEl = null; if (tipFor) tipFor.classList.remove('on'); tipFor = null; }
  function showTip(btn) {
    if (tipFor === btn) return;
    hideTip();
    tipFor = btn; btn.classList.add('on');
    tipEl = document.createElement('div');
    tipEl.className = 'tip-pop';
    tipEl.textContent = btn.dataset.tip;
    document.body.appendChild(tipEl);
    const r = btn.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    const x = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    const above = r.top - h - 10 > 8;
    tipEl.style.left = x + 'px';
    tipEl.style.top = (above ? r.top - h - 10 : r.bottom + 10) + 'px';
    tipEl.style.setProperty('--ax', (r.left + r.width / 2 - x) + 'px');
    tipEl.classList.add(above ? 'up' : 'down');
  }
  document.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && e.target.closest && e.target.closest('.tip')) showTip(e.target.closest('.tip')); });
  document.addEventListener('pointerout', e => { if (e.pointerType === 'mouse' && tipFor && e.target.closest && e.target.closest('.tip') === tipFor && !tipFor.contains(e.relatedTarget)) hideTip(); });
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('.tip');
    if (t) { e.preventDefault(); e.stopPropagation(); if (tipFor === t) hideTip(); else showTip(t); return; }
    hideTip();
  }, true);
  window.addEventListener('scroll', hideTip, { passive: true });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
  function notifRow(n) {
    return `<a href="${esc(n.link || '#/notifications')}" class="notif ${n.read ? '' : 'unread'}" data-nid="${n.id}">
      <span class="notif-ic k-${n.kind}">${notifIcon[n.kind] || '🔔'}</span>
      <span class="notif-main"><span class="notif-text">${esc(n.text)}</span><span class="small muted">${timeAgo(n.at)}</span></span>
    </a>`;
  }
  function bindNotifRows(root) {
    root.querySelectorAll('[data-nid]').forEach(a => a.addEventListener('click', () => api.markNotificationsRead(a.dataset.nid)));
  }

  // ---------- Trang chủ ----------
  let heroTimer = null;
  let maps = [];

  // Liên hệ người bán: chat trên web; SĐT chỉ hiện khi người bán tự chọn hiển thị
  function sellerContact(u, listingId) {
    const phone = u.phone && u.showPhone ? u.phone : '';
    return `<div class="contact">
      ${listingId ? `<button type="button" class="btn primary" data-chat="${listingId}">${ico('chat')} Nhắn tin người bán</button>` : ''}
      ${phone ? `<button type="button" class="btn call" data-phone="${esc(phone)}">📞 <span>${esc(phone.slice(0, 4) + ' ' + phone.slice(4, 7))} ***</span><small>Bấm để hiện số</small></button>` : ''}
    </div>`;
  }
  function bindContact(root) {
    root.querySelectorAll('[data-phone]').forEach(b => b.onclick = e => {
      e.preventDefault(); e.stopPropagation();
      if (!requireLogin('Đăng nhập để xem số điện thoại người bán.')) return;
      const ph = b.dataset.phone;
      b.outerHTML = `<a class="btn call shown" href="tel:${esc(ph)}">📞 <span>${esc(ph.replace(/(\d{4})(\d{3})(\d+)/, '$1 $2 $3'))}</span><small>Bấm để gọi</small></a>`;
    });
    root.querySelectorAll('[data-chat]').forEach(b => b.onclick = guard(e => {
      e.preventDefault(); e.stopPropagation();
      if (!requireLogin('Đăng nhập để nhắn tin người bán.')) return;
      go('/chat/' + api.startConversation(b.dataset.chat).id);
    }));
  }

  // Ô tin ưu tiên: 1 ô lớn bằng 4 ô thường (2×2) + 4 tin ưu tiên khác
  function featuredBlock() {
    const me = api.currentUser();
    const fs = api.featuredListings();
    const cta = `<a href="#/pricing" class="feat-cta"><span class="pc-ic">${ico('bolt')}</span><b>Vị trí ưu tiên còn trống</b><span class="small">Tin của bạn hiển thị ở đây chỉ ${money(P.featured.price)}/${P.featured.days} ngày</span><span class="btn small primary">Xem bảng giá</span></a>`;
    const head = `<div class="section-head"><h2>${ico('bolt')} Tin ưu tiên</h2><a href="#/pricing">Đưa tin lên đây – ${money(P.featured.price)}/${P.featured.days} ngày →</a></div>`;
    if (!fs.length) return `<section class="section">${head}<div class="featured">${cta}</div></section>`;
    const big = fs[0];
    const small = fs.slice(1, 5);
    const s = api.getUser(big.seller);
    const mine = me && me.id === s.id;
    return `<section class="section">${head}
      <div class="featured">
        <div class="feat-big">
          <a href="#/item/${big.id}" class="feat-img">
            ${thumb(big, 'feat')}
            <div class="card-badges">${typeBadge[big.type]}</div>
            <span class="badge b-boost corner">⚡ Ưu tiên</span>
          </a>
          <div class="feat-body">
            <a href="#/item/${big.id}" class="feat-title">${esc(big.title)}</a>
            <div class="feat-price">${priceLabel(big)}</div>
            <div class="small muted">📍 ${esc(areaName(big.area))} · ~${big.distance} km · ${timeAgo(big.createdAt)}</div>
            ${big.desc ? `<p class="feat-desc">${esc(big.desc)}</p>` : ''}
            <div class="feat-seller">
              <a href="#/user/${s.id}" class="fs-user">${avatar(s, 'lg')}<div><b>${esc(s.name)}</b><div class="small muted">${esc(s.school)}</div></div></a>
              ${mine ? '<div class="small muted">Đây là tin của bạn.</div>' : sellerContact(s, big.id)}
            </div>
          </div>
        </div>
        ${small.map(card).join('')}
        ${small.length < 4 ? cta : ''}
      </div>
    </section>`;
  }

  // Banner đối tác: tách khỏi danh mục tin C2C, gắn nhãn Quảng cáo
  function adCard(p) {
    return `<a href="#/pricing" class="ad-card" style="background:linear-gradient(160deg,${p.color[0]},${p.color[1]})">
      <span class="ad-tag">Quảng cáo · Đối tác</span><span class="ad-ic">${p.icon}</span>
      <b>${esc(p.ad)}</b><span class="ad-name">${esc(p.name)}</span><span class="ad-phone">☎ ${esc(p.phone)}</span></a>`;
  }
  const adSlot = side => `<a href="#/pricing?banner=${side}" class="ad-slot"><b>${ico('banner')} Banner đối tác</b><span>${money(P.banner.price)}/${P.banner.unit}/vị trí</span><span class="small">160 × 600 px</span></a>`;
  function renderSideAds(show) {
    const ps = R.advertisers;
    document.getElementById('adLeft').innerHTML = show ? (ps[0] ? adCard(ps[0]) : adSlot('left')) : '';
    document.getElementById('adRight').innerHTML = show ? (ps[1] ? adCard(ps[1]) : adSlot('right')) : '';
  }
  function inlineAds() {
    const ads = R.advertisers.slice(0, 2);
    return `<div class="inline-ads">${ads.map(adCard).join('')}${ads.length < 2 ? adSlot('left') : ''}${ads.length < 1 ? adSlot('right') : ''}${ads.length === 2 ? adSlot('left') : ''}</div>`;
  }

  // ---------- Bản đồ (Leaflet + OpenStreetMap) ----------
  function listingLatLng(l) {
    const a = R.area(CID, l.area);
    if (!a || a.lat == null) return null;
    let h = 7; for (const ch of String(l.id)) h = (h * 131 + ch.charCodeAt(0)) % 1000003;
    return [a.lat + ((h % 97) / 97 - 0.5) * 0.004, a.lng + ((Math.floor(h / 97) % 89) / 89 - 0.5) * 0.004];
  }
  const gMapsEmbed = (q, z) => `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=${z || 14}&hl=vi&output=embed`;
  const gMapsLink = q => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  function mountMap(el, listings, opts) {
    if (!el) return null;
    if (!window.L) { el.innerHTML = '<div class="map-fallback">🗺 Không tải được bản đồ – kiểm tra kết nối Internet.</div>'; return null; }
    opts = opts || {};
    const cl = R.cluster(CID);
    const map = L.map(el, { scrollWheelZoom: false }).setView(opts.center || cl.center, opts.zoom || cl.zoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
    if (!opts.single) cl.areas.forEach(a => L.circle([a.lat, a.lng], { radius: 280, color: '#00e5ff', weight: 1, fillOpacity: 0.07 }).addTo(map).bindTooltip(a.name));
    (cl.landmarks || []).forEach(m => L.marker([m.lat, m.lng], { icon: L.divIcon({ className: 'pin-lm', html: '🏫', iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(map).bindTooltip(m.name));
    listings.forEach(l => {
      const ll = opts.single ? opts.center : listingLatLng(l);
      if (!ll) return;
      const cat = R.category(l.cat) || R.categories[0];
      L.marker(ll, { icon: L.divIcon({ className: 'pin' + (l.boosted ? ' hot' : ''), html: `<span style="background:${cat.color[1]}"><i>${cat.icon}</i></span>`, iconSize: [34, 34], iconAnchor: [17, 34], popupAnchor: [0, -30] }) })
        .addTo(map)
        .bindPopup(`<a href="#/item/${l.id}" class="map-pop"><b>${esc(l.title)}</b><br>${priceLabel(l)}<br><small>📍 ${esc(areaName(l.area))}</small></a>`);
    });
    if (opts.single) L.circle(opts.center, { radius: 300, color: '#00e5ff', weight: 1, fillOpacity: 0.1 }).addTo(map);
    maps.push(map);
    return map;
  }

  function viewHome() {
    const me = api.currentUser();
    const cl = R.cluster(CID);
    const st = api.stats();
    const near = api.searchListings({ sort: 'priority' }).slice(0, 8);
    const fresh = api.searchListings({ sort: 'new' }).slice(0, 10);
    const free = api.searchListings({ type: 'free', sort: 'near' }).slice(0, 4);
    const all = api.searchListings({ includeFree: true });

    const byArea = {};
    all.forEach(l => { byArea[l.area] = (byArea[l.area] || 0) + 1; });
    const q = me ? api.quota() : null;
    const admin = api.isAdmin(me);
    const used = q ? Math.max(0, P.freePosts - q.freeLeft) : 0;

    const sellBox = me
      ? (admin
        ? `<div class="mb-user">${avatar(me, 'lg')}<div><b>Chào ${esc(me.name.split(' ').pop())}!</b><div class="small muted">Tài khoản quản trị</div></div></div>
           <a href="#/admin" class="btn primary lg block">${ico('shield')} Vào trang kiểm duyệt</a>`
        : `<div class="mb-user">${avatar(me, 'lg')}<div><b>Chào ${esc(me.name.split(' ').pop())}!</b><div class="small muted">${esc(me.school)} · ${esc(areaName(me.area))}</div></div></div>
           ${!me.emailVerified ? '<a href="#/verify" class="notice warn">Xác thực email để bắt đầu đăng tin →</a>' : ''}
           <div class="mb-quota"><span>Tin miễn phí</span><span class="mb-meter"><i style="width:${Math.round(used / P.freePosts * 100)}%"></i></span><b>${q.freeLeft}/${P.freePosts}</b>${q.credits ? `<span>+${q.credits}</span>` : ''}</div>
           <a href="#/post" class="btn primary lg block">${ico('plus')} Đăng bán ngay</a>`)
      : `<a href="#/post" class="btn primary lg block">${ico('plus')} Đăng bán ngay</a>
         <div class="mb-links"><a href="#/register">Chưa có tài khoản? <b class="neon-pink">Tạo trong 1 phút</b></a><a href="#/login">Đăng nhập</a></div>`;

    return `
    <section class="stage3d">
      <div class="stage-canvas" id="stageCanvas"></div>
      <div class="container stage-copy">
        <span class="stage-kicker"><img src="assets/logo-coc.svg" alt="" width="20" height="20"> Chợ đồ cũ Hòa Lạc · 0đ hoa hồng</span>
        <h1 class="stage-title"><span class="st-line">Đồ cũ</span><span class="st-line st-neon" data-text="lên đời">lên đời</span></h1>
        <p class="stage-sub">Săn món hời từ khu trọ bên cạnh, hoặc dọn phòng ra tiền trong 60 giây.</p>
        <div class="stage-cta">
          <button type="button" class="btn buy lg" data-go-buy>${ico('cart')} Mua đồ</button>
          <a href="#/post" class="btn primary lg">${ico('bolt')} Bán đồ</a>
        </div>
      </div>
      <div class="toad-bubble" id="toadBubble" hidden></div>
      <div class="stage-hint">👆 Chạm vào Cóc Nghèo – linh vật ReMarket</div>
    </section>
    <div class="container">
      <section class="mb-hero" id="muaban">
        <div class="mb-panel mb-buy">
          <span class="mb-tag">${ico('cart')} Mua</span>
          <h2>Săn đồ cũ <span class="neon-cyan">giá hời</span><br>quanh Hòa Lạc</h2>
          <p class="lead">Đồ thật, ảnh thật, người bán ngay khu trọ bên cạnh. Gặp mặt, kiểm tra tận tay rồi mới trả tiền.</p>
          <form class="hero-search" id="heroSearch">
            <input name="q" placeholder="Bạn đang tìm gì? Quạt, tai nghe, giáo trình..." autocomplete="off">
            <button class="btn buy">${ico('search')} Tìm</button>
          </form>
          <div class="quick-cats">
            ${R.categories.map(c => `<a href="#/search${qs({ cat: c.id })}" class="qc">${ico(catIco[c.id] || 'tag')} ${esc(c.name)}</a>`).join('')}
            <a href="#/cho-tang" class="qc">${ico('gift')} Đồ 0đ</a>
          </div>
          <div class="mb-stats">
            <div><b class="neon-cyan">${st.active}</b><span>tin đang bán</span></div>
            <div><b>${st.free}</b><span>món cho tặng</span></div>
            <div><b>${st.users}</b><span>người dùng</span></div>
            <div><b>${st.done}</b><span>đã chốt đơn</span></div>
          </div>
        </div>
        <div class="mb-panel mb-sell">
          <span class="mb-tag">${ico('bolt')} Bán</span>
          <h2>Dọn phòng,<br><span class="neon-pink">ra tiền</span> trong 60 giây</h2>
          <p class="lead">Chụp ảnh – đặt giá – đăng. ${P.freePosts} tin miễn phí, <b>0đ hoa hồng</b>.</p>
          <div class="mb-sell-modes">
            <a href="#/post${qs({ type: 'sell' })}" class="mb-mode"><b>${ico('coin')} Bán</b><span>Ra tiền nhanh</span></a>
            <a href="#/post${qs({ type: 'trade' })}" class="mb-mode"><b>${ico('swap')} Đổi</b><span>Đổi món khác</span></a>
            <a href="#/post${qs({ type: 'free' })}" class="mb-mode"><b>${ico('gift')} Tặng</b><span>Không tính lượt</span></a>
          </div>
          ${sellBox}
          <div class="mb-links"><a href="#/pricing">${ico('up')} Đẩy tin lên top từ ${money(P.bump.price)}</a>${me && !admin ? '<a href="#/me">Quản lý tin của tôi →</a>' : ''}</div>
        </div>
      </section>

      ${featuredBlock()}

      ${inlineAds()}

      <section class="section">
        <div class="section-head"><h2>${ico('pin')} Gợi ý gần bạn</h2><a href="#/search${qs({ sort: 'priority' })}">Xem tất cả →</a></div>
        <p class="muted small sub">Ưu tiên tin ưu tiên, cùng khu trọ, cùng trường và khoảng cách gần.</p>
        ${grid(near)}
      </section>

      <section class="section fresh-strip">
        <div class="section-head"><h2>${ico('sparkle')} Mới đăng</h2><a href="#/search${qs({ sort: 'new' })}">Xem tất cả →</a></div>
        <p class="muted small sub">Tin vừa đăng hoặc vừa được đẩy lên. Kéo ngang để xem thêm.</p>
        ${fresh.length ? `<div class="hscroll">${fresh.map(card).join('')}</div>` : '<div class="empty">Chưa có tin đăng nào.</div>'}
      </section>

      <section class="section">
        <div class="section-head"><h2>${ico('map')} Bản đồ đồ cũ khu Hòa Lạc</h2><span class="small muted">${esc(cl.address)}</span></div>
        <div class="map-wrap">
          <div class="map-main">
            <div class="seg map-tabs">
              <label><input type="radio" name="mapTab" value="list" checked><span>📍 Tin đăng trên bản đồ</span></label>
              <label><input type="radio" name="mapTab" value="google"><span>🌏 Google Maps</span></label>
            </div>
            <div id="homeMap" class="map"></div>
            <iframe id="gMap" class="map gmap" hidden title="Google Maps khu Hòa Lạc" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
          </div>
          <aside class="map-side">
            <b>Khu trọ / KTX</b>
            ${cl.areas.map(a => `<button class="area-row" data-area="${a.id}"><span>📍 ${esc(a.name)}</span><span class="count">${byArea[a.id] || 0} tin</span></button>`).join('')}
            <a id="gMapLink" class="btn ghost block small" href="${gMapsLink(cl.address)}" target="_blank" rel="noopener">Mở trong Google Maps ↗</a>
            <p class="small muted">Vị trí trên bản đồ là gần đúng theo khu vực, không phải địa chỉ chính xác của người bán.</p>
          </aside>
        </div>
      </section>

      ${free.length ? `<section class="section">
        <div class="section-head"><h2>${ico('gift')} Cho tặng 0đ</h2><a href="#/cho-tang">Vào mục Cho tặng →</a></div>
        ${grid(free)}
      </section>` : ''}

      <section class="trust-strip">
        <div><span class="ti">${ico('handshake')}</span><div><b>Gặp mặt, kiểm tra rồi trả</b><span>ReMarket không giữ tiền, không chuyển cọc cho người lạ.</span></div></div>
        <div><span class="ti">${ico('coin')}</span><div><b>0đ hoa hồng</b><span>${P.freePosts} tin miễn phí mỗi tài khoản, cho tặng không giới hạn.</span></div></div>
        <div><span class="ti">${ico('chat')}</span><div><b>Chat ngay trên web</b><span>Số điện thoại chỉ hiện khi người bán cho phép.</span></div></div>
        <div><span class="ti">${ico('broom')}</span><div><b>Tin luôn mới</b><span>Tin quá ${R.listingDays} ngày không cập nhật sẽ tự ẩn.</span></div></div>
      </section>
    </div>`;
  }
  function mountHome() {
    const goBuy = document.querySelector('[data-go-buy]');
    if (goBuy) goBuy.onclick = () => {
      document.getElementById('muaban').scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => document.querySelector('#heroSearch input').focus({ preventScroll: true }), 500);
    };
    document.getElementById('heroSearch').onsubmit = e => {
      e.preventDefault();
      go('/search' + qs({ q: e.target.q.value.trim() }));
    };

    bindContact($app);
    bindBuy($app);

    const cl = R.cluster(CID);
    const map = mountMap(document.getElementById('homeMap'), api.searchListings({ includeFree: true }));
    // Google Maps nhúng (iframe, không cần API key) — chỉ tải khi mở tab
    const gMap = document.getElementById('gMap');
    const gLink = document.getElementById('gMapLink');
    let gQuery = { q: cl.address, z: 14 };
    const setG = (q, z) => {
      gQuery = { q, z };
      gLink.href = gMapsLink(q);
      if (!gMap.hidden) gMap.src = gMapsEmbed(q, z);
    };
    document.querySelectorAll('input[name=mapTab]').forEach(r => r.onchange = () => {
      const google = r.value === 'google' && r.checked;
      gMap.hidden = !google;
      document.getElementById('homeMap').hidden = google;
      if (google) gMap.src = gMapsEmbed(gQuery.q, gQuery.z);
      else if (map) map.invalidateSize();
    });
    document.querySelectorAll('.area-row').forEach(b => b.onclick = () => {
      document.querySelectorAll('.area-row').forEach(x => x.classList.toggle('sel', x === b));
      const a = R.area(CID, b.dataset.area);
      setG(`${a.lat},${a.lng}`, 16);
      if (map) map.flyTo([a.lat, a.lng], 16);
      else if (gMap.hidden) go('/search' + qs({ area: a.id }));
    });
  }

  // ---------- Bảng giá & thanh toán ----------
  // Dấu ? nhỏ: rê chuột (máy tính) hoặc chạm (điện thoại) để xem giải thích thêm
  const tip = text => `<button type="button" class="tip" aria-label="Giải thích" data-tip="${esc(text)}">?</button>`;

  function pricingCards() {
    const items = [
      ['file', 'Mua thêm tin', money(P.extraPosts.price), `/ ${P.extraPosts.posts} tin`, 'Khi hết tin miễn phí', `Mỗi tài khoản có ${P.freePosts} tin bán / trao đổi miễn phí. Hết lượt thì mua gói ${P.extraPosts.posts} tin. Lượt đã mua không hết hạn; sửa tin và gia hạn tin không tốn lượt.`, 'posts', 'Mua gói'],
      ['up', 'Đẩy tin', money(P.bump.price), '/ lượt', 'Lên đầu “Mới đăng”', 'Làm mới thời gian đăng, đưa tin lên đầu mục “Mới đăng” trên trang chủ và kết quả sắp xếp theo mới nhất.', 'bump', 'Chọn tin'],
      ['bolt', 'Tin ưu tiên', money(P.featured.price), `/ ${P.featured.days} ngày`, 'Ô lớn trang chủ', `Tin hiện ở khu “Tin ưu tiên” trang chủ (ô lớn) và được ưu tiên đầu kết quả tìm kiếm trong ${P.featured.days} ngày. Mua thêm sẽ cộng dồn thời gian.`, 'featured', 'Chọn tin'],
      ['banner', 'Banner đối tác', money(P.banner.price), `/ ${P.banner.unit}`, 'Cho cửa hàng địa phương', `Banner hiển thị hai bên trang (mỗi vị trí ${money(P.banner.price)}/${P.banner.unit}), gắn nhãn “Quảng cáo”, tách riêng khỏi tin đồ cũ cá nhân. Dành cho quán in, sửa đồ, chuyển trọ, vệ sinh phòng quanh Hòa Lạc.`, 'banner', 'Đặt banner'],
    ];
    return `<div class="price-grid">${items.map(([ic, t, pr, unit, short, more, k, btn]) => `<div class="price-card ${k === 'featured' ? 'best' : ''}">
      ${k === 'featured' ? '<em>Nổi bật nhất</em>' : ''}
      <div class="pc-top"><span class="pc-ic">${ico(ic)}</span><b>${t}</b>${tip(more)}</div>
      <div class="pc-price"><span class="price">${pr}</span><span class="muted small">${unit}</span></div>
      <p class="pc-short">${short}</p>
      <button class="btn ${k === 'featured' ? 'primary' : 'ghost'} block small" data-buy="${k}">${btn}</button></div>`).join('')}</div>`;
  }

  /*
   * Thu tiền dịch vụ bằng chuyển khoản. Bấm "Lấy mã chuyển khoản" → máy chủ tạo yêu cầu chờ xác nhận kèm mã.
   * Người dùng chuyển khoản đúng nội dung; quản trị viên xác nhận khi nhận được tiền thì gói mới được kích hoạt.
   */
  function openCheckout(desc, amount, kind, opts, after) {
    const B = R.bank || {};
    const bankLine = B.account ? `${esc(B.name)} · <b>${esc(B.account)}</b>${B.holder ? ` · ${esc(B.holder)}` : ''}` : '<span class="muted">ReMarket sẽ gửi số tài khoản qua thông báo sau khi nhận yêu cầu.</span>';
    modal('💳 Thanh toán chuyển khoản', `
      <div class="checkout-sum"><span>${esc(desc)}</span><b class="price">${money(amount)}</b></div>
      <div id="payStep">
        <p class="small muted">Bấm nút dưới để nhận mã chuyển khoản. Gói được kích hoạt sau khi ReMarket xác nhận đã nhận tiền, thường trong vài giờ.</p>
        <button class="btn primary block" id="payBtn">Lấy mã chuyển khoản</button>
      </div>`, (m, close) => {
      const btn = m.querySelector('#payBtn');
      btn.onclick = guard(async () => {
        const p = await busy(btn, 'Đang tạo yêu cầu...', () => api.pay(kind, opts));
        m.querySelector('#payStep').innerHTML = `
          <div class="panel">
            <div class="small muted">Chuyển khoản tới</div>
            <div>${bankLine}</div>
            <div>Số tiền: <b>${money(p.amount)}</b></div>
            <div>Nội dung chuyển khoản: <b class="pay-code">${esc(p.code)}</b></div>
          </div>
          <p class="small muted">Ghi đúng nội dung <b>${esc(p.code)}</b> để ReMarket đối chiếu. Bạn sẽ nhận thông báo khi gói được kích hoạt. Xem lại mã trong Tài khoản → Gói & thanh toán.</p>
          <button class="btn primary block" id="payDone">Đã hiểu</button>`;
        m.querySelector('#payDone').onclick = () => { close(); if (after) after(); };
        toast('Đã tạo yêu cầu thanh toán, chờ xác nhận chuyển khoản', 'ok');
      });
    }, 'happy');
  }
  function openBuyPosts(after) {
    openCheckout(`Gói thêm ${P.extraPosts.posts} tin đăng`, P.extraPosts.price, 'posts', {}, after);
  }
  function serviceName(kind) { return kind === 'bump' ? 'Đẩy tin 1 lượt' : `Tin ưu tiên ${P.featured.days} ngày`; }
  function openServices(l) {
    modal('💎 Dịch vụ cho tin đăng', `
      <p class="muted">“<b>${esc(l.title)}</b>”</p>
      <div class="plans">
        <button class="plan" data-kind="bump"><b>🔝 Đẩy tin</b><span class="price">${money(P.bump.price)}</span><span class="small muted">/ lượt</span><span class="small">Làm mới tin, đưa lên đầu mục “Mới đăng”</span></button>
        <button class="plan best" data-kind="featured"><b>⚡ Tin ưu tiên</b><span class="price">${money(P.featured.price)}</span><span class="small muted">/ ${P.featured.days} ngày</span><span class="small">Ô lớn trang chủ, ưu tiên đầu kết quả tìm kiếm</span></button>
      </div>
      ${l.boosted ? `<p class="small">Tin đang ưu tiên thêm ${timeLeft(l.boostUntil)} — mua thêm sẽ cộng dồn.</p>` : ''}
      <p class="small muted">Dịch vụ trả phí chỉ tăng mức hiển thị, không thay đổi trách nhiệm mô tả trung thực sản phẩm.</p>`, (m, close) => {
      m.querySelectorAll('.plan').forEach(b => b.onclick = () => { close(); buyService(b.dataset.kind, l); });
    }, 'happy');
  }
  function buyService(kind, l) {
    openCheckout(`${serviceName(kind)} – ${l.title}`, P[kind].price, kind, { listingId: l.id }, render);
  }
  function pickListing(kind) {
    const me = api.currentUser();
    const ls = api.searchListings({ seller: me.id, sort: 'new' });
    if (!ls.length) { toast('Bạn chưa có tin nào đang hiển thị.', 'err'); go('/post'); return; }
    modal(kind === 'bump' ? '🔝 Chọn tin để đẩy' : '⚡ Chọn tin ưu tiên', `
      <div class="radio-list">${ls.map((l, i) => `<label class="radio-row"><input type="radio" name="lid" value="${l.id}" ${i ? '' : 'checked'}> <span class="grow ellipsis">${esc(l.title)}</span>${l.boosted ? '<span class="badge b-boost">⚡</span>' : ''}</label>`).join('')}</div>
      <button class="btn primary block" id="pickBtn">Tiếp tục</button>`, (m, close) => {
      m.querySelector('#pickBtn').onclick = () => {
        const id = m.querySelector('input[name=lid]:checked').value;
        close();
        buyService(kind, api.getListing(id));
      };
    }, 'happy');
  }
  function openBannerForm(side) {
    modal('🪧 Đặt banner đối tác', `
      <p class="small muted">Banner hiển thị ở hai bên trang chủ, tìm kiếm và chi tiết tin, gắn nhãn “Quảng cáo”. Hàng hóa của đối tác không được đưa vào danh mục đồ cũ cá nhân.</p>
      <form id="adForm" class="form">
        <label>Tên cửa hàng / doanh nghiệp<input name="shop" required placeholder="VD: Quán in Tân Photo"></label>
        <label>Số điện thoại liên hệ<input name="phone" required pattern="0[0-9 ]{9,12}" placeholder="09xxxxxxxx"></label>
        <div class="row2">
          <label>Vị trí<select name="side"><option value="left" ${side === 'right' ? '' : 'selected'}>Bên trái</option><option value="right" ${side === 'right' ? 'selected' : ''}>Bên phải</option></select></label>
          <label>Thời hạn<select name="months"><option value="1">1 tháng</option><option value="2">2 tháng</option><option value="3">3 tháng</option></select></label>
        </div>
        <div class="checkout-sum"><span>Tổng</span><b class="price" id="adTotal">${money(P.banner.price)}</b></div>
        <button class="btn primary block">Tiếp tục thanh toán</button>
      </form>`, (m, close) => {
      const f = m.querySelector('#adForm');
      f.months.onchange = () => { m.querySelector('#adTotal').textContent = money(P.banner.price * Number(f.months.value)); };
      f.onsubmit = e => {
        e.preventDefault();
        const opts = { shop: f.shop.value.trim(), phone: f.phone.value.trim(), side: f.side.value, months: Number(f.months.value) };
        close();
        openCheckout(`Banner ${opts.side === 'right' ? 'bên phải' : 'bên trái'} ${opts.months} tháng`, P.banner.price * opts.months, 'banner', opts, renderHeader);
      };
    }, 'happy');
  }
  function bindBuy(root) {
    root.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => {
      if (!requireLogin('Đăng nhập để mua dịch vụ.')) return;
      const k = b.dataset.buy;
      if (k === 'posts') openBuyPosts(render);
      else if (k === 'bump' || k === 'featured') pickListing(k);
      else openBannerForm();
    });
  }

  function viewPricing() {
    const me = api.currentUser();
    const q = me ? api.quota() : null;
    return `<div class="container page">
      <div class="pricing-hero">
        <h1>${ico('gem', 'h-ico')} Bảng giá</h1>
        <p class="muted">Xem, tìm và nhắn tin <b>miễn phí</b>. Chỉ trả khi muốn đăng thêm hoặc nổi bật hơn.</p>
        ${q && !api.isAdmin(me) ? `<div class="quota-pill">${ico('file')} Còn <b>${q.freeLeft}/${P.freePosts}</b> tin miễn phí${q.credits ? ` · <b>${q.credits}</b> lượt đã mua` : ''} <a href="#/me?tab=payments">Lịch sử ${ico('arrow')}</a></div>` : ''}
      </div>

      <div class="free-row">
        <div class="free-chip"><b>${P.freePosts} tin</b><span>miễn phí / tài khoản</span>${tip(`Mỗi tài khoản được đăng ${P.freePosts} tin bán hoặc trao đổi miễn phí. Sửa tin và gia hạn tin không tốn lượt.`)}</div>
        <div class="free-chip"><b>0đ</b><span>tin cho tặng</span>${tip(`Tin cho tặng luôn miễn phí, không giới hạn và không tính vào ${P.freePosts} tin miễn phí.`)}</div>
        <div class="free-chip"><b>0đ</b><span>hoa hồng</span>${tip('ReMarket không thu phí theo giá trị món đồ. Người mua trả tiền trực tiếp cho người bán.')}</div>
        <div class="free-chip"><b>${R.listingDays} ngày</b><span>hiển thị / tin</span>${tip(`Tin không được cập nhật sau ${R.listingDays} ngày sẽ tự ẩn. Gia hạn miễn phí nếu món đồ vẫn còn.`)}</div>
      </div>

      <h2 class="pricing-sub">Dịch vụ trả phí ${tip('Thanh toán bằng chuyển khoản theo mã hướng dẫn. Dịch vụ được kích hoạt sau khi ReMarket xác nhận đã nhận tiền, thường trong vài giờ. Dịch vụ chỉ tăng mức hiển thị, không bảo đảm món đồ bán được.')}</h2>
      ${pricingCards()}

      <div class="fold-list">
        <details class="fold">
          <summary>${ico('help')} Câu hỏi thường gặp</summary>
          <div class="fold-body">
            <p><b>Hết tin miễn phí thì sao?</b> Mua gói ${P.extraPosts.posts} tin giá ${money(P.extraPosts.price)}. Lượt đã mua không hết hạn.</p>
            <p><b>Tin có hết hạn không?</b> Sau ${R.listingDays} ngày không cập nhật, tin tự ẩn. Gia hạn miễn phí.</p>
            <p><b>Thanh toán thế nào?</b> Chuyển khoản đúng nội dung mã được cấp; quản trị viên xác nhận thì dịch vụ kích hoạt.</p>
            <p><b>Tin vi phạm có được hoàn phí?</b> Không. Xem <a href="#/dieu-khoan">Điều khoản</a>.</p>
          </div>
        </details>
        <details class="fold">
          <summary>${ico('file')} Bảng giá chi tiết</summary>
          <div class="fold-body table-wrap">
            <table class="pay-table">
              <tr><th>Dịch vụ</th><th>Giá</th><th>Ghi chú</th></tr>
              <tr><td>Đăng cơ bản</td><td>${P.freePosts} tin miễn phí</td><td>Sửa, gia hạn không tốn lượt</td></tr>
              <tr><td>Tin cho tặng</td><td>0đ</td><td>Không giới hạn</td></tr>
              <tr><td>Mua thêm tin</td><td>${money(P.extraPosts.price)} / ${P.extraPosts.posts} tin</td><td>Không hết hạn</td></tr>
              <tr><td>Đẩy tin</td><td>${money(P.bump.price)} / lượt</td><td>Lên đầu “Mới đăng”</td></tr>
              <tr><td>Tin ưu tiên</td><td>${money(P.featured.price)} / ${P.featured.days} ngày</td><td>Cộng dồn khi mua thêm</td></tr>
              <tr><td>Banner đối tác</td><td>${money(P.banner.price)} / ${P.banner.unit} / vị trí</td><td>Gắn nhãn “Quảng cáo”</td></tr>
              <tr><td><b>Hoa hồng</b></td><td><b>0đ</b></td><td>Không thu theo giá món đồ</td></tr>
            </table>
          </div>
        </details>
      </div>
    </div>`;
  }
  function mountPricing(q) {
    bindBuy($app);
    if (q.banner && requireLogin('Đăng nhập để đặt banner.')) openBannerForm(q.banner);
  }

  // ---------- Cho tặng (mục riêng) ----------
  function viewFree(q) {
    const cl = R.cluster(CID);
    const ls = api.searchListings({ type: 'free', area: q.area, cat: q.cat, q: q.q, sort: 'near' });
    const chip = (key, val, label) => `<a href="#/cho-tang${qs(Object.assign({}, q, { [key]: val }))}" class="chip ${(q[key] || '') === val ? 'on' : ''}">${label}</a>`;
    return `<div class="container page">
      <section class="panel">
        <div class="results-head">
          <div><h1>${ico('gift', 'h-ico')} Cho tặng 0đ</h1>
            <p class="muted">Đồ còn dùng được, người đăng cho tặng miễn phí. Tin cho tặng luôn miễn phí và không tính vào hạn mức ${P.freePosts} tin của tài khoản.</p></div>
          <a href="#/post?type=free" class="btn primary">${ico('plus')} Đăng đồ cho tặng</a>
        </div>
        <div class="chips">${chip('area', '', 'Mọi khu vực')}${cl.areas.map(a => chip('area', a.id, '📍 ' + a.name)).join('')}</div>
        <div class="chips" style="margin-top:8px">${chip('cat', '', 'Mọi danh mục')}${R.categories.map(c => chip('cat', c.id, c.icon + ' ' + c.name)).join('')}</div>
      </section>
      <div class="muted small sub">${ls.length} món đang cho tặng</div>
      ${grid(ls, 'Chưa có món nào đang cho tặng ở khu vực này. <a href="#/post?type=free">Đăng đồ cho tặng</a>')}
    </div>`;
  }

  // ---------- Thông báo ----------
  function viewNotifications(q) {
    if (!api.currentUser()) return loginWall('Đăng nhập để xem thông báo.');
    const f = q.f || '';
    const all = api.notifications();
    const ns = f ? all.filter(n => n.kind === f) : all;
    const filters = [['', 'Tất cả'], ['status', '📌 Tin đăng'], ['report', '🚩 Kiểm duyệt'], ['pay', '💳 Thanh toán'], ['system', '📣 Hệ thống']];
    return `<div class="container page narrow">
      <div class="results-head"><h1>${ico('bell', 'h-ico')} Thông báo</h1>${all.some(n => !n.read) ? '<button class="btn ghost small" id="readAll2">Đánh dấu tất cả đã đọc</button>' : ''}</div>
      <div class="chips nf">${filters.map(([k, t]) => `<a href="#/notifications${qs({ f: k })}" class="chip ${f === k ? 'on' : ''}">${t}</a>`).join('')}</div>
      <div class="panel notif-list">${ns.length ? ns.map(notifRow).join('') : '<div class="empty">Không có thông báo nào.</div>'}</div>
    </div>`;
  }
  function mountNotifications() {
    bindNotifRows($app);
    const b = document.getElementById('readAll2');
    if (b) b.onclick = () => { api.markNotificationsRead(); render(); };
  }

  // ---------- Tìm kiếm ----------
  function viewSearch(q) {
    if (q.type === 'free') { setTimeout(() => go('/cho-tang' + qs({ area: q.area, cat: q.cat })), 0); return ''; }
    const cl = R.cluster(CID);
    const rs = api.searchListings(q);
    const opt = (v, label, cur) => `<option value="${esc(v)}" ${String(cur || '') === String(v) ? 'selected' : ''}>${esc(label)}</option>`;
    const activeCount = ['cat', 'type', 'min', 'max', 'school', 'area', 'dist', 'cond'].filter(k => q[k]).length;

    return `<div class="container page">
      <div class="search-layout">
        <aside class="filters ${q._open ? 'open' : ''}" id="filters">
          <form id="filterForm">
            <div class="filters-head"><b>Bộ lọc</b><a href="#/search${qs({ q: q.q })}" class="small">Xóa lọc</a></div>
            <label>Từ khóa<input name="q" value="${esc(q.q || '')}" placeholder="VD: quạt"></label>
            <label>Hình thức
              <div class="seg">
                ${[['', 'Tất cả'], ['sell', 'Bán'], ['trade', 'Trao đổi']].map(([v, t]) => `<label><input type="radio" name="type" value="${v}" ${(q.type || '') === v ? 'checked' : ''}><span>${t}</span></label>`).join('')}
              </div>
              <a href="#/cho-tang" class="small">🎁 Đồ cho tặng nằm ở mục Cho tặng →</a>
            </label>
            <label>Danh mục<select name="cat">${opt('', 'Tất cả danh mục', q.cat)}${R.categories.map(c => opt(c.id, c.icon + ' ' + c.name, q.cat)).join('')}</select></label>
            <label>Khoảng giá (đ)
              <div class="row2"><input name="min" type="number" min="0" step="10000" placeholder="Từ" value="${esc(q.min || '')}"><input name="max" type="number" min="0" step="10000" placeholder="Đến" value="${esc(q.max || '')}"></div>
              <div class="chips">${[[0, 100000, '< 100k'], [100000, 300000, '100–300k'], [300000, 1000000, '300k–1tr'], [1000000, '', '> 1tr']].map(([a, b, t]) => `<button type="button" class="chip" data-min="${a}" data-max="${b}">${t}</button>`).join('')}</div>
            </label>
            <label>Khu trọ / KTX<select name="area">${opt('', 'Tất cả khu vực', q.area)}${cl.areas.map(a => opt(a.id, a.name, q.area)).join('')}</select></label>
            <label>Trường / nhóm người dùng<select name="school">${opt('', 'Tất cả', q.school)}${cl.schools.map(s => opt(s, s, q.school)).join('')}</select></label>
            <label>Khoảng cách tối đa<select name="dist">${opt('', 'Không giới hạn', q.dist)}${[1, 2, 3, 5].map(d => opt(d, 'Trong ' + d + ' km', q.dist)).join('')}</select></label>
            <label>Tình trạng<select name="cond">${opt('', 'Mọi tình trạng', q.cond)}${R.conditions.map(c => opt(c, c, q.cond)).join('')}</select></label>
            <input type="hidden" name="sort" value="${esc(q.sort || '')}">
            <button class="btn primary block">Áp dụng</button>
          </form>
        </aside>
        <section>
          <div class="results-head">
            <div><h2>${q.q ? `Kết quả cho “${esc(q.q)}”` : 'Tất cả tin đăng'}</h2><div class="muted small">${rs.length} tin đang hiển thị tại Hòa Lạc · tin đã bán hoặc đã tự ẩn không hiện ở đây</div></div>
            <div class="results-tools">
              <button class="btn ghost show-sm" id="toggleFilters">⚙ Lọc${activeCount ? ` (${activeCount})` : ''}</button>
              <select id="sortSel">
                ${opt('priority', 'Phù hợp nhất', q.sort || 'priority')}${opt('near', 'Gần nhất', q.sort)}${opt('new', 'Mới nhất', q.sort)}${opt('priceAsc', 'Giá thấp → cao', q.sort)}${opt('priceDesc', 'Giá cao → thấp', q.sort)}
              </select>
            </div>
          </div>
          ${grid(rs, 'Không tìm thấy tin phù hợp. Thử bỏ bớt bộ lọc.')}
        </section>
      </div>
    </div>`;
  }
  function mountSearch(q) {
    const f = document.getElementById('filterForm');
    if (!f) return;
    const submit = () => {
      const d = Object.fromEntries(new FormData(f).entries());
      go('/search' + qs(d));
    };
    f.onsubmit = e => { e.preventDefault(); submit(); };
    f.querySelectorAll('input[type=radio], select').forEach(el => el.onchange = submit);
    f.querySelectorAll('.chip').forEach(c => c.onclick = () => { f.min.value = c.dataset.min; f.max.value = c.dataset.max; submit(); });
    document.getElementById('sortSel').onchange = e => go('/search' + qs(Object.assign({}, q, { sort: e.target.value })));
    document.getElementById('toggleFilters').onclick = () => document.getElementById('filters').classList.toggle('open');
  }

  // ---------- Chi tiết tin ----------
  function viewItem(id) {
    const l = api.getListing(id, true);
    if (!l) return notFound('Tin đăng không tồn tại hoặc đã bị xóa.');
    const me = api.currentUser();
    const admin = api.isAdmin(me);
    const seller = api.getUser(l.seller);
    const cat = R.category(l.cat);
    const mine = me && me.id === l.seller;
    if ((l.status === 'removed' || l.status === 'hidden') && !mine && !admin) return notFound('Tin này đã bị ẩn hoặc gỡ do vi phạm quy định cộng đồng.');
    const isFree = l.type === 'free';
    const similar = api.searchListings(isFree ? { type: 'free', exclude: l.id } : { cat: l.cat, exclude: l.id }).slice(0, 4);
    const imgs = l.images && l.images.length ? l.images : [null];
    const sellerListings = api.searchListings({ seller: seller.id, includeFree: true }).length;

    let statusNote = '';
    if (l.status === 'sold') statusNote = `<div class="notice">✔ ${doneLabel(l)} ${l.soldAt ? timeAgo(l.soldAt) : ''}.</div>`;
    if (l.status === 'expired') statusNote = `<div class="notice warn">Tin đã tự ẩn vì ${R.listingDays} ngày chưa cập nhật.${mine ? ' Gia hạn miễn phí nếu món đồ vẫn còn.' : ''}</div>`;
    if (l.status === 'hidden') statusNote = `<div class="notice warn">🚩 Tin đang bị ẩn: ${esc(l.modNote)}${mine ? ' Sửa tin để hiển thị lại.' : ''}</div>`;
    if (l.status === 'removed') statusNote = `<div class="notice warn">🚩 Tin đã bị gỡ: ${esc(l.modNote)}</div>`;

    let actions = '';
    if (mine) {
      if (l.status === 'available') actions = `<a href="#/post?edit=${l.id}" class="btn ghost">✏ Sửa tin</a>
        <button class="btn primary" data-act="sold">✔ ${doneLabel(l)}</button>
        ${isFree ? '' : '<button class="btn boost" data-act="boost">⚡ Đẩy tin / Tin ưu tiên</button>'}
        <button class="btn ghost" data-act="renew">↻ Gia hạn ${R.listingDays} ngày</button>`;
      else if (l.status === 'expired') actions = `<button class="btn primary" data-act="renew">↻ Gia hạn miễn phí</button><button class="btn ghost" data-act="sold">✔ ${doneLabel(l)}</button>`;
      else if (l.status === 'hidden') actions = `<a href="#/post?edit=${l.id}" class="btn primary">✏ Sửa tin để hiển thị lại</a>`;
      else if (l.status === 'sold') actions = `<button class="btn ghost" data-act="reopen">↺ Mở bán lại</button>`;
    } else if (l.status === 'available' && !admin) {
      actions = `<button class="btn primary" data-act="chat">${ico('chat')} Nhắn tin người bán</button>`;
    }

    return `<div class="container page">
      <nav class="crumbs"><a href="#/">Trang chủ</a> › ${isFree ? '<a href="#/cho-tang">🎁 Cho tặng</a>' : `<a href="#/search${qs({ cat: l.cat })}">${cat.name}</a>`} › <span>${esc(l.title)}</span></nav>
      <div class="item-layout">
          <div class="gallery">
            <div class="gallery-main" id="galMain">${imgs[0] ? `<img src="${imgs[0]}" alt="">` : thumb(l, 'big')}</div>
            ${imgs.length > 1 ? `<div class="gallery-thumbs">${imgs.map((s, i) => `<button data-i="${i}" class="${i === 0 ? 'sel' : ''}"><img src="${s}" alt=""></button>`).join('')}</div>` : ''}
          </div>

          <div class="item-details">
          <div class="panel">
            <h3>Mô tả</h3>
            <p class="desc">${esc(l.desc || 'Người bán chưa viết mô tả.').replace(/\n/g, '<br>')}</p>
            <div class="specs">
              <div><span>Danh mục</span><b>${cat.icon} ${cat.name}</b></div>
              <div><span>Tình trạng</span><b>${esc(l.condition)}</b></div>
              <div><span>Đã sử dụng</span><b>${esc(l.usedTime || '—')}</b></div>
              <div><span>Trường / nhóm</span><b>${esc(l.school || '—')}</b></div>
              <div><span>Khu vực</span><b>${esc(areaName(l.area))}</b></div>
              <div><span>Khoảng cách</span><b>~${l.distance} km</b></div>
            </div>
            ${l.type === 'trade' ? `<div class="notice trade">🔁 <b>Muốn đổi lấy:</b> ${esc(l.tradeFor)}</div>` : ''}
          </div>

          <div class="panel">
            <h3>${ico('map')} Khu vực giao dịch</h3>
            <p class="small muted">📍 ${esc(areaName(l.area))}, ${esc(R.cluster(CID).address)} · Vị trí gần đúng – hãy hẹn gặp ở nơi công cộng. <a href="${gMapsLink((R.area(CID, l.area) || {}).lat + ',' + (R.area(CID, l.area) || {}).lng)}" target="_blank" rel="noopener">Xem trên Google Maps ↗</a></p>
            <div id="itemMap" class="map sm"></div>
          </div>
          </div>

        <aside class="item-side">
          <div class="panel">
            <div class="item-badges">${typeBadge[l.type]}${l.boosted ? '<span class="badge b-boost">⚡ Ưu tiên</span>' : ''}</div>
            <h1 class="item-title">${esc(l.title)}</h1>
            <div class="item-price">${priceLabel(l)}</div>
            <div class="muted small">📍 ${esc(areaName(l.area))} · ~${l.distance} km · Đăng ${timeAgo(l.createdAt)} · 👁 ${l.views}</div>
            ${mine && l.status === 'available' ? `<div class="small muted">Tự ẩn sau ${timeLeft(l.expiresAt)} nếu không cập nhật.</div>` : ''}
            ${statusNote}
            <div class="item-actions">${actions}</div>
            ${!mine && !admin && l.status === 'available' ? `<button class="link-btn small" data-act="report">🚩 Báo cáo tin đăng</button>` : ''}
          </div>

          <div class="panel">
            <a class="seller" href="#/user/${seller.id}">
              ${avatar(seller, 'lg')}
              <div>
                <b>${esc(seller.name)}</b>
                <div>${emailBadge(seller)}</div>
                <div class="small muted">${esc(seller.school)} · ${sellerListings} tin đang hiển thị · Tham gia ${fmtDate(seller.joinedAt)}</div>
              </div>
            </a>
            ${mine || admin || l.status !== 'available' ? '' : sellerContact(seller)}
          </div>

          <div class="panel safety">
            <b>${ico('shield')} Giao dịch an toàn</b>
            <ul>
              <li>Hẹn gặp ở nơi công cộng: cổng trường, thư viện, căng tin.</li>
              <li>Kiểm tra kỹ hàng rồi mới trả tiền.</li>
              <li>Không chuyển khoản đặt cọc cho người lạ.</li>
              <li>ReMarket không giữ tiền và không bảo đảm chất lượng hàng; xác thực email không thay thế việc kiểm tra hàng.</li>
            </ul>
            <p class="small muted legal-note">ReMarket là nền tảng trung gian, không sở hữu và không chịu trách nhiệm pháp lý về món đồ, quyền sở hữu hay giao dịch này. <a href="#/dieu-khoan">Điều khoản</a></p>
          </div>
        </aside>
      </div>

      ${similar.length ? `<section class="section"><div class="section-head"><h2>${isFree ? 'Đồ cho tặng khác' : 'Tin tương tự gần bạn'}</h2></div>${grid(similar)}</section>` : ''}
    </div>`;
  }
  function mountItem(id) {
    const l = api.getListing(id);
    if (!l) return;
    const main = document.getElementById('galMain');
    document.querySelectorAll('.gallery-thumbs button').forEach(b => b.onclick = () => {
      main.innerHTML = `<img src="${l.images[b.dataset.i]}" alt="">`;
      document.querySelectorAll('.gallery-thumbs button').forEach(x => x.classList.toggle('sel', x === b));
    });
    const act = {
      chat: guard(() => { if (!requireLogin('Đăng nhập để nhắn tin người bán.')) return; const c = api.startConversation(id); go('/chat/' + c.id); }),
      sold: () => openMarkSold(l),
      reopen: guard(() => { api.reopen(id); toast('Tin đã hiển thị lại', 'ok'); render(); }),
      renew: guard(() => { api.renew(id); toast(`Đã gia hạn miễn phí ${R.listingDays} ngày`, 'ok'); render(); }),
      boost: () => openServices(l),
      report: () => { if (requireLogin('Đăng nhập để gửi báo cáo.')) openReport(l); },
    };
    document.querySelectorAll('[data-act]').forEach(b => b.onclick = () => act[b.dataset.act]());
    bindContact($app);
    const ll = listingLatLng(l);
    if (ll) mountMap(document.getElementById('itemMap'), [l], { center: ll, zoom: 15, single: true });
  }

  function openMarkSold(l) {
    modal(`✔ ${doneLabel(l)}?`, `
      <p class="muted">“<b>${esc(l.title)}</b>” sẽ được đánh dấu <b>${doneLabel(l).toLowerCase()}</b> để người tìm kiếm không liên hệ nhầm. Chỉ bạn mới thay đổi được trạng thái này.</p>
      <button class="btn primary block" id="soldBtn">Xác nhận ${doneLabel(l).toLowerCase()}</button>`, (m, close) => {
      m.querySelector('#soldBtn').onclick = guard(() => {
        api.markSold(l.id);
        close();
        toast(`Đã cập nhật: ${doneLabel(l).toLowerCase()} 🎉`, 'ok');
        render();
      });
    }, 'happy');
  }

  function openReport(l) {
    const reasons = ['Đòi đặt cọc / chuyển khoản trước', 'Ảnh không thật, sai thông tin', 'Hàng cấm, hàng không được phép đăng', 'Tin rác, spam thương mại', 'Đã bán nhưng chưa cập nhật', 'Khác'];
    modal('🚩 Báo cáo tin đăng', `
      <form id="repForm" class="form">
        <div class="radio-list">${reasons.map((r, i) => `<label class="radio-row"><input type="radio" name="reason" value="${esc(r)}" ${i === 0 ? 'checked' : ''}> ${r}</label>`).join('')}</div>
        <label>Mô tả thêm (không bắt buộc)<textarea name="note" rows="3"></textarea></label>
        <p class="small muted">Báo cáo được quản trị viên kiểm tra trong vòng 24 giờ.</p>
        <button class="btn danger block">Gửi báo cáo</button>
      </form>`, (m, close) => {
      m.querySelector('#repForm').onsubmit = guard(e => {
        e.preventDefault();
        api.report(l.id, e.target.reason.value, e.target.note.value);
        close();
        toast('Cảm ơn bạn! Quản trị viên sẽ kiểm tra tin này trong 24 giờ.', 'ok');
        renderHeader();
      });
    }, 'worry');
  }

  // ---------- Đăng / sửa tin ----------
  let draftImages = [];

  function viewPost(q) {
    const me = api.currentUser();
    if (!me) return loginWall('Đăng nhập để đăng tin bán, trao đổi hoặc cho tặng.');
    if (api.isAdmin(me)) return notFound('Tài khoản quản trị không đăng tin.');
    if (!me.emailVerified) return `<div class="container page narrow"><div class="empty big">✉<p>Xác thực email trước khi đăng tin.</p><a class="btn primary" href="#/verify">Xác thực email</a></div></div>`;
    const editing = q.edit ? api.getListing(q.edit) : null;
    if (q.edit && (!editing || editing.seller !== me.id || editing.status === 'removed')) return notFound('Không thể sửa tin này.');
    if (!editing && me.restricted) return notFound('Tài khoản đang bị hạn chế đăng tin do vi phạm quy định nhiều lần.');
    const cl = R.cluster(CID);
    const l = editing || {
      type: q.type || 'sell', title: '', cat: '', price: '', tradeFor: '', condition: 'Tốt', usedTime: '', desc: '',
      school: me.school, area: me.area, images: [],
    };
    draftImages = (l.images || []).slice();
    const opt = (v, t, cur) => `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(t)}</option>`;

    return `<div class="container page narrow">
      <h1>${editing ? 'Sửa tin đăng' : 'Đăng tin mới'}</h1>
      <p class="muted">Tin hợp lệ được hiển thị ngay và kiểm duyệt sau. Ghi rõ tình trạng, lỗi nếu có và khu vực giao dịch để người mua không phải hỏi lại.</p>
      ${editing && editing.status === 'hidden' ? `<div class="notice warn">🚩 Tin đang bị ẩn: ${esc(editing.modNote)} Lưu thay đổi để hiển thị lại.</div>` : ''}
      ${editing ? '' : quotaBox()}
      <div class="notice" id="freeNote" hidden>🎁 Tin cho tặng luôn miễn phí và không tính vào hạn mức ${P.freePosts} tin của tài khoản. Tin sẽ nằm ở mục <a href="#/cho-tang">Cho tặng</a>.</div>
      <form id="postForm" class="form panel">
        <label>Hình thức
          <div class="seg big">
            ${[['sell', '💰 Bán'], ['trade', '🔁 Trao đổi'], ['free', '🎁 Cho tặng (0đ)']].filter(([v]) => !editing || (v === 'free') === (l.type === 'free')).map(([v, t]) => `<label><input type="radio" name="type" value="${v}" ${l.type === v ? 'checked' : ''}><span>${t}</span></label>`).join('')}
          </div>
        </label>

        <label>Ảnh thật của sản phẩm * <span class="muted small">(tối đa 6 ảnh, ảnh đầu là ảnh bìa; không dùng ảnh mạng)</span>
          <div class="uploader" id="uploader"></div>
          <input type="file" id="fileInput" accept="image/*" multiple hidden>
        </label>

        <label>Tiêu đề *<input name="title" maxlength="80" value="${esc(l.title)}" placeholder="VD: Quạt đứng Senko còn chạy êm"></label>

        <div class="row2">
          <label>Danh mục *<select name="cat">${opt('', '— Chọn danh mục —', l.cat)}${R.categories.map(c => opt(c.id, c.icon + ' ' + c.name, l.cat)).join('')}</select></label>
          <label>Tình trạng *<select name="condition">${R.conditions.map(c => opt(c, c, l.condition)).join('')}</select></label>
        </div>

        <div class="row2">
          <label data-show="sell trade">Giá <span data-show="trade" class="muted small">(tùy chọn, nếu chấp nhận bán)</span><input name="price" type="number" min="0" step="1000" value="${esc(l.price || '')}" placeholder="VD: 120000"></label>
          <label>Thời gian đã sử dụng<input name="usedTime" value="${esc(l.usedTime)}" placeholder="VD: 1 năm, 6 tháng"></label>
        </div>

        <label data-show="trade">Muốn đổi lấy *<input name="tradeFor" value="${esc(l.tradeFor || '')}" placeholder="VD: Chuột không dây, sách IELTS..."></label>

        <label>Mô tả tình trạng và lỗi<textarea name="desc" rows="4" placeholder="Tình trạng chi tiết, lỗi (nếu có), phụ kiện đi kèm, lý do bán, thời gian có thể gặp...">${esc(l.desc)}</textarea></label>

        <div class="row2">
          <label>Trường / nhóm<select name="school">${cl.schools.map(s => opt(s, s, l.school)).join('')}</select></label>
          <label>Khu vực giao dịch *<select name="area">${cl.areas.map(a => opt(a.id, a.name, l.area)).join('')}</select></label>
        </div>

        <div class="terms-box">
          <label class="check"><input type="checkbox" name="commit" ${editing ? 'checked' : ''}> Tôi cam kết món đồ <b>thuộc quyền sở hữu hợp pháp của tôi</b>, không phải hàng cấm hay hàng không rõ nguồn gốc theo pháp luật Việt Nam, và tôi tự chịu trách nhiệm về tin đăng này.</label>
          <p class="small muted">Tin vi phạm sẽ bị ẩn hoặc gỡ, tái phạm có thể bị khóa quyền đăng. Xem <a href="#/dieu-khoan" target="_blank">danh mục hàng cấm</a>.</p>
        </div>

        <div class="form-actions">
          ${editing ? `<button type="button" class="btn danger ghost" id="delBtn">Xóa tin</button>` : '<span></span>'}
          <button class="btn primary">${editing ? 'Lưu thay đổi' : 'Đăng tin'}</button>
        </div>
      </form>
    </div>`;
  }
  function quotaBox() {
    const q = api.quota();
    const ok = q.freeLeft || q.credits;
    return `<div class="quota ${ok ? '' : 'out'}" id="quotaBox">
      <span>📝 Tài khoản còn <b>${q.freeLeft}/${P.freePosts}</b> tin bán / trao đổi miễn phí · <b>${q.credits}</b> lượt đã mua${ok ? '' : ' — <b>cần mua thêm để đăng tin bán</b>'}</span>
      <button type="button" class="btn small boost" id="buyPosts">+ Mua ${P.extraPosts.posts} tin – ${money(P.extraPosts.price)}</button>
    </div>`;
  }

  function mountPost(q) {
    const f = document.getElementById('postForm');
    if (!f) return;
    const up = document.getElementById('uploader');
    const fileInput = document.getElementById('fileInput');

    const renderImages = () => {
      up.innerHTML = draftImages.map((s, i) => `<div class="up-img"><img src="${s}" alt="">${i === 0 ? '<span class="cover">Bìa</span>' : ''}<button type="button" data-rm="${i}">✕</button></div>`).join('')
        + (draftImages.length < 6 ? `<button type="button" class="up-add" id="upAdd">📷<span>Thêm ảnh</span></button>` : '');
      up.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { draftImages.splice(Number(b.dataset.rm), 1); renderImages(); });
      const add = document.getElementById('upAdd');
      if (add) add.onclick = () => fileInput.click();
    };
    fileInput.onchange = async () => {
      const files = [...fileInput.files].slice(0, 6 - draftImages.length);
      for (const file of files) draftImages.push(await resizeImage(file, 900, 0.72));
      fileInput.value = '';
      renderImages();
    };
    renderImages();

    const applyType = () => {
      const t = f.type.value;
      f.querySelectorAll('[data-show]').forEach(el => { el.hidden = !el.dataset.show.split(' ').includes(t); });
      // Hạn mức chỉ áp dụng cho tin bán / trao đổi
      const box = document.getElementById('quotaBox');
      if (box) box.hidden = t === 'free';
      document.getElementById('freeNote').hidden = t !== 'free';
    };
    f.querySelectorAll('input[name=type]').forEach(r => r.onchange = applyType);

    const refreshQuota = () => {
      const box = document.getElementById('quotaBox');
      if (box) { box.outerHTML = quotaBox(); document.getElementById('buyPosts').onclick = () => openBuyPosts(refreshQuota); }
      applyType();
    };
    refreshQuota();

    const submitPost = async () => {
      const type = f.type.value;
      const data = {
        type, title: f.title.value.trim(), cat: f.cat.value, condition: f.condition.value,
        price: type === 'free' ? 0 : Number(f.price.value || 0), usedTime: f.usedTime.value.trim(),
        tradeFor: type === 'trade' ? f.tradeFor.value.trim() : '', desc: f.desc.value.trim(),
        school: f.school.value, area: f.area.value, images: draftImages.slice(),
      };
      const btn = f.querySelector('.form-actions .btn.primary');
      const saved = await busy(btn, 'Đang tải ảnh và lưu tin...', () => (q.edit ? api.updateListing(q.edit, data) : api.createListing(data)));
      toast(q.edit ? 'Đã lưu thay đổi' : 'Đăng tin thành công 🎉 Tin đã hiển thị.', 'ok');
      go('/item/' + saved.id);
    };
    f.onsubmit = async e => {
      e.preventDefault();
      if (!f.commit.checked) { toast('Bạn cần tick cam kết quyền sở hữu và hàng hợp pháp trước khi đăng.', 'err'); f.commit.closest('.terms-box').classList.add('shake'); setTimeout(() => f.commit.closest('.terms-box').classList.remove('shake'), 600); return; }
      try { await submitPost(); } catch (err) {
        toast(err.message, 'err');
        // Hết lượt miễn phí → mua gói 5.000đ/2 tin (chờ xác nhận chuyển khoản)
        if (err.code === 'QUOTA') openBuyPosts(refreshQuota);
        if (err.code === 'VERIFY') go('/verify' + qs({ next: '/post' }));
      }
    };

    const del = document.getElementById('delBtn');
    if (del) del.onclick = guard(async () => {
      if (!await confirmBox('Xóa vĩnh viễn tin này? Ảnh của tin cũng bị xóa, không lấy lại được đâu.', { title: '🗑 Xóa tin đăng?', ok: 'Xóa luôn', danger: true })) return;
      await api.deleteListing(q.edit);
      toast('Đã xóa tin');
      go('/me');
    });
  }

  function resizeImage(file, max, quality) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * scale);
          c.height = Math.round(img.height * scale);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', quality));
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  const payStatus = s => ({ pending: '<span class="badge b-trade">⏳ Chờ xác nhận</span>', confirmed: '<span class="badge b-free">✔ Đã kích hoạt</span>', rejected: '<span class="badge b-sell">✕ Chưa nhận được tiền</span>' }[s] || '');

  // ---------- Trang của tôi ----------
  function viewMe(q) {
    const me = api.currentUser();
    if (!me) return loginWall('Đăng nhập để quản lý tin đăng.');
    const admin = api.isAdmin(me);
    const tab = admin ? 'account' : (q.tab || 'listings');
    const mine = admin ? [] : api.searchListings({ seller: me.id, statuses: ['available', 'expired', 'hidden', 'removed', 'sold'], sort: 'new', includeFree: true });
    const tabs = admin ? [['account', 'Tài khoản', 0]] : [['listings', 'Tin của tôi', mine.length], ['payments', 'Gói & thanh toán', 0], ['account', 'Tài khoản', 0]];

    let body = '';
    if (tab === 'listings') {
      const groups = [
        ['available', 'Đang hiển thị'],
        ['expired', `Đã tự ẩn (quá ${R.listingDays} ngày chưa cập nhật)`],
        ['hidden', 'Bị ẩn – cần chỉnh sửa'],
        ['sold', 'Đã bán / cho tặng / trao đổi'],
        ['removed', 'Bị gỡ do vi phạm'],
      ];
      body = `${me.restricted ? '<div class="notice warn">Tài khoản đang bị hạn chế đăng tin mới do vi phạm quy định nhiều lần.</div>' : ''}` + (mine.length ? groups.map(([s, t]) => {
        const ls = mine.filter(l => l.status === s);
        if (!ls.length) return '';
        return `<h3 class="group-title">${t} <span class="muted">(${ls.length})</span></h3>
          <div class="rows">${ls.map(l => `<div class="row-item">
              <a href="#/item/${l.id}" class="row-thumb">${thumb(l)}</a>
              <div class="row-main">
                <a href="#/item/${l.id}"><b>${esc(l.title)}</b></a>
                <div>${priceLabel(l)} ${typeBadge[l.type]} ${l.boosted ? `<span class="badge b-boost">⚡ còn ${timeLeft(l.boostUntil)}</span>` : ''}</div>
                <div class="small muted">👁 ${l.views} · Đăng ${timeAgo(l.createdAt)}
                  ${s === 'available' ? ` · Tự ẩn sau ${timeLeft(l.expiresAt)}` : ''}
                  ${(s === 'hidden' || s === 'removed') && l.modNote ? ` · Lý do: ${esc(l.modNote)}` : ''}</div>
              </div>
              <div class="row-actions">
                ${s === 'available' ? `<a class="btn ghost small" href="#/post?edit=${l.id}">Sửa</a><button class="btn ghost small" data-renew="${l.id}">↻ Gia hạn</button>${l.type === 'free' ? '' : `<button class="btn boost small" data-boost="${l.id}">⚡ Đẩy</button>`}<button class="btn primary small" data-sold="${l.id}">${doneLabel(l)}</button>` : ''}
                ${s === 'expired' ? `<button class="btn primary small" data-renew="${l.id}">↻ Gia hạn miễn phí</button><button class="btn ghost small" data-sold="${l.id}">${doneLabel(l)}</button>` : ''}
                ${s === 'hidden' ? `<a class="btn primary small" href="#/post?edit=${l.id}">Sửa tin</a>` : ''}
                ${s === 'sold' ? `<button class="btn ghost small" data-reopen="${l.id}">Mở bán lại</button>` : ''}
              </div>
            </div>`).join('')}</div>`;
      }).join('') : `<div class="empty">Bạn chưa có tin nào. <a href="#/post">Đăng tin đầu tiên</a></div>`);
    } else if (tab === 'payments') {
      const qt = api.quota();
      const ps = api.myPayments();
      const hot = mine.filter(l => l.boosted);
      body = `<div class="two-col">
        <div class="panel"><h3>📝 Lượt đăng tin</h3>
          <div class="quota-big"><div><b>${qt.freeLeft}/${P.freePosts}</b><span>tin miễn phí còn lại của tài khoản</span></div><div><b>${qt.credits}</b><span>lượt đã mua</span></div></div>
          <button class="btn boost block" id="buyPosts2">+ Mua ${P.extraPosts.posts} tin – ${money(P.extraPosts.price)}</button></div>
        <div class="panel"><h3>⚡ Tin đang ưu tiên</h3>
          ${hot.length ? hot.map(l => `<div class="mini-row"><a href="#/item/${l.id}" class="ellipsis">${esc(l.title)}</a><span class="badge b-boost">còn ${timeLeft(l.boostUntil)}</span></div>`).join('') : `<p class="muted small">Chưa có tin nào ưu tiên. Chỉ ${money(P.featured.price)}/${P.featured.days} ngày.</p>`}
          <a href="#/pricing" class="btn ghost block small">Xem bảng giá</a></div>
      </div>
      <h3 class="group-title">Lịch sử thanh toán</h3>
      ${ps.length ? `<div class="panel table-wrap"><table class="pay-table"><tr><th>Thời gian</th><th>Dịch vụ</th><th>Nội dung CK</th><th>Trạng thái</th><th class="r">Số tiền</th></tr>
        ${ps.map(x => `<tr><td>${fmtDate(x.at)} ${fmtTime(x.at)}</td><td>${esc(x.desc)}${x.listingId ? ` · <a href="#/item/${x.listingId}">xem tin</a>` : ''}</td><td><b>${esc(x.code || '')}</b></td><td>${payStatus(x.status)}</td><td class="r"><b>${money(x.amount)}</b></td></tr>`).join('')}
      </table></div>` : '<div class="empty">Chưa có giao dịch thanh toán nào.</div>'}`;
    } else {
      const cl = R.cluster(CID);
      body = `<div class="two-col">
        <form id="profileForm" class="form panel">
          <h3>Thông tin cá nhân</h3>
          <label>Họ tên<input name="name" value="${esc(me.name)}" required></label>
          <label>Giới thiệu<textarea name="bio" rows="2">${esc(me.bio || '')}</textarea></label>
          <div class="row2">
            <label>Trường / nhóm<select name="school">${cl.schools.map(s => `<option ${s === me.school ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
            <label>Khu trọ / KTX<select name="area">${cl.areas.map(a => `<option value="${a.id}" ${a.id === me.area ? 'selected' : ''}>${a.name}</option>`).join('')}</select></label>
          </div>
          <label>Số điện thoại liên hệ <span class="small muted">(không bắt buộc)</span><input name="phone" value="${esc(me.phone || '')}" placeholder="09xxxxxxxx"></label>
          <label class="check"><input type="checkbox" name="showPhone" ${me.showPhone ? 'checked' : ''}> Hiển thị số điện thoại trên tin đăng của tôi</label>
          <button class="btn primary">Lưu</button>
        </form>
        <div class="panel">
          <h3>Xác thực tài khoản</h3>
          <div class="verify-item ${me.emailVerified ? 'done' : ''}">
            <div><b>✉ Email</b><div class="small muted">${esc(me.email)}</div></div>
            ${me.emailVerified ? '<span class="vbadge ok">✔ Đã xác thực</span>' : '<a class="btn primary small" href="#/verify">Xác thực</a>'}
          </div>
          <p class="small muted">ReMarket chỉ cần email để quản lý tài khoản, không yêu cầu email trường, ảnh căn cước hay số điện thoại. Xác thực email không đồng nghĩa người dùng chắc chắn trung thực: hãy kiểm tra hàng trước khi trả tiền.</p>
        </div>
      </div>`;
    }

    return `<div class="container page">
      <div class="profile-head panel">
        ${avatar(me, 'xl')}
        <div class="grow"><h1>${esc(me.name)}</h1><div>${emailBadge(me)}</div>
          <div class="small muted">${esc(me.school)} · ${esc(areaName(me.area))} · Hòa Lạc</div></div>
        ${admin ? `<a href="#/admin" class="btn primary">${ico('shield')} Kiểm duyệt</a>` : `<a href="#/post" class="btn primary">${ico('plus')} Đăng tin</a>`}
      </div>
      <div class="tabs">${tabs.map(([k, t, n]) => `<a href="#/me?tab=${k}" class="${k === tab ? 'active' : ''}">${t}${n ? ` <span class="count">${n}</span>` : ''}</a>`).join('')}</div>
      <div class="tab-body">${body}</div>
    </div>`;
  }

  function mountMe() {
    const on = (sel, fn) => document.querySelectorAll(sel).forEach(b => b.onclick = guard(() => fn(b)));
    on('[data-boost]', b => openServices(api.getListing(b.dataset.boost)));
    on('[data-sold]', b => openMarkSold(api.getListing(b.dataset.sold)));
    on('[data-reopen]', b => { api.reopen(b.dataset.reopen); toast('Tin đã hiển thị lại', 'ok'); render(); });
    on('[data-renew]', b => { api.renew(b.dataset.renew); toast(`Đã gia hạn miễn phí ${R.listingDays} ngày`, 'ok'); render(); });
    const bp = document.getElementById('buyPosts2');
    if (bp) bp.onclick = () => openBuyPosts(render);

    const pf = document.getElementById('profileForm');
    if (pf) {
      pf.onsubmit = guard(e => {
        e.preventDefault();
        api.updateProfile({ name: pf.name.value.trim(), bio: pf.bio.value.trim(), school: pf.school.value, area: pf.area.value, phone: pf.phone.value.trim(), showPhone: pf.showPhone.checked && !!pf.phone.value.trim() });
        toast('Đã lưu hồ sơ', 'ok');
        render();
      });
    }
  }

  // ---------- Kiểm duyệt (quản trị viên) ----------
  function viewAdmin(q) {
    const me = api.currentUser();
    if (!me) return loginWall('Đăng nhập bằng tài khoản quản trị để kiểm duyệt.');
    if (!api.isAdmin(me)) return notFound('Chỉ quản trị viên mới truy cập được trang này.');
    const st = api.adminStats();
    const all = api.adminReports();
    const tab = q.tab || 'open';
    const open = all.filter(r => r.status === 'open');
    const done = all.filter(r => r.status === 'resolved');
    const moderated = api.moderatedListings();
    const actionName = { edit: 'Ẩn, yêu cầu chỉnh sửa', remove: 'Gỡ tin', dismiss: 'Không vi phạm' };

    const reportRow = r => {
      const l = r.listing;
      const seller = l ? api.getUser(l.seller) : null;
      const deadline = r.at + 24 * 3600 * 1000;
      const viol = seller ? api.violationCount(seller.id) : 0;
      return `<div class="row-item">
        ${l ? `<a href="#/item/${l.id}" class="row-thumb">${thumb(l)}</a>` : ''}
        <div class="row-main">
          ${l ? `<a href="#/item/${l.id}"><b>${esc(l.title)}</b></a>` : '<b>Tin đã bị xóa</b>'}
          <div><span class="badge b-sell">🚩 ${esc(r.reason)}</span> ${l ? priceLabel(l) : ''}</div>
          ${r.note ? `<div class="small">“${esc(r.note)}”</div>` : ''}
          <div class="small muted">Người báo cáo: ${esc(r.reporter ? r.reporter.name : 'Ẩn danh')} · ${timeAgo(r.at)}
            ${seller ? ` · Người bán: <a href="#/user/${seller.id}">${esc(seller.name)}</a>${viol ? ` (đã vi phạm ${viol} lần)` : ''}${seller.restricted ? ' · <b>đang bị hạn chế</b>' : ''}` : ''}</div>
          ${r.status === 'open'
            ? `<div class="small ${deadline < Date.now() ? 'bold' : 'muted'}">⏱ ${deadline > Date.now() ? `Còn ${timeLeft(deadline)} trong hạn xử lý 24 giờ` : 'Đã quá hạn xử lý 24 giờ'}</div>`
            : `<div class="small muted">✔ ${actionName[r.action] || r.action} · xử lý sau ${Math.max(1, Math.round((r.handledAt - r.at) / 3600000))} giờ${r.modNote ? ` · ${esc(r.modNote)}` : ''}</div>`}
        </div>
        ${r.status === 'open' && l ? `<div class="row-actions"><button class="btn primary small" data-mod="${r.id}">Xử lý</button></div>` : ''}
      </div>`;
    };

    let body;
    if (tab === 'payments') {
      const pays = api.adminPayments();
      body = pays.length ? `<div class="rows">${pays.map(p => `<div class="row-item">
        <div class="row-main">
          <b>${esc(p.desc)}</b> · <b class="price">${money(p.amount)}</b>
          <div class="small">Nội dung CK: <b>${esc(p.code)}</b> · ${esc(p.payer ? p.payer.name : '')} · ${fmtDate(p.at)} ${fmtTime(p.at)}${p.listing ? ` · <a href="#/item/${p.listing.id}">${esc(p.listing.title)}</a>` : ''}</div>
          ${p.kind === 'banner' ? `<div class="small muted">Banner: ${esc(p.shop)} · ${esc(p.phone)} · ${p.side === 'right' ? 'bên phải' : 'bên trái'} · ${p.months} tháng</div>` : ''}
          <div>${payStatus(p.status)}</div>
        </div>
        ${p.status === 'pending' ? `<div class="row-actions"><button class="btn primary small" data-payok="${p.id}">Đã nhận tiền</button><button class="btn ghost small" data-payno="${p.id}">Chưa nhận</button></div>` : ''}
      </div>`).join('')}</div>` : '<div class="empty">Chưa có yêu cầu thanh toán nào.</div>';
    } else if (tab === 'open') body = open.length ? `<div class="rows">${open.map(reportRow).join('')}</div>` : '<div class="empty">Không có báo cáo nào chờ xử lý 🎉</div>';
    else if (tab === 'done') body = done.length ? `<div class="rows">${done.map(reportRow).join('')}</div>` : '<div class="empty">Chưa có báo cáo nào được xử lý.</div>';
    else body = moderated.length ? `<div class="rows">${moderated.map(l => {
      const seller = api.getUser(l.seller);
      return `<div class="row-item"><a href="#/item/${l.id}" class="row-thumb">${thumb(l)}</a>
        <div class="row-main"><a href="#/item/${l.id}"><b>${esc(l.title)}</b></a>
          <div class="small muted">${l.status === 'removed' ? 'Đã gỡ' : 'Đang ẩn chờ chỉnh sửa'} · ${esc(l.modNote || '')} · Người bán: ${esc(seller ? seller.name : '')}</div></div>
        <div class="row-actions"><button class="btn ghost small" data-restore="${l.id}">Khôi phục</button>
          ${seller ? `<button class="btn ghost small" data-restrict="${seller.id}" data-v="${seller.restricted ? '' : '1'}">${seller.restricted ? 'Bỏ hạn chế' : 'Hạn chế đăng tin'}</button>` : ''}</div></div>`;
    }).join('')}</div>` : '<div class="empty">Không có tin nào đang bị ẩn hoặc gỡ.</div>';

    return `<div class="container page">
      <h1>${ico('shield', 'h-ico')} Kiểm duyệt sau đăng</h1>
      <p class="muted">Tin đăng hiển thị ngay để người bán không phải chờ duyệt. Quản trị viên tiếp nhận báo cáo, đối chiếu quy định và xử lý trong vòng 24 giờ.</p>
      <div class="quota-big panel">
        <div><b>${st.open}</b><span>báo cáo chờ xử lý</span></div>
        <div><b>${st.within24}%</b><span>xử lý trong 24 giờ</span></div>
        <div><b>${st.avgHours} giờ</b><span>thời gian xử lý trung bình</span></div>
        <div><b>${st.activeListings}</b><span>tin đang hiển thị</span></div>
        <div><b>${st.restricted}</b><span>tài khoản bị hạn chế</span></div>
      </div>
      <div class="tabs">
        <a href="#/admin?tab=open" class="${tab === 'open' ? 'active' : ''}">Chờ xử lý${open.length ? ` <span class="count">${open.length}</span>` : ''}</a>
        <a href="#/admin?tab=done" class="${tab === 'done' ? 'active' : ''}">Đã xử lý</a>
        <a href="#/admin?tab=listings" class="${tab === 'listings' ? 'active' : ''}">Tin bị ẩn / gỡ</a>
        <a href="#/admin?tab=payments" class="${tab === 'payments' ? 'active' : ''}">Thanh toán${st.pendingPayments ? ` <span class="count">${st.pendingPayments}</span>` : ''}</a>
      </div>
      <div class="tab-body">${body}</div>
    </div>`;
  }
  function mountAdmin() {
    const on = (sel, fn) => document.querySelectorAll(sel).forEach(b => b.onclick = guard(() => fn(b)));
    on('[data-mod]', b => openModerate(b.dataset.mod));
    on('[data-restore]', b => { api.restoreListing(b.dataset.restore); toast('Đã khôi phục tin', 'ok'); render(); });
    on('[data-restrict]', b => { api.setRestricted(b.dataset.restrict, !!b.dataset.v); toast(b.dataset.v ? 'Đã hạn chế đăng tin' : 'Đã bỏ hạn chế', 'ok'); render(); });
    on('[data-payok]', b => busy(b, 'Đang xác nhận...', () => api.confirmPayment(b.dataset.payok, true)).then(() => { toast('Đã kích hoạt gói cho người dùng', 'ok'); render(); }));
    on('[data-payno]', async b => { if (await confirmBox('Đánh dấu chưa nhận được tiền cho yêu cầu này? Người dùng sẽ được thông báo.', { title: '💸 Chưa nhận được tiền?', ok: 'Đánh dấu chưa nhận' })) return busy(b, 'Đang lưu...', () => api.confirmPayment(b.dataset.payno, false)).then(() => { toast('Đã báo người dùng', 'ok'); render(); }); });
  }
  function openModerate(reportId) {
    const r = api.adminReports().find(x => x.id === reportId);
    if (!r || !r.listing) return;
    const seller = api.getUser(r.listing.seller);
    const viol = api.violationCount(seller.id);
    modal('🛡 Xử lý báo cáo', `
      <p class="muted">“<b>${esc(r.listing.title)}</b>” · ${esc(r.reason)}</p>
      <form id="modForm" class="form">
        <div class="radio-list">
          <label class="radio-row"><input type="radio" name="action" value="edit" checked> Ẩn tin, yêu cầu người bán chỉnh sửa</label>
          <label class="radio-row"><input type="radio" name="action" value="remove"> Gỡ tin</label>
          <label class="radio-row"><input type="radio" name="action" value="dismiss"> Không vi phạm, giữ nguyên</label>
        </div>
        <label>Lý do gửi người bán<input name="note" value="${esc(r.reason.startsWith('Đòi đặt cọc') ? 'Yêu cầu chuyển cọc trước, ảnh không phải ảnh thật, từ chối cho xem hàng.' : '')}" placeholder="VD: Ảnh lấy trên mạng, đòi đặt cọc trước"></label>
        <label class="check"><input type="checkbox" name="restrict" ${viol ? 'checked' : ''}> Hạn chế quyền đăng tin của ${esc(seller.name)}${viol ? ` (đã vi phạm ${viol} lần)` : ''}</label>
        <button class="btn primary block">Xác nhận</button>
      </form>`, (m, close) => {
      m.querySelector('#modForm').onsubmit = guard(e => {
        e.preventDefault();
        const f = e.target;
        api.moderate(reportId, f.action.value, f.note.value, f.action.value !== 'dismiss' && f.restrict.checked);
        close();
        toast({ edit: 'Đã ẩn tin và yêu cầu chỉnh sửa', remove: 'Đã gỡ tin', dismiss: 'Đã đóng báo cáo' }[f.action.value], 'ok');
        render();
      });
    }, 'shock');
  }

  // ---------- Trang cá nhân công khai ----------
  function viewUser(id) {
    const u = api.getUser(id);
    if (!u) return notFound('Không tìm thấy người dùng.');
    const ls = api.searchListings({ seller: u.id, sort: 'new', includeFree: true });
    const sold = api.searchListings({ seller: u.id, statuses: ['sold'], includeFree: true }).length;
    const me = api.currentUser();
    return `<div class="container page">
      <div class="profile-head panel">
        ${avatar(u, 'xl')}
        <div class="grow"><h1>${esc(u.name)}</h1><div>${emailBadge(u)}</div>
          <div class="small muted">${esc(u.school)} · ${esc(areaName(u.area))} · Tham gia ${fmtDate(u.joinedAt)}</div>
          ${u.bio ? `<p>${esc(u.bio)}</p>` : ''}
          ${me && me.id === u.id ? '' : sellerContact(u)}
        </div>
        <div class="profile-stats"><div><b>${ls.length}</b><span>đang hiển thị</span></div><div><b>${sold}</b><span>đã bán / cho tặng</span></div></div>
      </div>
      <section class="section"><div class="section-head"><h2>Tin đang hiển thị</h2></div>${grid(ls, 'Người dùng chưa có tin nào đang hiển thị.')}</section>
    </div>`;
  }

  // ---------- Tin nhắn ----------
  function viewChat(id) {
    const me = api.currentUser();
    if (!me) return loginWall('Đăng nhập để xem tin nhắn.');
    const convs = api.conversations();
    const cur = id ? api.getConversation(id) : null;
    if (cur) api.markRead(cur.id);

    const list = convs.length ? convs.map(c => {
      const other = api.getUser(c.members.find(m => m !== me.id));
      const l = api.getListing(c.listingId);
      const last = c.messages[c.messages.length - 1];
      const un = api.unreadCount(c);
      return `<a href="#/chat/${c.id}" class="conv ${cur && cur.id === c.id ? 'active' : ''}">
        ${avatar(other)}
        <div class="conv-main"><div class="conv-top"><b>${esc(other.name)}</b><span class="small muted">${last ? timeAgo(last.at) : ''}</span></div>
          <div class="small muted ellipsis">${l ? esc(l.title) : 'Tin đã xóa'}</div>
          <div class="small ellipsis ${un ? 'bold' : ''}">${last ? (last.from === me.id ? 'Bạn: ' : '') + esc(last.text) : 'Bắt đầu trò chuyện'}</div></div>
        ${un ? `<span class="dot static">${un}</span>` : ''}
      </a>`;
    }).join('') : '<div class="empty small">Chưa có cuộc trò chuyện nào. Nhắn tin người bán từ trang sản phẩm.</div>';

    let pane = `<div class="chat-empty">${ico('chat')}<p>Chọn một cuộc trò chuyện</p></div>`;
    if (cur) {
      const other = api.getUser(cur.members.find(m => m !== me.id));
      const l = api.getListing(cur.listingId);
      const statusText = l ? (l.status === 'available' ? 'Còn hàng' : statusOverlay(l)) : '';
      let lastDay = '';
      pane = `
        <div class="chat-head">
          <a href="#/chat" class="icon-btn show-sm">←</a>
          <a href="#/user/${other.id}" class="chat-user">${avatar(other)}<div><b>${esc(other.name)}</b><div class="small">${esc(other.school)}</div></div></a>
        </div>
        ${l ? `<a href="#/item/${l.id}" class="chat-listing">${thumb(l, 'xs')}<div><div class="ellipsis">${esc(l.title)}</div>${priceLabel(l)}</div>
          <span class="badge ${l.status === 'available' ? 'b-free' : 'b-sell'}">${statusText}</span></a>` : ''}
        <div class="notice small">${ico('shield')} Gặp ở nơi công cộng, kiểm tra hàng rồi mới trả tiền. Không chuyển cọc cho người lạ.</div>
        <div class="messages" id="messages">
          ${cur.messages.map(m => {
            const day = fmtDate(m.at);
            const sep = day !== lastDay ? `<div class="day-sep">${day}</div>` : '';
            lastDay = day;
            return sep + `<div class="msg ${m.from === me.id ? 'me' : ''}"><div class="bubble">${esc(m.text)}</div><span class="small muted">${fmtTime(m.at)}</span></div>`;
          }).join('')}
        </div>
        <div class="quick">${['Còn hàng không bạn?', 'Có bớt không bạn?', 'Hẹn gặp ở đâu tiện bạn?', 'Mình qua xem được không?'].map(t => `<button class="chip" data-q="${t}">${t}</button>`).join('')}</div>
        <form class="composer" id="composer"><input name="text" placeholder="Nhập tin nhắn..." autocomplete="off"><button class="btn primary">Gửi</button></form>`;
    }

    return `<div class="container page">
      <div class="chat ${cur ? 'has-cur' : ''}">
        <aside class="conv-list"><h2>Tin nhắn</h2>${list}</aside>
        <section class="chat-pane">${pane}</section>
      </div>
    </div>`;
  }
  function mountChat(id) {
    const f = document.getElementById('composer');
    if (!f) return;
    const box = document.getElementById('messages');
    box.scrollTop = box.scrollHeight;
    const send = text => {
      if (!text.trim()) return;
      api.sendMessage(id, text);
      render();
      const inp = document.querySelector('#composer input');
      if (inp) inp.focus();
    };
    f.onsubmit = e => { e.preventDefault(); send(f.text.value); };
    document.querySelectorAll('.quick .chip').forEach(c => c.onclick = () => send(c.dataset.q));
    f.text.focus();
  }

  // Icon con mắt: rê chuột (máy tính) hoặc nhấn giữ (điện thoại) để xem mật khẩu
  const PW_EYE = `<button type="button" class="pw-eye" tabindex="-1" aria-label="Xem mật khẩu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg></button>`;
  (() => {
    const eye = e => e.target.closest && e.target.closest('.pw-eye');
    const show = (b, on) => { b.parentNode.querySelector('input').type = on ? 'text' : 'password'; b.classList.toggle('on', on); };
    document.addEventListener('pointerover', e => { const b = eye(e); if (b && e.pointerType === 'mouse') show(b, true); });
    document.addEventListener('pointerout', e => { const b = eye(e); if (b && e.pointerType === 'mouse') show(b, false); });
    document.addEventListener('pointerdown', e => { const b = eye(e); if (b && e.pointerType !== 'mouse') show(b, true); });
    ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, e => { const b = eye(e); if (b && e.pointerType !== 'mouse') show(b, false); }));
  })();

  // ---------- Đăng nhập / Đăng ký / Xác thực email ----------
  function viewLogin(q) {
    return `<div class="container page auth">
      <div class="panel auth-card">
        <h1>Đăng nhập</h1>
        <form id="loginForm" class="form">
          <label>Email<input name="email" type="email" required placeholder="ten@gmail.com"></label>
          <label>Mật khẩu<span class="pw-wrap"><input name="password" type="password" required>${PW_EYE}</span></label>
          <button class="btn primary block">Đăng nhập</button>
        </form>
        <p class="center small">Chưa có tài khoản? <a href="#/register${qs({ next: q.next })}">Đăng ký</a></p>
      </div>
    </div>`;
  }
  function mountLogin(q) {
    const next = q.next || '/';
    const f = document.getElementById('loginForm');
    f.onsubmit = async e => {
      e.preventDefault();
      try {
        const u = await busy(f.querySelector('button'), 'Đang đăng nhập...', () => api.login(f.email.value, f.password.value));
        toast('Xin chào ' + u.name, 'ok');
        go(api.isAdmin(u) && next === '/' ? '/admin' : next);
        render();
      } catch (err) {
        toast(err.message, 'err');
        if (err.code === 'VERIFY') go('/verify' + qs({ next: q.next }));
      }
    };
  }

  function viewRegister(q) {
    const cl = R.cluster(CID);
    return `<div class="container page auth">
      <div class="panel auth-card wide">
        <h1>Tạo tài khoản</h1>
        <p class="muted small">Chỉ cần email để đăng ký. Sinh viên, người đi làm và cư dân Hòa Lạc đều dùng được, không bắt buộc email trường.</p>
        <form id="regForm" class="form">
          <label>Họ và tên<input name="name" required></label>
          <div class="row2">
            <label>Email<input name="email" type="email" required placeholder="ten@gmail.com"></label>
            <label>Mật khẩu<span class="pw-wrap"><input name="password" type="password" minlength="6" required>${PW_EYE}</span></label>
          </div>
          <div class="row2">
            <label>Trường / nhóm<select name="school">${cl.schools.map(s => `<option>${esc(s)}</option>`).join('')}</select></label>
            <label>Khu trọ / KTX gần bạn<select name="area">${cl.areas.map(a => `<option value="${a.id}">${a.name}</option>`).join('')}</select></label>
          </div>
          <div class="terms-box">
            <label class="check"><input type="checkbox" name="agree" id="agreeBox"> Tôi từ đủ 16 tuổi trở lên, đã đọc và đồng ý với <a href="#/dieu-khoan" data-terms>Điều khoản sử dụng &amp; chính sách dữ liệu cá nhân</a> của ReMarket.</label>
            <p class="small muted">ReMarket là nền tảng trung gian, không chịu trách nhiệm pháp lý về hàng hóa, quyền sở hữu và giao dịch giữa người dùng. Nghiêm cấm mua bán hàng hóa, dịch vụ bị pháp luật Việt Nam cấm.</p>
          </div>
          <button class="btn primary block">Đăng ký</button>
        </form>
        <p class="center small">Đã có tài khoản? <a href="#/login${qs({ next: q.next })}">Đăng nhập</a></p>
      </div>
    </div>`;
  }
  function mountRegister(q) {
    const f = document.getElementById('regForm');
    const agree = f.agree;
    const agreeAndSubmit = () => { agree.checked = true; f.requestSubmit(); };
    f.querySelector('[data-terms]').onclick = e => { e.preventDefault(); openTerms(() => { agree.checked = true; }); };
    f.onsubmit = guard(async e => {
      e.preventDefault();
      if (!agree.checked) {
        openTerms(agreeAndSubmit, 'Bạn cần đọc và đồng ý điều khoản sử dụng trước khi tạo tài khoản.');
        return;
      }
      await busy(f.querySelector('button.primary'), 'Đang tạo tài khoản...', () =>
        api.register({ name: f.name.value, email: f.email.value, password: f.password.value, school: f.school.value, area: f.area.value, terms: TERMS_VER }));
      if (api.currentUser()) { toast('Đã tạo tài khoản', 'ok'); go(q.next || '/post'); return; }
      toast('Đã gửi mã xác thực tới email của bạn.', 'ok');
      go('/verify' + qs({ next: q.next }));
    });
  }

  function viewVerify() {
    const me = api.currentUser();
    const email = api.pendingEmail() || (me && me.email);
    if (!email) return loginWall('Đăng nhập để xác thực email.');
    if (me && me.emailVerified && !api.pendingEmail()) return `<div class="container page narrow"><div class="empty big">✔<p>Email ${esc(me.email)} đã được xác thực.</p><a class="btn primary" href="#/post">Đăng tin</a></div></div>`;
    return `<div class="container page auth">
      <div class="panel auth-card">
        <h1>✉ Xác thực email</h1>
        <p class="muted">Mã 6 số đã được gửi tới <b>${esc(email)}</b>. Kiểm tra cả mục Spam / Quảng cáo nếu chưa thấy.</p>
        <form id="verifyForm" class="form">
          <label>Mã 6 số<input name="code" inputmode="numeric" maxlength="6" required placeholder="______"></label>
          <button class="btn primary block">Xác thực</button>
        </form>
        <p class="center small"><button class="link-btn small" id="resend">Gửi lại mã</button></p>
      </div>
    </div>`;
  }
  function mountVerify(q) {
    const f = document.getElementById('verifyForm');
    if (!f) return;
    f.onsubmit = guard(async e => {
      e.preventDefault();
      await busy(f.querySelector('button'), 'Đang xác thực...', () => api.verifyEmail(f.code.value));
      toast('Đã xác thực email ✔ Bạn có 2 tin đăng miễn phí.', 'ok');
      go(q.next || '/post');
      render();
    });
    const rs = document.getElementById('resend');
    rs.onclick = guard(async () => {
      await busy(rs, 'Đang gửi...', () => api.resendCode());
      toast('Đã gửi lại mã xác thực', 'ok');
      rs.disabled = true;
      setTimeout(() => { if (rs.isConnected) rs.disabled = false; }, 60000);
    });
    f.code.focus();
  }

  // ---------- Điều khoản & dữ liệu cá nhân ----------
  // Phiên bản điều khoản: đổi khi sửa nội dung quan trọng (được lưu vào tài khoản khi người dùng đồng ý)
  const TERMS_VER = '1.1';
  const TERMS_DATE = '17/12/2026';

  // Liên hệ quản trị viên (lấy từ js/config.js)
  function adminContact() {
    const C = window.REMARKET_CONFIG || {};
    const parts = [];
    if (C.supportEmail) parts.push(`email <a href="mailto:${esc(C.supportEmail)}">${esc(C.supportEmail)}</a>`);
    if (C.supportPhone) parts.push(`số điện thoại <a href="tel:${esc(C.supportPhone)}">${esc(C.supportPhone.replace(/(\d{4})(\d{3})(\d+)/, '$1 $2 $3'))}</a>`);
    if (!parts.length) return 'kênh hỗ trợ của ReMarket (đang cập nhật)';
    return `quản trị viên${C.supportName ? ' <b>' + esc(C.supportName) + '</b>' : ''} qua ${parts.join(' hoặc ')}`;
  }
  (function fillFooterContact() {
    const el = document.getElementById('footContact');
    const C = window.REMARKET_CONFIG || {};
    if (!el || !C.supportEmail) return;
    el.innerHTML = `${ico('user')} Liên hệ admin: <b>${esc(C.supportName || '')}</b>
      <a href="mailto:${esc(C.supportEmail)}">${ico('chat')} ${esc(C.supportEmail)}</a>
      ${C.supportPhone ? `<a href="tel:${esc(C.supportPhone)}">${ico('phone')} ${esc(C.supportPhone.replace(/(\d{4})(\d{3})(\d+)/, '$1 $2 $3'))}</a>` : ''}`;
  })();

  function termsHtml() {
    const contact = adminContact();
    return `
      <div class="terms-summary">
        <div class="terms-coc">${window.cocSVG ? cocSVG('worry') : ''}</div>
        <div>
          <b>Tóm tắt nhanh – đọc kỹ trước khi dùng</b>
          <ul>
            <li>ReMarket chỉ là <b>nền tảng trung gian</b> để đăng tin và nhắn tin. ReMarket <b>không mua, không bán, không sở hữu, không giữ tiền</b> và, trong phạm vi pháp luật cho phép, <b>không chịu trách nhiệm pháp lý</b> về hàng hóa hay giao dịch giữa người dùng.</li>
            <li>Người đăng tin <b>tự chịu trách nhiệm</b> về quyền sở hữu, nguồn gốc, chất lượng và tính hợp pháp của món đồ.</li>
            <li><b>Cấm</b> đăng, mua bán, trao đổi hàng hóa, dịch vụ bị pháp luật Việt Nam cấm hoặc hạn chế kinh doanh (xem mục 4).</li>
          </ul>
        </div>
      </div>

      <h3>1. Chấp thuận điều khoản</h3>
      <p>ReMarket là website <b>remarketvn.work</b> do nhóm vận hành ReMarket quản lý. Khi tạo tài khoản, bạn phải tick ô đồng ý với điều khoản này; ReMarket lưu lại phiên bản điều khoản và thời điểm bạn đồng ý. Nếu không đồng ý, vui lòng không sử dụng website.</p>
      <p>Người dưới 16 tuổi không được tự tạo tài khoản. Người từ đủ 16 đến dưới 18 tuổi cần có sự đồng ý của cha mẹ hoặc người giám hộ trước khi đăng ký và giao dịch.</p>

      <h3>2. Vai trò của ReMarket và miễn trừ trách nhiệm</h3>
      <ul>
        <li>ReMarket cung cấp nơi để người dùng đăng tin rao bán, trao đổi, cho tặng đồ đã qua sử dụng và nhắn tin với nhau. ReMarket <b>không phải là bên mua hay bên bán</b>, không tham gia thỏa thuận, không kiểm định, không vận chuyển và không giữ tiền hộ. Người mua thanh toán trực tiếp cho người bán, ReMarket không thu hoa hồng trên giao dịch.</li>
        <li>Trong phạm vi pháp luật cho phép, ReMarket <b>không chịu trách nhiệm</b> về: chất lượng, nguồn gốc, tính hợp pháp và <b>quyền sở hữu</b> của hàng hóa; tính chính xác của nội dung tin đăng; việc người dùng thực hiện hay không thực hiện giao dịch; tranh chấp, mất mát, thiệt hại phát sinh giữa người dùng với nhau hoặc với bên thứ ba.</li>
        <li>Mọi giao dịch là thỏa thuận dân sự trực tiếp giữa người mua và người bán. Hai bên tự kiểm tra hàng, tự thỏa thuận giá, cách thanh toán và tự chịu trách nhiệm trước pháp luật.</li>
        <li>Miễn trừ trên không loại trừ các nghĩa vụ mà pháp luật bắt buộc ReMarket phải thực hiện với tư cách nền tảng: tiếp nhận phản ánh, gỡ nội dung vi phạm khi phát hiện hoặc được báo cáo, và cung cấp thông tin cho cơ quan nhà nước có thẩm quyền khi có yêu cầu hợp pháp.</li>
      </ul>

      <h3>3. Quyền sở hữu và trách nhiệm của người đăng tin</h3>
      <ul>
        <li>Khi đăng tin, bạn phải tick ô cam kết món đồ <b>thuộc quyền sở hữu hợp pháp của bạn</b> hoặc bạn có quyền định đoạt hợp pháp đối với nó.</li>
        <li>Không đăng tài sản do trộm cắp, lừa đảo, nhặt được mà không trả lại, tài sản đang tranh chấp, đang cầm cố, thế chấp, hoặc tài sản của trường học, ký túc xá, nơi làm việc. Chứa chấp hoặc tiêu thụ tài sản biết rõ do người khác phạm tội mà có có thể bị truy cứu trách nhiệm hình sự theo Điều 323 Bộ luật Hình sự.</li>
        <li>Ảnh và mô tả phải là của chính món đồ, đúng tình trạng thực tế. Không dùng ảnh, nhãn hiệu, nội dung xâm phạm quyền của người khác.</li>
        <li>Bạn chịu trách nhiệm trước pháp luật về nội dung mình đăng và phải bồi thường thiệt hại do nội dung đó gây ra theo quy định của pháp luật.</li>
      </ul>

      <h3>4. Hàng hóa, dịch vụ bị cấm</h3>
      <p>Không được đăng, mua bán, trao đổi, cho tặng hay quảng cáo trên ReMarket:</p>
      <ul class="ban-list">
        <li>Ma túy, tiền chất; thuốc chữa bệnh các loại (kể cả thuốc không kê đơn), thuốc gây nghiện, thuốc hướng thần.</li>
        <li>Vũ khí, đạn dược, vật liệu nổ, pháo nổ, công cụ hỗ trợ (dùi cui điện, bình xịt hơi cay…), dao găm, kiếm và các loại vũ khí thô sơ.</li>
        <li>Hóa chất, khoáng vật, chất độc thuộc danh mục cấm.</li>
        <li><b>Thuốc lá điện tử, thuốc lá nung nóng</b> (bị cấm theo Nghị quyết 173/2024/QH15); thuốc lá và rượu bia (cấm theo chính sách riêng của ReMarket).</li>
        <li>Động vật, thực vật hoang dã nguy cấp, quý hiếm và sản phẩm từ chúng.</li>
        <li>Hàng giả, hàng nhập lậu, hàng không rõ nguồn gốc; hàng xâm phạm quyền sở hữu trí tuệ như <b>sách in lậu, bản photo giáo trình vi phạm bản quyền</b>, phần mềm hoặc tài khoản bẻ khóa.</li>
        <li>Giấy tờ tùy thân, văn bằng, chứng chỉ, con dấu; SIM, tài khoản ngân hàng, ví điện tử, tài khoản mạng xã hội đứng tên người khác.</li>
        <li>Tiền giả; mua bán ngoại tệ, vàng không đúng quy định; cá cược, đánh bạc.</li>
        <li>Văn hóa phẩm đồi trụy, phản động, mê tín dị đoan; nội dung trái thuần phong mỹ tục.</li>
        <li>Bảo vật quốc gia, di vật, cổ vật không được phép mua bán; bộ phận cơ thể người, mô, tạng.</li>
        <li>Dịch vụ trái phép: đòi nợ thuê, mại dâm, <b>thi hộ, làm bài hộ, mua bán điểm</b>, cho vay nặng lãi.</li>
      </ul>
      <p class="small muted">Căn cứ chính: Luật Đầu tư (danh mục ngành, nghề cấm đầu tư kinh doanh), Luật Thương mại điện tử số 122/2025/QH15, Luật Sở hữu trí tuệ, Bộ luật Hình sự, Nghị quyết 173/2024/QH15 và các văn bản liên quan. Danh sách trên không đầy đủ: mọi hàng hóa, dịch vụ bị pháp luật Việt Nam cấm hoặc hạn chế kinh doanh đều không được đăng.</p>

      <h3>5. Quy định đăng tin</h3>
      <ul>
        <li>Dùng ảnh thật của món đồ, mô tả đúng tình trạng và lỗi (nếu có), ghi giá rõ ràng.</li>
        <li>Không yêu cầu người mua đặt cọc hay chuyển khoản trước khi xem hàng.</li>
        <li>Không đăng trùng lặp, spam, quảng cáo cửa hàng trong mục đồ cũ cá nhân (cửa hàng dùng banner đối tác).</li>
        <li>Tin không được cập nhật sau ${R.listingDays} ngày sẽ tự ẩn; bạn có thể gia hạn miễn phí.</li>
      </ul>

      <h3>6. Xử lý vi phạm</h3>
      <p>Tin đăng hiển thị ngay và được kiểm duyệt sau. ReMarket có quyền ẩn để yêu cầu sửa hoặc gỡ tin vi phạm, hạn chế quyền đăng tin của tài khoản tái phạm, lưu lại thông tin liên quan và cung cấp cho cơ quan nhà nước có thẩm quyền khi có yêu cầu hợp pháp. Phí dịch vụ đã trả cho tin bị gỡ do vi phạm không được hoàn lại.</p>

      <h3>7. Dịch vụ trả phí</h3>
      <p>Mỗi tài khoản có ${P.freePosts} tin bán / trao đổi miễn phí; tin cho tặng luôn miễn phí và không tính vào hạn mức. Gói thêm tin (${money(P.extraPosts.price)} / ${P.extraPosts.posts} tin), đẩy tin (${money(P.bump.price)} / lượt), tin ưu tiên (${money(P.featured.price)} / ${P.featured.days} ngày) và banner đối tác (${money(P.banner.price)} / ${P.banner.unit} / vị trí) được thanh toán bằng chuyển khoản, chỉ kích hoạt sau khi ReMarket xác nhận đã nhận tiền. Dịch vụ trả phí chỉ tăng mức hiển thị, không bảo đảm món đồ bán được và không làm thay đổi trách nhiệm của người đăng.</p>

      <h3>8. Chính sách dữ liệu cá nhân</h3>
      <p><b>Dữ liệu ReMarket thu thập và mục đích sử dụng:</b></p>
      <ul>
        <li><b>Email và mật khẩu</b>: để tạo tài khoản, đăng nhập, gửi mã xác thực. Mật khẩu được lưu dưới dạng băm (hash), ReMarket không xem được mật khẩu gốc.</li>
        <li><b>Họ tên, trường / nhóm, khu vực</b>: hiển thị <b>công khai</b> trên trang cá nhân và tin đăng để người mua biết bạn ở đâu.</li>
        <li><b>Số điện thoại</b> (không bắt buộc): chỉ hiện cho người đã đăng nhập khi bạn chọn hiển thị; quản trị viên ReMarket xem được để xử lý báo cáo vi phạm.</li>
        <li><b>Tin đăng và ảnh</b>: hiển thị <b>công khai</b>; ảnh được lưu ở dạng ai có đường link cũng xem được.</li>
        <li><b>Tin nhắn</b>: trên website, chỉ hai người trong cuộc trò chuyện xem được.</li>
        <li><b>Báo cáo vi phạm, lịch sử thanh toán dịch vụ, thông báo</b>: để kiểm duyệt, đối soát chuyển khoản và hỗ trợ bạn.</li>
        <li><b>Phiên bản điều khoản và thời điểm bạn đồng ý</b>: làm căn cứ khi có tranh chấp.</li>
        <li><b>Bộ nhớ trình duyệt (localStorage, sessionStorage)</b>: lưu phiên đăng nhập và lựa chọn giao diện sáng / tối trên máy của bạn. ReMarket không dùng cookie quảng cáo hay công cụ theo dõi.</li>
      </ul>
      <p><b>Bên nhận và nơi lưu trữ dữ liệu:</b> ReMarket không bán dữ liệu cá nhân. Dữ liệu được lưu và xử lý qua các nhà cung cấp hạ tầng: Supabase (cơ sở dữ liệu, đăng nhập, lưu ảnh), Cloudflare (phục vụ website) và dịch vụ gửi email; máy chủ của các nhà cung cấp này có thể đặt ở nước ngoài. Khi bạn tải trang hoặc mở bản đồ, trình duyệt của bạn kết nối tới Google Fonts, OpenStreetMap, Google Maps và các mạng phân phối nội dung (CDN), các bên này có thể nhận địa chỉ IP của bạn theo chính sách riêng của họ. Dữ liệu chỉ được cung cấp cho cơ quan nhà nước khi có yêu cầu hợp pháp.</p>
      <p><b>Thời gian lưu trữ:</b> dữ liệu được lưu trong thời gian tài khoản còn hoạt động. Tin đăng bạn xóa sẽ bị xóa cùng ảnh. Khi bạn yêu cầu xóa tài khoản, dữ liệu được xóa trong vòng 7 ngày, trừ thông tin pháp luật yêu cầu phải lưu giữ hoặc đang phục vụ xử lý vi phạm, tranh chấp.</p>
      <p><b>Quyền của bạn:</b> theo Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và văn bản hướng dẫn, bạn có quyền được biết, xem, chỉnh sửa, yêu cầu xóa dữ liệu, rút lại sự đồng ý, phản đối hoặc hạn chế xử lý dữ liệu và khiếu nại theo quy định. Bạn tự sửa hồ sơ, ẩn số điện thoại, xóa tin đăng ngay trên website; các yêu cầu khác gửi qua ${contact}. Rút lại sự đồng ý có thể khiến bạn không dùng được tài khoản.</p>

      <h3>9. An toàn khi giao dịch</h3>
      <p>Gặp nhau ở nơi công cộng, kiểm tra hàng rồi mới trả tiền. Không chuyển cọc, không đọc mã OTP, không bấm link lạ do người khác gửi. Gặp tin đáng ngờ, bấm “Báo cáo” trên tin đăng để quản trị viên kiểm tra. Nếu bị lừa đảo, hãy trình báo cơ quan công an gần nhất.</p>

      <h3>10. Thay đổi điều khoản, liên hệ và luật áp dụng</h3>
      <p>ReMarket có thể cập nhật điều khoản; thay đổi quan trọng sẽ được thông báo trên website và có thể yêu cầu bạn đồng ý lại. Mọi thắc mắc, khiếu nại, báo cáo vi phạm khẩn cấp xin liên hệ ${contact}. Điều khoản này được điều chỉnh theo pháp luật Việt Nam; tranh chấp được ưu tiên giải quyết bằng thương lượng, nếu không thành sẽ giải quyết tại cơ quan có thẩm quyền theo quy định.</p>`;
  }

  function viewTerms() {
    return `<div class="container page narrow"><div class="panel terms">
      <h1>Điều khoản sử dụng &amp; chính sách dữ liệu cá nhân</h1>
      <p class="small muted">Phiên bản ${TERMS_VER} · cập nhật ${TERMS_DATE} · áp dụng cho website ReMarket.</p>
      ${termsHtml()}
    </div></div>`;
  }

  // Popup điều khoản: đọc ngay trong trang, có nút đồng ý (dùng khi đăng ký)
  function openTerms(onAgree, note) {
    modal('📜 Điều khoản sử dụng', `
      ${note ? `<div class="notice warn">${note}</div>` : ''}
      <div class="terms terms-scroll">${termsHtml()}</div>
      ${onAgree ? `<div class="confirm-actions">
        <button type="button" class="btn ghost" data-close>Để sau</button>
        <button type="button" class="btn primary" id="agreeTerms">Tôi đã đọc và đồng ý</button>
      </div>` : ''}`, (m, close) => {
      m.parentElement.classList.add('wide');
      const b = m.querySelector('#agreeTerms');
      if (b) b.onclick = () => { close(); onAgree(); };
    }, 'worry');
  }

  // ---------- Khác ----------
  function loginWall(msg) {
    return `<div class="container page"><div class="empty big coc-screen">${window.cocSVG ? cocSVG('worry') : '🔒'}<p>${msg}</p><div class="empty-actions"><a class="btn primary" href="#/login${qs({ next: location.hash.slice(1) })}">Đăng nhập</a><a class="btn ghost" href="#/register">Đăng ký</a></div></div></div>`;
  }
  function notFound(msg) {
    return `<div class="container page"><div class="empty big coc-screen">${window.cocSVG ? cocSVG('shock') : '🤷'}<p>${msg || 'Ơ, cóc tìm mãi không thấy trang này.'}</p><div class="empty-actions"><a class="btn primary" href="#/">Về trang chủ</a></div></div></div>`;
  }

  // ---------- Router ----------
  function currentPath() { return (location.hash.slice(1) || '/').split('?')[0]; }
  function currentQuery() { return Object.fromEntries(new URLSearchParams((location.hash.split('?')[1]) || '')); }

  const routes = [
    [/^\/$/, () => [viewHome(), mountHome]],
    [/^\/search$/, q => [viewSearch(q), () => mountSearch(q)]],
    [/^\/cho-tang$/, q => [viewFree(q), null]],
    [/^\/item\/([\w-]+)$/, (q, id) => [viewItem(id), () => mountItem(id)]],
    [/^\/post$/, q => [viewPost(q), () => mountPost(q)]],
    [/^\/me$/, q => [viewMe(q), mountMe]],
    [/^\/admin$/, q => [viewAdmin(q), mountAdmin]],
    [/^\/user\/([\w-]+)$/, (q, id) => [viewUser(id), () => bindContact($app)]],
    [/^\/chat(?:\/([\w-]+))?$/, (q, id) => [viewChat(id), () => mountChat(id)]],
    [/^\/pricing$/, q => [viewPricing(q), () => mountPricing(q)]],
    [/^\/notifications$/, q => [viewNotifications(q), mountNotifications]],
    [/^\/login$/, q => [viewLogin(q), () => mountLogin(q)]],
    [/^\/register$/, q => [viewRegister(q), () => mountRegister(q)]],
    [/^\/verify$/, q => [viewVerify(q), () => mountVerify(q)]],
    [/^\/dieu-khoan$/, () => [viewTerms(), null]],
  ];

  // ---------- SEO: tiêu đề, mô tả, chỉ mục cho từng trang ----------
  const BASE_TITLE = 'ReMarket – Chợ đồ cũ Hòa Lạc: mua bán, trao đổi, cho tặng đồ cũ sinh viên';
  const BASE_DESC = document.querySelector('meta[name=description]').content;
  function setMeta(path, q) {
    let title = BASE_TITLE, desc = BASE_DESC, index = true;
    const cut = (t, n) => (t.length > n ? t.slice(0, n - 1).trim() + '…' : t);
    const m = path.match(/^\/item\/([\w-]+)$/);
    if (m) {
      const l = api.getListing(m[1]);
      if (l) {
        const pr = l.type === 'free' ? 'Cho tặng 0đ' : l.type === 'trade' ? 'Trao đổi' : money(l.price);
        title = `${cut(l.title, 60)} – ${pr} – ${areaName(l.area)} | ReMarket`;
        desc = cut(`${l.title}. ${pr}, tình trạng ${l.condition || 'đã qua sử dụng'}, giao dịch tại ${areaName(l.area)} (Hòa Lạc). ${l.desc || ''}`, 160);
        index = l.status === 'available';
      } else index = false;
    } else if (path === '/search') {
      const cat = q.cat && R.category(q.cat);
      title = q.q ? `Tìm “${cut(q.q, 40)}” đồ cũ Hòa Lạc | ReMarket` : cat ? `${cat.name} cũ giá rẻ ở Hòa Lạc | ReMarket` : 'Tìm đồ cũ giá rẻ quanh Hòa Lạc | ReMarket';
      desc = `Tìm ${cat ? cat.name.toLowerCase() : 'đồ cũ'} đã qua sử dụng quanh ĐH FPT, ĐHQG Hòa Lạc: lọc theo khu trọ, KTX, giá, tình trạng. Nhắn tin trực tiếp người bán.`;
    } else if (path === '/cho-tang') {
      title = 'Đồ cho tặng 0đ ở Hòa Lạc | ReMarket';
      desc = 'Đồ còn dùng tốt được cho tặng miễn phí quanh ĐH FPT, ĐHQG Hòa Lạc. Nhận đồ 0đ hoặc đăng đồ cho tặng không giới hạn.';
    } else if (path === '/pricing') {
      title = 'Bảng giá đăng tin – 2 tin miễn phí, 0đ hoa hồng | ReMarket';
      desc = `Mỗi tài khoản ${P.freePosts} tin miễn phí, cho tặng 0đ, không hoa hồng. Mua thêm tin ${money(P.extraPosts.price)}, đẩy tin ${money(P.bump.price)}, tin ưu tiên ${money(P.featured.price)}/${P.featured.days} ngày.`;
    } else if (path === '/dieu-khoan') {
      title = 'Điều khoản sử dụng & chính sách dữ liệu cá nhân | ReMarket';
      desc = 'Điều khoản sử dụng ReMarket: vai trò nền tảng trung gian, miễn trừ trách nhiệm, danh mục hàng cấm theo pháp luật Việt Nam, chính sách dữ liệu cá nhân.';
    } else if (path !== '/') {
      const names = { '/login': 'Đăng nhập', '/register': 'Tạo tài khoản', '/verify': 'Xác thực email', '/post': 'Đăng tin', '/me': 'Tin của tôi', '/chat': 'Tin nhắn', '/notifications': 'Thông báo', '/admin': 'Kiểm duyệt' };
      const k = Object.keys(names).find(x => path === x || path.startsWith(x + '/'));
      title = `${k ? names[k] : 'ReMarket'} | ReMarket`;
      index = false; // trang riêng tư / thao tác: không đưa lên kết quả tìm kiếm
    }
    document.title = title;
    document.querySelector('meta[name=description]').content = desc;
    document.querySelector('meta[name=robots]').content = index ? 'index, follow, max-image-preview:large, max-snippet:-1' : 'noindex, follow';
    const og = document.querySelector('meta[property="og:title"]');
    if (og) og.content = title;
  }

  let lastPath = null;
  function render() {
    const path = currentPath();
    const q = currentQuery();
    renderHeader();
    renderSideAds(path === '/' || path === '/search' || path === '/cho-tang' || path.startsWith('/item/') || path === '/pricing');
    clearInterval(heroTimer);
    maps.forEach(m => m.remove());
    maps = [];
    document.getElementById('modal-root').innerHTML = '';
    hideTip();
    let html = notFound(), mount = null;
    for (const [re, fn] of routes) {
      const m = path.match(re);
      if (m) { [html, mount] = fn(q, m[1]); break; }
    }
    const keepScroll = path === lastPath;
    const y = window.scrollY;
    $app.innerHTML = html;
    if (mount) mount();
    if (window.fx3d) window.fx3d.afterRender(path, keepScroll);
    setMeta(path, q);
    window.scrollTo(0, keepScroll ? y : 0);
    lastPath = path;
  }

  window.addEventListener('hashchange', () => { if (api.isReady()) render(); });

  // Dữ liệu mới từ máy chủ (tin nhắn, thông báo, tin đăng): cập nhật phần đang xem nhưng không phá form người dùng đang nhập
  const typing = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !a.closest('#composer') && !a.closest('#headerSearch'); };
  let pend = null;
  api.onChange(kind => {
    clearTimeout(pend);
    pend = setTimeout(() => {
      const p = currentPath();
      if (document.getElementById('modal-root').innerHTML || typing()) { renderHeader(); return; }
      if (kind === 'messages') {
        if (p.startsWith('/chat')) { const draft = document.querySelector('#composer input'); const v = draft ? draft.value : ''; render(); const d2 = document.querySelector('#composer input'); if (d2) { d2.value = v; d2.focus(); } }
        else renderHeader();
        return;
      }
      if (p === '/post' || p === '/login' || p === '/register' || p === '/verify') { renderHeader(); return; }
      render();
    }, 120);
  });
  api.onError(msg => toast(msg, 'err'));

  $app.innerHTML = `<div class="container page"><div class="empty big coc-screen">${window.cocSVG ? cocSVG('sad') : '⏳'}<p>Cóc đang chạy đi lấy hàng... chờ xíu nha</p></div></div>`;
  api.ready.then(render).catch(err => {
    console.error(err);
    $app.innerHTML = `<div class="container page"><div class="empty big coc-screen">${window.cocSVG ? cocSVG('cry') : '⚠️'}<p>Không kết nối được máy chủ ReMarket. Kiểm tra mạng rồi tải lại trang.</p><button class="btn primary" onclick="location.reload()">Tải lại</button></div></div>`;
  });
})();
