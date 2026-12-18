/*
 * ReMarket – hiệu ứng 3D & immersive cho trang chủ
 *  - Cảnh WebGL (three.js): sàn lưới neon synthwave, mặt trời sọc, sao, đồ vật bay,
 *    linh vật Cóc Nghèo 3D ngồi trên 3 đồng xu (nhìn theo chuột, bấm vào thì nhảy).
 *  - Camera trôi theo chuột / con quay điện thoại / cuộn trang.
 *  - Thẻ nghiêng 3D khi rê chuột, các khối hiện dần khi cuộn tới.
 * three.js chỉ được tải khi mở trang chủ. Không có WebGL thì trang vẫn hiển thị bình thường.
 */
(function () {
  const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const isLight = () => document.documentElement.dataset.theme === 'light';
  // Mùa đông (tháng 11 – tháng 2): cóc đội mũ len, quàng khăn, cảnh có tuyết rơi
  const WINTER = [10, 11, 0, 1].includes(new Date().getMonth());

  const PALETTE = {
    dark: {
      fog: 0x07070d, grid: 0xff2e93, grid2: 0x3b2c86, star: 0xffffff, body: 0x14112a,
      edges: [0xff2e93, 0x00e5ff, 0xc6ff3d, 0xa855f7, 0xffb020], sun: 1, hemi: [0xbfb8ff, 0x1a1030],
    },
    light: {
      fog: 0xf5f3fb, grid: 0xe5007a, grid2: 0xc9bdf2, star: 0x8b5cf6, body: 0xffffff,
      edges: [0xe5007a, 0x0284a8, 0x4a8a00, 0x7c3aed, 0xc27800], sun: .55, hemi: [0xffffff, 0xd9d2f2],
    },
  };
  // Bấm vào cóc
  const BUBBLES = [
    'Mua giùm em món đồ đi 🥲', 'Còn đúng 3 đồng xu thôi á...', 'Ế quá, chốt rẻ cho nè!',
    'Cuối tháng rồi, cứu cóc 🐸', 'Đăng tin 0đ hoa hồng nha!', 'Đồ cũ mà chất lắm đó 😤',
    'Đừng chọc nữa, nhột á 😳', 'Ộp ộp! Hôm nay săn được gì chưa?', 'Ví mỏng như lá lúa 🍃',
    'Mì tôm 3 bữa rồi bạn ơi 🍜', 'Dọn phòng đi, biết đâu ra tiền!', 'Quạt cũ, bàn cũ, nhưng tình mới 💚',
    'Deadline dí, ví thì xẹp 😵', 'Cho tặng 0đ cũng là làm việc tốt nha ✨', 'Gặp mặt, kiểm tra rồi hẵng trả tiền nha!',
    'Đừng chuyển cọc cho người lạ nghe chưa 🙅', 'Chạm nhẹ thôi, cóc mỏng manh lắm 🥺', 'Săn sale không bằng săn đồ cũ 😎',
    'Học bổng chưa về, cóc bán đồ trước 📚', 'Ra trường thì pass đồ cho đàn em nha!', 'Cóc nghèo nhưng cóc có tâm 💚',
    'Bấm nữa là cóc tính phí đó nha 😤', 'Một món đồ cũ, một câu chuyện mới ✨', 'Ộp! Cóc đói, mua giùm cái nồi cơm đi 🍚',
  ];
  // Rê / bấm nút Mua – Bán
  const MOOD_LINES = {
    buy: ['Đi săn đồ hời thôi! 🤩', 'Mua đi, rẻ hơn trà sữa đó 🧋', 'Săn đồ khu trọ bên cạnh nè 👀', 'Đồ xịn giá hạt dẻ đang chờ!', 'Lên đơn! Cóc dẫn đường 🐸'],
    sell: ['Bán đi, cóc sắp giàu rồi! 🤑', 'Dọn phòng ra tiền nè 💸', 'Chụp ảnh, đặt giá, xong! 📸', '0đ hoa hồng, ngại gì không bán!', 'Đồ không dùng thì để người khác dùng ✨'],
  };
  // Rê chuột lên người cóc
  const HOVER_LINES = ['Ơ, có khách! 😍', 'Nhìn gì mà nhìn, mua đồ đi 😳', 'Hihi, cóc đây!', 'Bấm vào cóc thử xem 👆', 'Cóc đẹp trai hông? 😎'];
  // Ngồi im lâu không ai tương tác
  const IDLE_LINES = [
    'Có ai không ta... 👀', 'Cóc buồn ngủ quá 😪', 'Kéo xuống xem tin mới đi!', 'Đếm xu: 1... 2... 3. Hết 😭',
    'Ê, thử bấm vào cóc đi!', 'Hòa Lạc hôm nay gió mát ghê 🍃', 'Có món nào 0đ không ta... 🎁', 'Cóc đang chờ đơn đầu tiên nè 🥺',
  ];
  // Bốc ngẫu nhiên, không lặp lại câu vừa nói
  const bags = new Map();
  function pick(list) {
    let bag = bags.get(list);
    if (!bag || !bag.length) {
      bag = list.slice().sort(() => Math.random() - .5);
      const last = bags.get(list + ':last');
      if (bag[bag.length - 1] === last) bag.unshift(bag.pop());
      bags.set(list, bag);
    }
    const v = bag.pop();
    bags.set(list + ':last', v);
    return v;
  }
  const FAMILY = 'FPTU, WE ARE FAMILY SO CUTEEE <3';
  let clicks = 0;

  let THREE = null, loading = null, S = null;
  let host = null, running = false, raf = 0, onScreen = true;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, px: -1, py: -1, cx: -1, cy: -1, gyro: false };

  function webglOk() {
    try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
  }
  function loadThree() {
    if (!loading) loading = import(THREE_URL).then(m => { THREE = m; return m; });
    return loading;
  }

  // ---------- Dựng cảnh ----------
  function edgeMesh(geo, color, bodyColor) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: .35, metalness: .3, flatShading: true, emissive: color, emissiveIntensity: .12 });
    const line = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color, transparent: true, opacity: .95 }));
    g.add(new THREE.Mesh(geo, mat), line);
    g.userData = { mat, line, edge: true };
    return g;
  }
  function coin(r) {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, r * .22, 36),
      new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: .85, roughness: .25, emissive: 0x5a3a00, emissiveIntensity: .35 })
    );
    return m;
  }
  function buildToad() {
    const g = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: 0x7cc243, roughness: .55, flatShading: true });
    const lidM = new THREE.MeshStandardMaterial({ color: 0x6aae35, roughness: .55, flatShading: true, side: THREE.DoubleSide });
    const bellyM = new THREE.MeshStandardMaterial({ color: 0xb8e27c, roughness: .6, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: 0x15300d, roughness: .4 });
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .2 });
    const add = (geo, mat, x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (sx) m.scale.set(sx, sy, sz); g.add(m); return m; };

    add(new THREE.IcosahedronGeometry(1, 2), skin, 0, 0, 0, 1.35, .9, 1.15);
    add(new THREE.IcosahedronGeometry(1, 2), bellyM, 0, -.34, .7, .8, .48, .45);
    // mụn cóc
    [[-.9, .25, .6], [.95, .15, .55], [.7, .45, .75], [-.6, .5, .8]].forEach(p => add(new THREE.IcosahedronGeometry(.07, 0), lidM, ...p));
    const pupils = [], lids = [], eyes = [];
    [-1, 1].forEach(s => {
      add(new THREE.IcosahedronGeometry(.42, 2), skin, s * .55, .78, .35);
      eyes.push(add(new THREE.SphereGeometry(.3, 24, 16), white, s * .55, .82, .6).position.clone());
      pupils.push(add(new THREE.SphereGeometry(.12, 16, 12), dark, s * .53, .74, .87));
      const lid = add(new THREE.SphereGeometry(.315, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), lidM, s * .55, .82, .6);
      lid.rotation.x = .62; // mí sụp: mệt vì hết tiền
      lids.push(lid);
      add(new THREE.IcosahedronGeometry(.4, 1), skin, s * .85, -.78, .45, 1.1, .35, .9); // chân
    });
    // miệng méo
    const mouth = add(new THREE.TorusGeometry(.3, .05, 8, 24, Math.PI), dark, 0, .0, 1.13);
    // má hồng: hiện khi cóc vui
    const blushes = [-1, 1].map(s2 => {
      const b = add(new THREE.CircleGeometry(.17, 20), new THREE.MeshBasicMaterial({ color: 0xff6fa8, transparent: true, opacity: 0, depthWrite: false }), s2 * .74, .22, .95, 1.25, .7, 1);
      b.rotation.y = s2 * .55;
      return b;
    });
    mouth.rotation.x = -.15;
    // giọt mồ hôi
    // giọt mồ hôi hình giọt lệ (đầu nhọn hướng lên), nằm ở thái dương bên phải, ngoài mắt
    const dropPts = [];
    for (let i = 0; i <= 16; i++) {
      const a = i / 16 * Math.PI;              // 0 = đáy tròn, π = đỉnh nhọn
      const r = Math.sin(a) * (1 - a / Math.PI * .75) * .07;
      dropPts.push(new THREE.Vector2(Math.max(r, 0.0001), -Math.cos(a) * .1));
    }
    const drop = add(new THREE.LatheGeometry(dropPts, 16), new THREE.MeshStandardMaterial({
      color: 0x9feeff, emissive: 0x00bcd4, emissiveIntensity: .25, roughness: .05, metalness: .1, transparent: true, opacity: .85,
    }), .98, .92, .42);
    drop.userData.base = drop.position.clone();
    // miếng vá
    const patch = add(new THREE.BoxGeometry(.32, .25, .04), new THREE.MeshStandardMaterial({ color: 0xc89b5e, roughness: .9 }), .6, -.32, .93);
    patch.rotation.set(-.2, .45, -.2);
    if (WINTER) addWinterWear(g);
    g.userData = { pupils, lids, eyes, drop, mouth, blushes };
    return g;
  }
  function stripeTexture(a, b, n) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 16;
    const x = c.getContext('2d');
    for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? b : a; x.fillRect(i * 256 / n, 0, 256 / n + 1, 16); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  // Mũ len sọc + quả bông, khăn quàng sọc đỏ trắng có đuôi khăn
  function addWinterWear(g) {
    const knit = new THREE.MeshStandardMaterial({ map: stripeTexture('#e63946', '#ffffff', 10), roughness: .95 });
    const wool = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 1 });
    const red = new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: .95 });
    const hat = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(.38, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), knit);
    dome.scale.set(1, 1.15, 1);
    const brim = new THREE.Mesh(new THREE.TorusGeometry(.37, .085, 10, 28), wool);
    brim.rotation.x = Math.PI / 2;
    const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(.13, 1), wool);
    pom.position.y = .47;
    hat.add(dome, brim, pom);
    hat.position.set(0, .86, .05);
    hat.rotation.set(-.12, 0, .18);
    g.add(hat);
    // khăn quàng quanh "cổ" (ngay dưới miệng)
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(1, .11, 10, 48), new THREE.MeshStandardMaterial({ map: stripeTexture('#e63946', '#ffffff', 24), roughness: .95 }));
    scarf.rotation.x = Math.PI / 2;
    scarf.scale.set(1.24, 1.05, .9);
    scarf.position.y = -.2;
    g.add(scarf);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(.24, .55, .08), red);
    tail.position.set(.5, -.47, .98);
    tail.rotation.set(-.25, .35, .18);
    g.add(tail);
    const fringe = new THREE.Mesh(new THREE.BoxGeometry(.24, .08, .09), wool);
    fringe.position.set(.55, -.74, 1.02);
    fringe.rotation.copy(tail.rotation);
    g.add(fringe);
  }
  function sunTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const x = c.getContext('2d');
    const grd = x.createLinearGradient(0, 0, 0, 512);
    grd.addColorStop(0, '#ffd23f'); grd.addColorStop(.45, '#ff2e93'); grd.addColorStop(1, '#8b5cf6');
    x.fillStyle = grd; x.beginPath(); x.arc(256, 256, 250, 0, Math.PI * 2); x.fill();
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9; i++) { const y = 290 + i * 26; x.fillRect(0, y, 512, 4 + i * 1.6); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function build() {
    const small = window.innerWidth < 760;
    const renderer = new THREE.WebGLRenderer({ antialias: !small, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = 'stage-gl';

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x07070d, 9, 34);
    const camera = new THREE.PerspectiveCamera(45, 2, .1, 120);

    const hemi = new THREE.HemisphereLight(0xbfb8ff, 0x1a1030, 1.2);
    const key = new THREE.DirectionalLight(0xffffff, 1.8); key.position.set(3, 6, 6);
    const pink = new THREE.PointLight(0xff2e93, 40, 22); pink.position.set(-3, 2.5, 3);
    const cyan = new THREE.PointLight(0x00e5ff, 40, 22); cyan.position.set(6, 1.5, -1);
    scene.add(hemi, key, pink, cyan);

    const sun = new THREE.Mesh(new THREE.PlaneGeometry(15, 15), new THREE.MeshBasicMaterial({ map: sunTexture(), transparent: true, fog: false, depthWrite: false }));
    sun.position.set(10, 4.2, -40);
    scene.add(sun);

    const STAR_N = small ? 220 : 420;
    const pos = new Float32Array(STAR_N * 3);
    for (let i = 0; i < STAR_N; i++) { pos[i * 3] = (Math.random() - .5) * 70; pos[i * 3 + 1] = Math.random() * 22 - 1; pos[i * 3 + 2] = -Math.random() * 40; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: .07, color: 0xffffff, transparent: true, opacity: .85 }));
    scene.add(stars);

    let snow = null;
    if (WINTER) {
      const N = small ? 260 : 600;
      const sp = new Float32Array(N * 3), sv = new Float32Array(N);
      for (let i = 0; i < N; i++) { sp[i * 3] = (Math.random() - .5) * 40; sp[i * 3 + 1] = Math.random() * 14 - 2; sp[i * 3 + 2] = -Math.random() * 22 + 4; sv[i] = .4 + Math.random() * .8; }
      const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(sp, 3));
      const dot = document.createElement('canvas'); dot.width = dot.height = 32;
      const dx = dot.getContext('2d'); const rg = dx.createRadialGradient(16, 16, 0, 16, 16, 16);
      rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); dx.fillStyle = rg; dx.fillRect(0, 0, 32, 32);
      snow = new THREE.Points(g2, new THREE.PointsMaterial({ size: .14, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, opacity: .9 }));
      snow.userData.v = sv;
      scene.add(snow);
    }

    // Bạn cóc trên chồng xu
    const hero = new THREE.Group();
    const toad = buildToad();
    const coins = new THREE.Group();
    for (let i = 0; i < 3; i++) { const c = coin(.62 - i * .03); c.position.set((i % 2 ? .05 : -.04), -1.32 + i * .15, 0); c.rotation.y = i; c.userData.home = c.position.clone(); coins.add(c); }
    toad.position.y = .15;
    hero.add(coins, toad);
    scene.add(hero);

    // Đồ vật bay
    const geos = [
      () => new THREE.IcosahedronGeometry(.5, 0), () => new THREE.OctahedronGeometry(.45, 0),
      () => new THREE.TorusGeometry(.36, .13, 10, 28), () => new THREE.BoxGeometry(.75, .5, .5),
      () => new THREE.TorusKnotGeometry(.28, .09, 64, 8), () => new THREE.DodecahedronGeometry(.42, 0),
    ];
    const spots = [
      [5.4, 3.4, -5], [8.5, .6, -9], [-9.5, 4.4, -9], [-13, -.5, -7], [3.2, 4.6, -11], [6.8, -.4, -3.5],
      [-2, 6.4, -14], [12.5, 4.2, -15], [-19, 3, -16], [1.5, 6.8, -18], [-17, -.2, -12], [15, .8, -18],
      [-6, 7, -20], [9, 7.5, -22],
    ].slice(0, small ? 8 : 14);
    const floaters = spots.map((p, i) => {
      const o = i % 4 === 3 ? coin(.4) : edgeMesh(geos[i % geos.length](), PALETTE.dark.edges[i % 5], PALETTE.dark.body);
      if (!o.userData.edge) o.rotation.x = Math.PI / 2;
      o.position.set(...p);
      o.userData.base = p; o.userData.ci = i % 5;
      o.userData.sp = .5 + Math.random() * .8; o.userData.ph = Math.random() * 6.28;
      o.userData.rs = (Math.random() - .5) * 1.2;
      scene.add(o);
      return o;
    });

    S = { renderer, scene, camera, hemi, sun, stars, snow, hero, toad, coins, floaters, grid: null, raycaster: new THREE.Raycaster(), clock: new THREE.Clock(), jump: 0, layout: null, look: { x: 0, y: 0 }, lid: .62, blinkAt: 2.5, hover: false, happy: 0, mood: 0 };
    applyTheme();
    new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    const el = renderer.domElement;
    el.addEventListener('pointermove', e => { pointer.px = e.offsetX; pointer.py = e.offsetY; });
    el.addEventListener('pointerleave', () => { pointer.px = -1; el.style.cursor = ''; });
    el.addEventListener('click', e => { if (hitToad(e.offsetX, e.offsetY)) toadJump(); });
  }

  function applyTheme() {
    if (!S) return;
    const P = isLight() ? PALETTE.light : PALETTE.dark;
    S.scene.fog.color.setHex(P.fog);
    S.hemi.color.setHex(P.hemi[0]); S.hemi.groundColor.setHex(P.hemi[1]);
    S.sun.material.opacity = P.sun;
    S.stars.material.color.setHex(P.star);
    if (S.snow) S.snow.material.color.setHex(isLight() ? 0xb9c4ea : 0xffffff);
    if (S.grid) { S.scene.remove(S.grid); S.grid.geometry.dispose(); S.grid.material.dispose(); }
    const grid = new THREE.GridHelper(140, 70, P.grid, P.grid2);
    grid.material.transparent = true; grid.material.opacity = isLight() ? .55 : .7;
    grid.position.y = -1.42;
    S.scene.add(grid); S.grid = grid;
    S.floaters.forEach(o => {
      if (!o.userData.edge) return;
      const c = P.edges[o.userData.ci];
      o.userData.line.material.color.setHex(c);
      o.userData.mat.color.setHex(P.body);
      o.userData.mat.emissive.setHex(c);
      o.userData.mat.emissiveIntensity = isLight() ? .05 : .14;
    });
    if (!running) renderOnce();
  }

  // ---------- Kích thước & bố cục ----------
  function resize() {
    if (!S || !host) return;
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    S.renderer.setSize(w, h, false);
    S.camera.aspect = w / h;
    const wide = w / h > 1.15;
    S.layout = wide
      ? { cam: [0, 1.2, 9], look: [.9, .7, 0], hero: [w > 1300 ? 3.2 : 2.7, 0, 0], scale: 1, sun: [10, 4.2, 1] }
      : { cam: [0, .6, 11.5], look: [0, 1.04, 0], hero: [0, -1.55, 0], scale: .78, sun: [0, -4.5, .6] };
    S.hero.position.set(...S.layout.hero);
    S.sun.position.x = S.layout.sun[0];
    S.sun.scale.setScalar(S.layout.sun[2]);
    S.hero.scale.setScalar(S.layout.scale);
    S.camera.position.set(...S.layout.cam);
    S.camera.updateProjectionMatrix();
    if (!running) renderOnce();
  }

  // ---------- Tương tác ----------
  function hitToad(x, y) {
    if (!S || !host) return false;
    const v = new THREE.Vector2((x / host.clientWidth) * 2 - 1, -(y / host.clientHeight) * 2 + 1);
    S.scene.updateMatrixWorld();
    S.camera.updateMatrixWorld();
    S.raycaster.setFromCamera(v, S.camera);
    return S.raycaster.intersectObject(S.hero, true).length > 0;
  }
  let bubbleTimer = 0;

  // ---------- Cóc tự giới thiệu khi vào trang chủ ----------
  function introLines() {
    const h = new Date().getHours();
    const greet = h < 5 ? 'Khuya rồi còn săn đồ hả? Cóc cũng chưa ngủ 🦉'
      : h < 11 ? 'Chào buổi sáng! ☀️ Mình là Cóc Nghèo 🐸'
      : h < 14 ? 'Trưa rồi, ăn cơm chưa? Mình là Cóc Nghèo 🐸'
      : h < 18 ? 'Chào buổi chiều! Mình là Cóc Nghèo 🐸'
      : h < 23 ? 'Tối rồi, săn đồ chill thôi 🌙 Mình là Cóc Nghèo!'
      : 'Khuya rồi còn săn đồ hả? Cóc cũng chưa ngủ 🦉';
    const tips = ['Chợ đồ cũ Hòa Lạc, 0đ hoa hồng 💸', 'Mỗi tài khoản có 2 tin bán miễn phí nha!', 'Đồ cho tặng 0đ cũng có luôn 🎁', 'Hẹn gặp ở khu trọ, kiểm tra rồi mới trả tiền nha!'];
    return [greet, 'Linh vật của ReMarket nè!', pick(tips), 'Rê chuột vào nút Mua / Bán thử xem 😉'];
  }
  let introTimer = 0, introOn = false;
  let lastInteract = Date.now(), idleTimer = 0, hoverSaidAt = 0, wasHover = false;
  function say(text, ms, cls) {
    const b = document.getElementById('toadBubble');
    if (!b || !b.isConnected) return;
    clearTimeout(bubbleTimer);
    b.textContent = text;
    b.classList.remove('fam', 'mood', 'intro');
    if (cls) b.classList.add(cls);
    b.hidden = false; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    bubbleTimer = setTimeout(() => { if (!b.classList.contains('mood')) b.hidden = true; }, ms || 2600);
  }
  const touched = () => { lastInteract = Date.now(); };
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => window.addEventListener(ev, touched, { passive: true }));
  // Mỗi ~6 giây kiểm tra: nếu 25 giây không ai đụng tới và cóc đang hiện trên màn hình thì lẩm bẩm một câu
  function idleTick() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(idleTick, 6000);
    if (!running || !onScreen || document.hidden || introOn || !S || S.happy) return;
    const b = document.getElementById('toadBubble');
    if (!b || !b.hidden) return;
    if (Date.now() - lastInteract > 25000) { say(pick(IDLE_LINES), 3000); lastInteract = Date.now(); }
  }
  function hoverTalk() {
    if (S.hover && !wasHover && !introOn && Date.now() - hoverSaidAt > 9000) {
      const b = document.getElementById('toadBubble');
      if (b && b.hidden) { say(pick(HOVER_LINES), 2000); hoverSaidAt = Date.now(); }
    }
    wasHover = S.hover;
  }
  function stopIntro() {
    if (!introOn) return;
    introOn = false; clearTimeout(introTimer);
    const b = document.getElementById('toadBubble');
    if (b && b.classList.contains('intro')) { b.hidden = true; b.classList.remove('intro'); }
  }
  function playIntro() {
    try { if (sessionStorage.getItem('rm-intro') === '1') return; sessionStorage.setItem('rm-intro', '1'); } catch (e) {}
    introOn = true;
    let i = 0;
    const INTRO = introLines();
    const next = () => {
      const b = document.getElementById('toadBubble');
      if (!introOn || !b || !b.isConnected) { introOn = false; return; }
      if (i >= INTRO.length) { b.hidden = true; b.classList.remove('intro'); introOn = false; return; }
      b.textContent = INTRO[i];
      b.classList.remove('fam', 'mood'); b.classList.add('intro');
      b.hidden = false; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
      if (i === 0 && S) S.jump = 1; // nhảy lên chào
      i++;
      introTimer = setTimeout(next, 2400);
    };
    introTimer = setTimeout(next, 900);
  }
  // Trứng phục sinh: bấm cóc 10 lần liên tục → cóc hỏi; bấm thêm 3 cái → đưa link game
  const GAME_URL = 'https://xiumal.itch.io/shiphoho';
  let combo = 0, comboAt = 0, dare = false;
  function eggSay(html, ms, link) {
    const b = document.getElementById('toadBubble');
    if (!b) return;
    b.innerHTML = html;
    b.classList.remove('fam', 'mood');
    b.classList.toggle('egg', !!link);
    b.hidden = false; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => { b.hidden = true; b.classList.remove('egg'); }, ms);
  }
  function eggClick() {
    const now = Date.now();
    if (now - comboAt > (dare ? 4000 : 1200)) { combo = 0; dare = false; } // ngừng bấm quá lâu thì đếm lại
    comboAt = now;
    combo++;
    if (!dare && combo === 10) { dare = true; combo = 0; eggSay('Mày muốn chơi kao?!??', 4000); return true; }
    if (dare && combo === 3) {
      dare = false; combo = 0;
      eggSay(`ok bro: <a href="${GAME_URL}" target="_blank" rel="noopener">${GAME_URL}</a>`, 8000, true);
      return true;
    }
    return dare; // đang chờ 3 cái thì giữ nguyên câu hỏi
  }
  function toadJump() {
    stopIntro();
    if (eggClick()) { if (window.cocSound) window.cocSound.croak(); return; }
    if (!S || S.jump > 0) return;
    S.jump = 1;
    if (window.cocSound) window.cocSound.croak();
    // thỉnh thoảng (cứ lần bấm thứ 4, hoặc ngẫu nhiên) cóc hô khẩu hiệu FPTU
    const fam = ++clicks % 4 === 0 || (clicks > 1 && Math.random() < .15);
    const b = document.getElementById('toadBubble');
    if (b) {
      b.textContent = fam ? FAMILY : pick(BUBBLES);
      b.classList.toggle('fam', fam);
      b.classList.remove('mood');
      b.hidden = false; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
      clearTimeout(bubbleTimer);
      bubbleTimer = setTimeout(() => { b.hidden = true; }, fam ? 3400 : 2600);
    }
    const hint = document.querySelector('.stage-hint');
    if (hint) hint.classList.add('done');
  }

  // ---------- Vòng lặp ----------
  const tmp = { v: null };
  function frame() {
    raf = 0;
    if (!running || !onScreen || document.hidden || !host || !host.isConnected) { if (host && !host.isConnected) stop(); return; }
    step(S.clock.getDelta(), S.clock.elapsedTime);
    raf = requestAnimationFrame(frame);
  }
  function step(dt, t) {
    dt = Math.min(dt, .05);
    const L = S.layout || { cam: [0, 1.2, 9], look: [.9, .7, 0], hero: [2.7, 0, 0] };
    pointer.x += (pointer.tx - pointer.x) * .06;
    pointer.y += (pointer.ty - pointer.y) * .06;
    const sp = host ? Math.min(1, Math.max(0, window.scrollY / Math.max(1, host.offsetHeight))) : 0;

    S.grid.position.z = (t * (1.3 + sp * 2.5)) % 2;
    S.stars.rotation.y = t * .01;
    if (S.snow) {
      const a = S.snow.geometry.attributes.position, v = S.snow.userData.v;
      for (let i = 0; i < v.length; i++) {
        let y = a.array[i * 3 + 1] - v[i] * dt;
        if (y < -1.5) y = 12;
        a.array[i * 3 + 1] = y;
        a.array[i * 3] += Math.sin(t * .8 + i) * dt * .15;
      }
      a.needsUpdate = true;
    }
    S.sun.position.y = (L.sun ? L.sun[1] : 4.2) - sp * 2.5;

    S.camera.position.x = L.cam[0] + pointer.x * .9;
    S.camera.position.y = L.cam[1] - pointer.y * .45 + sp * 1.6;
    S.camera.position.z = L.cam[2] - sp * 1.5;
    if (!tmp.v) tmp.v = new THREE.Vector3();
    S.camera.lookAt(tmp.v.set(L.look[0], L.look[1] - sp * .6, L.look[2]));

    // cóc: thở, nhìn theo chuột, nhảy khi được bấm
    let jy = 0, spin = 0;
    if (S.jump > 0) {
      S.jump = Math.max(0, S.jump - dt * 1.4);
      const k = 1 - S.jump;
      jy = Math.sin(k * Math.PI) * 1.3;
      spin = k * Math.PI * 2;
    }
    // buồn ↔ vui
    S.mood += (S.happy - S.mood) * Math.min(1, dt * 6);
    const m = S.mood, tu = S.toad.userData;
    tu.mouth.scale.set(1 + m * .12, 1 - 2 * m, 1); // mếu → thẳng → cười (lật cung miệng theo chiều dọc)
    tu.mouth.position.y = m * .28;
    tu.blushes.forEach(b => { b.material.opacity = m * .75; });
    S.toad.position.y = .15 + Math.sin(t * 2.2) * .04 * (1 - m) + m * Math.abs(Math.sin(t * 7)) * .14 + jy;
    S.toad.scale.set(1 + Math.sin(t * 2.2) * .015, 1 - Math.sin(t * 2.2) * .015, 1);
    lookAtCursor(dt, t, spin);
    // Cóc nhảy: 3 đồng xu bay lên xoáy quanh cóc rồi đáp về chồng cũ
    if (S.jump > 0) {
      const k = 1 - S.jump, lift = Math.sin(k * Math.PI);
      S.coins.children.forEach((c, i) => {
        const a = k * Math.PI * 4 + i * Math.PI * 2 / 3, r = lift * 1.85;
        c.position.set(c.userData.home.x + Math.cos(a) * r, c.userData.home.y + lift * (1.6 + i * .35), c.userData.home.z + Math.sin(a) * r);
        c.rotation.set(Math.PI / 2 * lift, c.rotation.y + dt * 14, lift * a * .3);
        c.scale.setScalar(1 - lift * .5);
      });
    } else {
      S.coins.children.forEach(c => { c.position.lerp(c.userData.home, Math.min(1, dt * 12)); c.rotation.x *= .8; c.rotation.z *= .8; c.scale.setScalar(1); });
      S.coins.children[2].rotation.y += dt * (.6 + S.mood * 5);
    }
    const drop = S.toad.userData.drop;
    // mỗi ~4 giây: giọt mồ hôi rịn ra, chảy dọc má rồi mờ dần
    const ph = (t % 4) / 4;
    const slide = ph < .35 ? 0 : (ph - .35) / .65;
    drop.position.set(drop.userData.base.x + slide * .1, drop.userData.base.y - slide * .5, drop.userData.base.z + slide * .1);
    drop.material.opacity = (ph < .1 ? ph / .1 * .85 : .85 * (1 - slide)) * (1 - m);
    drop.scale.setScalar(ph < .1 ? .4 + ph / .1 * .6 : 1);

    S.floaters.forEach(o => {
      const u = o.userData;
      o.position.y = u.base[1] + Math.sin(t * u.sp + u.ph) * .35;
      o.position.x = u.base[0] + Math.cos(t * u.sp * .6 + u.ph) * .15;
      if (u.edge) { o.rotation.x += dt * u.rs * .6; o.rotation.y += dt * (u.rs + .2); }
      else o.rotation.z += dt * (u.rs + .6);
    });

    // con trỏ tay khi rê vào cóc
    S.hover = canHover && pointer.px >= 0 && hitToad(pointer.px, pointer.py);
    hoverTalk();
    if (canHover) S.renderer.domElement.style.cursor = S.hover ? 'pointer' : '';

    // bong bóng thoại bám theo đầu cóc
    const b = document.getElementById('toadBubble');
    if (b && !b.hidden) {
      const v = new THREE.Vector3(0, 1.4, 0); S.toad.localToWorld(v); v.project(S.camera);
      b.style.left = ((v.x + 1) / 2 * host.clientWidth) + 'px';
      b.style.top = ((1 - v.y) / 2 * host.clientHeight) + 'px';
    }
    // chữ trôi nhẹ khi cuộn
    const copy = document.querySelector('.stage-copy');
    if (copy) { copy.style.transform = `translate3d(${-pointer.x * 8}px, ${sp * 90}px, 0)`; copy.style.opacity = String(1 - sp * 1.1); }

    S.renderer.render(S.scene, S.camera);
  }
  // Cóc nhìn theo con trỏ: đầu quay về phía con trỏ, con ngươi đảo trong tròng mắt, chớp mắt
  const _v = { head: null, dir: null };
  function lookAtCursor(dt, t, spin) {
    if (!_v.head) { _v.head = new THREE.Vector3(); _v.dir = new THREE.Vector3(); }
    const w = host.clientWidth, h = host.clientHeight;
    let lx = pointer.x, ly = pointer.y; // mặc định: theo con quay / vị trí chuột trên cửa sổ
    if (pointer.cx >= 0 && !pointer.gyro) {
      // vị trí đầu cóc trên màn hình → hướng tới con trỏ thật
      const r = host.getBoundingClientRect();
      _v.head.set(0, .8, 0); S.hero.localToWorld(_v.head); _v.head.project(S.camera);
      const hx = r.left + (_v.head.x + 1) / 2 * w, hy = r.top + (1 - _v.head.y) / 2 * h;
      lx = Math.max(-1.6, Math.min(1.6, (pointer.cx - hx) / (w * .38)));
      ly = Math.max(-1.6, Math.min(1.6, (pointer.cy - hy) / (h * .45)));
    }
    S.look.x += (lx - S.look.x) * Math.min(1, dt * 7 || 1);
    S.look.y += (ly - S.look.y) * Math.min(1, dt * 7 || 1);
    const base = S.layout && S.layout.hero[0] > 0 ? -.25 : 0;
    S.toad.rotation.y = base + Math.max(-.85, Math.min(.85, S.look.x * .6)) + spin;
    S.toad.rotation.x = Math.max(-.3, Math.min(.16, S.look.y * .22));

    const u = S.toad.userData;
    _v.dir.set(S.look.x * .55, -S.look.y * .5, 1).normalize();
    u.pupils.forEach((p, i) => {
      p.position.copy(u.eyes[i]).addScaledVector(_v.dir, .25);
      p.scale.setScalar(S.hover || S.mood > .5 ? 1.25 : 1);
    });
    // mí mắt: sụp khi buồn, mở to khi được rê chuột, chớp mắt mỗi vài giây
    let target = S.hover ? .2 : .62 - Math.max(0, Math.min(1, S.look.y)) * .3;
    target += (0 - target) * S.mood; // vui: mở to mắt
    if (t > S.blinkAt) { target = 1.75; if (t > S.blinkAt + .12) S.blinkAt = t + 2.5 + Math.random() * 3; }
    S.lid += (target - S.lid) * Math.min(1, dt * 18 || 1);
    u.lids.forEach(l => { l.rotation.x = S.lid; });
  }
  function renderOnce() { if (S && host && host.isConnected) step(0, 2.0); }
  function start() {
    running = true;
    if (!raf) { S.clock.getDelta(); raf = requestAnimationFrame(frame); }
  }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

  const ro = 'ResizeObserver' in window ? new ResizeObserver(resize) : null;
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => {
    onScreen = es[0].isIntersecting;
    if (onScreen && running && !raf) raf = requestAnimationFrame(frame);
  }) : null;

  function mountStage(el) {
    if (!webglOk()) return;
    loadThree().then(() => {
      if (!el.isConnected) return;
      if (!S) build();
      if (host && ro) ro.unobserve(host);
      if (host && io) io.unobserve(host);
      host = el;
      el.appendChild(S.renderer.domElement);
      el.closest('.stage3d').classList.add('gl');
      if (ro) ro.observe(el); else window.addEventListener('resize', resize);
      if (io) io.observe(el);
      resize();
      start();
      playIntro();
      idleTick();
    }).catch(err => console.warn('Không tải được three.js, bỏ qua hiệu ứng 3D', err));
  }

  // ---------- Chuột / con quay ----------
  window.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    pointer.cx = e.clientX; pointer.cy = e.clientY; pointer.gyro = false;
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });
  window.addEventListener('deviceorientation', e => {
    if (e.gamma == null) return;
    pointer.gyro = true;
    pointer.tx = Math.max(-1, Math.min(1, e.gamma / 30));
    pointer.ty = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
  }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && running && !raf) raf = requestAnimationFrame(frame); });

  // ---------- Thẻ nghiêng 3D ----------
  const TILT = '.card, .feat-big, .mb-panel, .trust-strip > div, .price-card';
  let tilted = null;
  const untilt = el => { el.style.transform = ''; el.classList.remove('tilting'); };
  if (canHover && !reduceMotion) {
    document.addEventListener('pointermove', e => {
      const el = e.target.closest ? e.target.closest(TILT) : null;
      if (tilted && tilted !== el) untilt(tilted);
      tilted = el;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      const max = el.classList.contains('mb-panel') ? 3 : el.classList.contains('feat-big') ? 4 : 9;
      el.classList.add('tilting');
      el.style.transform = `perspective(900px) rotateX(${((.5 - py) * max).toFixed(2)}deg) rotateY(${((px - .5) * max).toFixed(2)}deg) translateY(-4px)`;
      el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
      el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
    }, { passive: true });
    document.addEventListener('pointerleave', () => { if (tilted) untilt(tilted); tilted = null; });
  }

  // ---------- Hiện dần khi cuộn ----------
  const revealIO = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); revealIO.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' }) : null;
  function reveal(root) {
    if (!revealIO || reduceMotion) return;
    root.querySelectorAll('.mb-hero, .section, .trust-strip, .inline-ads').forEach((el, i) => {
      el.classList.add('reveal');
      el.style.setProperty('--rd', (Math.min(i, 3) * 60) + 'ms');
      revealIO.observe(el);
    });
  }

  // ---------- Cóc vui khi rê / bấm nút Mua – Bán ----------
  const MOOD_SEL = '.stage-cta .btn, .mb-panel .btn, .mb-mode, .qc, #header .btn.primary';
  let moodEl = null, moodTimer = 0;
  function setMood(on, kind) {
    if (!S) return;
    if (on) stopIntro();
    S.happy = on ? 1 : 0;
    const b = document.getElementById('toadBubble');
    if (!b) return;
    if (on) {
      clearTimeout(bubbleTimer);
      b.textContent = pick(MOOD_LINES[kind]);
      b.classList.remove('fam');
      b.classList.add('mood');
      if (b.hidden) { b.hidden = false; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }
    } else if (b.classList.contains('mood')) {
      b.hidden = true; b.classList.remove('mood');
    }
  }
  const moodKind = el => (el.matches('[data-go-buy], .btn.buy, .qc, .mb-buy .btn') ? 'buy' : 'sell');
  document.addEventListener('pointerover', e => {
    const el = e.target.closest ? e.target.closest(MOOD_SEL) : null;
    if (el === moodEl) return;
    moodEl = el;
    clearTimeout(moodTimer);
    if (el) setMood(true, moodKind(el));
    else moodTimer = setTimeout(() => setMood(false), 250);
  }, { passive: true });
  document.addEventListener('focusin', e => {
    const el = e.target.closest ? e.target.closest(MOOD_SEL) : null;
    if (el) setMood(true, moodKind(el));
  });
  document.addEventListener('focusout', e => { if (e.target.closest && e.target.closest(MOOD_SEL) && !moodEl) setMood(false); });
  // bấm (cả trên điện thoại): vui hẳn một lúc + kêu "ộp"
  document.addEventListener('click', e => {
    const el = e.target.closest ? e.target.closest(MOOD_SEL) : null;
    if (!el || !S) return;
    setMood(true, moodKind(el));
    if (window.cocSound) window.cocSound.croak();
    clearTimeout(moodTimer);
    moodTimer = setTimeout(() => { if (!moodEl || !canHover) setMood(false); }, 1800);
  });

  // Gọi sau mỗi lần app vẽ lại trang
  window.fx3d = {
    afterRender(path, samePath) {
      const app = document.getElementById('app');
      tilted = null;
      if (path === '/') {
        const el = document.getElementById('stageCanvas');
        if (el) mountStage(el);
      } else {
        stop();
      }
      if (!samePath && app) reveal(app);
    },
  };
})();
