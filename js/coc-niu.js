/*
 * Cóc níu kéo – khi người dùng định rời web
 *  - Máy tính: chuột lao ra mép trên cửa sổ (định đóng tab / gõ địa chỉ khác) → cóc trồi lên níu kéo.
 *  - Mọi thiết bị: chuyển tab thì tiêu đề tab đổi thành lời than; quay lại sau một lúc thì cóc mừng rỡ.
 *  - Mỗi phiên chỉ níu 1 lần, không hiện khi đang mở hộp thoại khác hoặc vừa vào web.
 * Mắt cóc luôn nhìn theo con trỏ.
 */
(function () {
  const KEY = 'rm-niu-shown';
  const startedAt = Date.now();
  let open = null;

  const shown = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
  const markShown = () => { try { sessionStorage.setItem(KEY, '1'); } catch (e) {} };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const TOAD = `
  <svg class="niu-toad" viewBox="0 0 200 160" aria-hidden="true">
    <g class="niu-body">
      <ellipse cx="100" cy="104" rx="80" ry="54" fill="#7cc243" stroke="#15300d" stroke-width="4"/>
      <ellipse cx="100" cy="124" rx="46" ry="26" fill="#b8e27c"/>
      <circle cx="40" cy="98" r="3" fill="#5a9a2c"/><circle cx="162" cy="92" r="3" fill="#5a9a2c"/><circle cx="150" cy="110" r="2.4" fill="#5a9a2c"/>
      <circle cx="62" cy="58" r="29" fill="#7cc243" stroke="#15300d" stroke-width="4"/>
      <circle cx="138" cy="58" r="29" fill="#7cc243" stroke="#15300d" stroke-width="4"/>
      <circle cx="62" cy="60" r="20" fill="#fff"/>
      <circle cx="138" cy="60" r="20" fill="#fff"/>
      <g class="niu-pupil" data-cx="62" data-cy="60"><circle cx="62" cy="62" r="11" fill="#15300d"/><circle cx="58" cy="57" r="4" fill="#fff"/><circle cx="66" cy="66" r="2" fill="#fff"/></g>
      <g class="niu-pupil" data-cx="138" data-cy="60"><circle cx="138" cy="62" r="11" fill="#15300d"/><circle cx="134" cy="57" r="4" fill="#fff"/><circle cx="142" cy="66" r="2" fill="#fff"/></g>
      <path class="niu-brow" d="M38 38 Q56 28 80 26" fill="none" stroke="#15300d" stroke-width="4" stroke-linecap="round"/>
      <path class="niu-brow" d="M162 38 Q144 28 120 26" fill="none" stroke="#15300d" stroke-width="4" stroke-linecap="round"/>
      <ellipse cx="46" cy="100" rx="11" ry="6" fill="#ff7aa8" opacity=".55"/>
      <ellipse cx="154" cy="100" rx="11" ry="6" fill="#ff7aa8" opacity=".55"/>
      <path class="niu-mouth" d="M80 112 Q100 100 120 112" fill="none" stroke="#15300d" stroke-width="4" stroke-linecap="round"/>
      <path class="niu-tear l" d="M50 80 q5 8 0 12 q-5 -4 0 -12z" fill="#00e5ff"/>
      <path class="niu-tear r" d="M150 80 q5 8 0 12 q-5 -4 0 -12z" fill="#00e5ff"/>
    </g>
  </svg>`;

  const GRIP = `
  <svg class="niu-grip" viewBox="0 0 200 26" aria-hidden="true">
    <g fill="#7cc243" stroke="#15300d" stroke-width="3.5">
      <circle cx="36" cy="13" r="9"/><circle cx="50" cy="10" r="9"/><circle cx="64" cy="13" r="9"/>
      <circle cx="136" cy="13" r="9"/><circle cx="150" cy="10" r="9"/><circle cx="164" cy="13" r="9"/>
    </g>
  </svg>`;

  function stats() {
    try { return window.api && window.api.isReady && window.api.isReady() ? window.api.stats() : null; } catch (e) { return null; }
  }

  function show(kind) {
    if (open || document.querySelector('#modal-root .modal')) return;
    markShown();
    const st = stats();
    const back = kind === 'back';
    const title = back ? 'Bạn quay lại rồi! 🥹' : 'Ơ khoan! Đi đâu vội thế? 🥺';
    const text = back
      ? 'Cóc tưởng bạn bỏ cóc luôn rồi chứ. Ở lại săn thêm vài món nha?'
      : st && st.active
        ? `Còn <b>${st.active}</b> món đang chờ chủ mới${st.free ? `, có cả <b>${st.free}</b> món 0đ` : ''}. Ở lại thêm xíu thôi mà...`
        : 'Chợ mới mở, đăng món đầu tiên cho cóc có việc làm với. Không mất hoa hồng đâu!';

    const wrap = document.createElement('div');
    wrap.className = 'niu-bg';
    wrap.innerHTML = `
      <div class="niu" role="dialog" aria-modal="true" aria-labelledby="niuTitle">
        <div class="niu-peek">${TOAD}<span class="niu-say">${back ? 'Nhớ bạn quá trời!' : 'Đừng bỏ cóc mà...'}</span></div>
        ${GRIP}
        <div class="niu-card">
          <h3 id="niuTitle">${esc(title)}</h3>
          <p>${text}</p>
          <div class="niu-actions">
            <a href="#/search" class="btn buy" data-niu="stay">🛒 Ở lại săn đồ</a>
            <a href="#/post" class="btn primary" data-niu="stay">⚡ Đăng bán 1 món</a>
          </div>
          <button type="button" class="niu-leave" data-niu="leave">Thôi, mình đi đây</button>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    open = wrap;
    requestAnimationFrame(() => wrap.classList.add('on'));

    const card = wrap.querySelector('.niu');
    const say = wrap.querySelector('.niu-say');
    const leaveBtn = wrap.querySelector('.niu-leave');
    const sad = on => { card.classList.toggle('sad', on); say.textContent = on ? 'Huhu, đừng đi mà 😭' : (back ? 'Nhớ bạn quá trời!' : 'Đừng bỏ cóc mà...'); };
    // bấm vào cóc thì cóc kêu
    const peek = wrap.querySelector('.niu-peek');
    peek.addEventListener('click', () => {
      if (window.cocSound) window.cocSound.croak();
      peek.classList.remove('hop'); void peek.offsetWidth; peek.classList.add('hop');
    });
    leaveBtn.addEventListener('pointerenter', () => sad(true));
    leaveBtn.addEventListener('pointerleave', () => sad(false));
    leaveBtn.addEventListener('focus', () => sad(true));
    leaveBtn.addEventListener('blur', () => sad(false));

    wrap.querySelectorAll('[data-niu=stay]').forEach(a => a.addEventListener('click', () => {
      card.classList.add('happy'); say.textContent = 'Yayyy! Cảm ơn bạn 💚';
      close(450);
    }));
    leaveBtn.addEventListener('click', () => { sad(true); card.classList.add('drop'); close(900); });
    wrap.addEventListener('click', e => { if (e.target === wrap) { sad(true); card.classList.add('drop'); close(900); } });
    document.addEventListener('keydown', onKey);
    setTimeout(() => { const b = wrap.querySelector('.btn'); if (b) b.focus({ preventScroll: true }); }, 350);
  }
  function onKey(e) {
    if (e.key === 'Escape' && open) { open.querySelector('.niu').classList.add('sad', 'drop'); close(800); }
  }
  function close(delay) {
    const w = open;
    if (!w) return;
    document.removeEventListener('keydown', onKey);
    setTimeout(() => { w.classList.remove('on'); setTimeout(() => { w.remove(); if (open === w) open = null; }, 300); }, delay || 0);
  }

  // Mắt cóc nhìn theo con trỏ
  document.addEventListener('pointermove', e => {
    if (!open) return;
    open.querySelectorAll('.niu-pupil').forEach(p => {
      const svg = p.ownerSVGElement, r = svg.getBoundingClientRect();
      const k = r.width / 200;
      const ex = r.left + Number(p.dataset.cx) * k, ey = r.top + Number(p.dataset.cy) * k;
      const dx = e.clientX - ex, dy = e.clientY - ey, d = Math.hypot(dx, dy) || 1;
      const m = Math.min(7, d / 25);
      p.setAttribute('transform', `translate(${(dx / d * m).toFixed(1)} ${(dy / d * m).toFixed(1)})`);
    });
  }, { passive: true });

  // Máy tính: chuột rời cửa sổ qua mép trên
  document.addEventListener('mouseout', e => {
    if (e.relatedTarget || e.clientY > 8) return;
    if (shown() || Date.now() - startedAt < 4000) return;
    show('exit');
  });

  // Chuyển tab: đổi tiêu đề; quay lại sau > 6 giây thì cóc chào (nếu chưa níu lần nào)
  let savedTitle = '', hiddenAt = 0, titleTimer = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(titleTimer);
      savedTitle = savedTitle || document.title;
      hiddenAt = Date.now();
      document.title = '🐸 Ơ kìa… đừng bỏ cóc mà!';
    } else if (savedTitle) {
      document.title = '🥹 Cóc biết bạn sẽ quay lại!';
      const t = savedTitle;
      titleTimer = setTimeout(() => { document.title = t; savedTitle = ''; }, 2500);
      if (!shown() && hiddenAt && Date.now() - hiddenAt > 6000 && Date.now() - startedAt > 8000) setTimeout(() => show('back'), 600);
    }
  });

  window.cocNiu = { show };
})();
