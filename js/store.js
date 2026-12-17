/*
 * Lớp dữ liệu ReMarket – chạy trên Supabase.
 *
 * Cách hoạt động:
 *  - Khi mở web, tải tin đăng, hồ sơ người dùng và dữ liệu riêng của người đang đăng nhập vào bộ nhớ.
 *    Các hàm đọc (searchListings, getListing, notifications...) đọc từ bộ nhớ nên vẫn chạy đồng bộ như bản demo.
 *  - Thao tác cần kết quả từ máy chủ (đăng nhập, đăng ký, đăng tin, thanh toán) trả về Promise.
 *  - Thao tác nhỏ (đánh dấu đã bán, gia hạn, gửi tin nhắn...) cập nhật bộ nhớ ngay rồi gửi lên máy chủ;
 *    nếu máy chủ báo lỗi thì báo cho người dùng và tải lại dữ liệu.
 *  - Realtime: tin nhắn, thông báo và thay đổi tin đăng được đẩy về tức thì.
 *
 * Quy tắc nghiệp vụ quan trọng (hạn mức 2 tin miễn phí, thanh toán, kiểm duyệt, phân quyền)
 * nằm trong supabase/schema.sql, chạy trên máy chủ, người dùng không tự sửa được.
 */
window.api = (function () {
  const CFG = window.REMARKET_CONFIG;
  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  const H = 3600 * 1000;
  const D = 24 * H;
  const LISTING_DAYS = 30;
  const PENDING_KEY = 'remarket_pending_email';
  const VREAD_KEY = 'remarket_read_reminders';
  const BUCKET = 'listing-images';

  const ts = v => (v ? Date.parse(v) : 0);
  const empty = () => ({ users: [], listings: [], reports: [], conversations: [], notifications: [], payments: [] });
  let db = empty();
  let meId = null;
  let meEmail = '';
  let isReady = false;
  const changeListeners = [];
  const errorListeners = [];

  // ---------- Lỗi: đổi thông báo của máy chủ sang tiếng Việt dễ hiểu ----------
  function friendly(e) {
    const m = String((e && (e.message || e.error_description || e.msg)) || e || '');
    if (m.includes('|')) return m.split('|').slice(1).join('|');
    const map = [
      [/Invalid login credentials/i, 'Email hoặc mật khẩu không đúng.'],
      [/Email not confirmed/i, 'Email chưa được xác thực. Nhập mã đã gửi tới email của bạn.'],
      [/already registered|already been registered/i, 'Email này đã được đăng ký.'],
      [/Token has expired or is invalid|otp.*(expired|invalid)/i, 'Mã xác thực không đúng hoặc đã hết hạn.'],
      [/rate limit|For security purposes|too many/i, 'Bạn thao tác quá nhanh hoặc hệ thống gửi email đang quá tải. Thử lại sau ít phút.'],
      [/Password should be at least/i, 'Mật khẩu cần tối thiểu 6 ký tự.'],
      [/Failed to fetch|NetworkError|Load failed/i, 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'],
      [/JWT|not authenticated/i, 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.'],
    ];
    for (const [re, text] of map) if (re.test(m)) return text;
    return m || 'Có lỗi xảy ra, thử lại sau.';
  }
  function makeErr(e) {
    const raw = String((e && e.message) || e || '');
    const err = new Error(friendly(e));
    if (raw.startsWith('QUOTA|')) err.code = 'QUOTA';
    else if (raw.startsWith('VERIFY|') || /Email not confirmed/i.test(raw)) err.code = 'VERIFY';
    return err;
  }
  function fail(e) {
    console.error(e);
    const msg = friendly(e);
    errorListeners.forEach(f => f(msg));
    reload().catch(console.error);
  }
  const emit = kind => changeListeners.forEach(f => { try { f(kind); } catch (e) { console.error(e); } });
  async function q(promise) {
    const { data, error } = await promise;
    if (error) throw makeErr(error);
    return data;
  }
  const rpc = (name, args) => q(sb.rpc(name, args));
  // Gửi lên máy chủ ở nền, không chặn giao diện
  const bg = promise => { Promise.resolve(promise).then(r => { if (r && r.error) fail(r.error); }).catch(fail); };

  // ---------- Chuyển dữ liệu từ máy chủ sang dạng giao diện đang dùng ----------
  const toUser = (p, c) => ({
    id: p.id, name: p.name, school: p.school, area: p.area, cluster: p.cluster, bio: p.bio,
    role: p.role === 'admin' ? 'admin' : undefined, restricted: p.restricted, emailVerified: p.email_verified,
    postsUsed: p.posts_used, postCredits: p.post_credits, joinedAt: ts(p.joined_at),
    phone: c ? c.phone : '', showPhone: c ? c.show_phone : false,
  });
  const toListing = r => ({
    id: r.id, seller: r.seller, cluster: r.cluster, type: r.type, title: r.title, desc: r.descr, cat: r.cat,
    price: r.price, tradeFor: r.trade_for, condition: r.condition, usedTime: r.used_time, area: r.area,
    school: r.school, images: r.images || [], status: r.status, views: r.views, jitter: r.jitter,
    boostUntil: ts(r.boost_until), bumpedAt: ts(r.bumped_at), renewedAt: ts(r.renewed_at), soldAt: ts(r.sold_at),
    expiredAt: ts(r.expired_at), modNote: r.mod_note, createdAt: ts(r.created_at),
  });
  const toReport = r => ({
    id: r.id, listingId: r.listing_id, by: r.reporter, reason: r.reason, note: r.note, status: r.status,
    action: r.action, handledBy: r.handled_by, handledAt: ts(r.handled_at), modNote: r.mod_note, at: ts(r.at),
  });
  const toConv = r => ({
    id: r.id, listingId: r.listing_id, buyer: r.buyer, seller: r.seller, members: [r.buyer, r.seller],
    readBy: { [r.buyer]: ts(r.buyer_read_at), [r.seller]: ts(r.seller_read_at) }, reminded: r.reminded,
    createdAt: ts(r.created_at), messages: [],
  });
  const toMsg = r => ({ id: r.id, from: r.sender, text: r.text, at: ts(r.at) });
  const toNotif = r => ({ id: r.id, to: r.to_user, kind: r.kind, text: r.text, link: r.link, read: r.read, at: ts(r.at) });
  const toPay = r => ({
    id: r.id, user: r.user_id, kind: r.kind, amount: r.amount, method: r.method, listingId: r.listing_id,
    desc: r.descr, code: r.code, status: r.status, at: ts(r.at), confirmedAt: ts(r.confirmed_at),
    shop: r.shop, phone: r.phone, side: r.side, months: r.months,
  });

  // ---------- Tải dữ liệu ----------
  async function load() {
    const { data: { session } } = await sb.auth.getSession();
    meId = session ? session.user.id : null;
    meEmail = session ? session.user.email : '';
    const [profiles, listings] = await Promise.all([
      q(sb.from('profiles').select('*')),
      q(sb.from('listings').select('*').order('created_at', { ascending: false })),
    ]);
    let contacts = [], convs = [], notifs = [], pays = [], reports = [], msgs = [];
    if (meId) {
      [contacts, convs, notifs, pays, reports] = await Promise.all([
        q(sb.from('contacts').select('*')),
        q(sb.from('conversations').select('*')),
        q(sb.from('notifications').select('*').order('at', { ascending: false }).limit(200)),
        q(sb.from('payments').select('*').order('at', { ascending: false })),
        q(sb.from('reports').select('*').order('at', { ascending: false })),
      ]);
      if (convs.length) msgs = await q(sb.from('messages').select('*').in('conv_id', convs.map(c => c.id)).order('at'));
    }
    const cmap = Object.fromEntries(contacts.map(c => [c.user_id, c]));
    const d = empty();
    d.users = profiles.map(p => toUser(p, cmap[p.id]));
    d.listings = listings.map(toListing);
    d.conversations = convs.map(toConv);
    const byConv = Object.fromEntries(d.conversations.map(c => [c.id, c]));
    msgs.forEach(m => { const c = byConv[m.conv_id]; if (c) c.messages.push(toMsg(m)); });
    d.notifications = notifs.map(toNotif);
    d.payments = pays.map(toPay);
    d.reports = reports.map(toReport);
    db = d;
  }

  async function refreshMe() {
    if (!meId) return;
    const [p, c] = await Promise.all([
      q(sb.from('profiles').select('*').eq('id', meId).maybeSingle()),
      q(sb.from('contacts').select('*').eq('user_id', meId).maybeSingle()),
    ]);
    if (!p) return;
    const u = toUser(p, c);
    const i = db.users.findIndex(x => x.id === meId);
    if (i >= 0) db.users[i] = u; else db.users.push(u);
    emit('me');
  }

  let reloading = null;
  function reload() {
    if (!reloading) reloading = load().then(() => { subscribe(); emit('reload'); }).finally(() => { reloading = null; });
    return reloading;
  }

  // ---------- Realtime ----------
  let channel = null;
  function subscribe() {
    if (channel) sb.removeChannel(channel);
    channel = sb.channel('remarket-' + (meId || 'khach'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'listings' }, pl => {
        if (pl.eventType === 'DELETE') db.listings = db.listings.filter(l => l.id !== pl.old.id);
        else {
          const l = toListing(pl.new);
          const i = db.listings.findIndex(x => x.id === l.id);
          if (i >= 0) db.listings[i] = l; else db.listings.unshift(l);
        }
        emit('listings');
      });
    if (meId) {
      channel
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, pl => {
          const m = toMsg(pl.new);
          const c = db.conversations.find(x => x.id === pl.new.conv_id);
          if (!c) { reload(); return; }
          if (c.messages.some(x => x.id === m.id)) return;
          const tmp = c.messages.findIndex(x => x.tmp && x.from === m.from && x.text === m.text);
          if (tmp >= 0) c.messages[tmp] = m; else c.messages.push(m);
          emit('messages');
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, pl => {
          if (!pl.new || !pl.new.id) return;
          const n = toConv(pl.new);
          const c = db.conversations.find(x => x.id === n.id);
          if (c) { c.readBy = n.readBy; c.reminded = n.reminded; } else db.conversations.push(n);
          emit('messages');
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'to_user=eq.' + meId }, pl => {
          if (!db.notifications.some(n => n.id === pl.new.id)) db.notifications.unshift(toNotif(pl.new));
          emit('notifications');
          refreshMe().catch(console.error);
          if (pl.new.kind === 'pay' || pl.new.kind === 'report') reloadPrivate().catch(console.error);
        });
    }
    channel.subscribe();
  }
  async function reloadPrivate() {
    if (!meId) return;
    const [pays, reports] = await Promise.all([
      q(sb.from('payments').select('*').order('at', { ascending: false })),
      q(sb.from('reports').select('*').order('at', { ascending: false })),
    ]);
    db.payments = pays.map(toPay);
    db.reports = reports.map(toReport);
    emit('private');
  }

  sb.auth.onAuthStateChange((event, session) => {
    const id = session ? session.user.id : null;
    if (isReady && id !== meId) reload().catch(console.error);
  });

  const ready = load().then(() => { isReady = true; subscribe(); });

  // ---------- Tham chiếu tĩnh ----------
  const ref = {
    clusters: window.MOCK.clusters,
    categories: window.MOCK.categories,
    conditions: window.MOCK.conditions,
    advertisers: CFG.advertisers || [],   // chỉ hiện đối tác thật đã trả tiền, khai báo trong config.js
    listingDays: LISTING_DAYS,
    pricing: {
      freePosts: 2,
      extraPosts: { price: 5000, posts: 2 },
      bump: { price: 5000 },
      featured: { price: 10000, days: 3 },
      banner: { price: 300000, unit: 'tháng' },
    },
    bank: CFG.bank || {},
    cluster(id) { return this.clusters.find(c => c.id === id) || this.clusters[0]; },
    category(id) { return this.categories.find(c => c.id === id); },
    area(clusterId, areaId) {
      const c = this.cluster(clusterId);
      return c && c.areas.find(a => a.id === areaId);
    },
  };

  // ---------- Phiên đăng nhập ----------
  function getUser(id) { return db.users.find(u => u.id === id) || null; }
  function allUsers() { return db.users; }
  function currentUser() {
    if (!meId) return null;
    let u = getUser(meId);
    if (!u) {
      // Hồ sơ vừa được tạo trên máy chủ nhưng chưa tải về
      u = { id: meId, name: meEmail.split('@')[0], school: '', area: 'ktx-fpt', cluster: 'hoalac', bio: '', emailVerified: true, postsUsed: 0, postCredits: 0, joinedAt: Date.now() };
      db.users.push(u);
      refreshMe().catch(console.error);
    }
    u.email = meEmail;
    return u;
  }
  const isAdmin = u => !!(u && u.role === 'admin');
  const pendingEmail = () => localStorage.getItem(PENDING_KEY) || '';

  async function login(email, password) {
    email = String(email).trim().toLowerCase();
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      const err = makeErr(error);
      if (err.code === 'VERIFY') localStorage.setItem(PENDING_KEY, email);
      throw err;
    }
    localStorage.removeItem(PENDING_KEY);
    await reload();
    return currentUser();
  }

  function logout() {
    meId = null; meEmail = '';
    db.conversations = []; db.notifications = []; db.payments = []; db.reports = [];
    db.users.forEach(u => { if (!u.showPhone) u.phone = ''; });
    bg(sb.auth.signOut().then(() => reload()));
  }

  async function register({ name, email, password, school, area, terms }) {
    if (!terms) throw new Error('Bạn cần đồng ý điều khoản sử dụng trước khi tạo tài khoản.');
    if (!name || !email || !password) throw new Error('Vui lòng điền đủ họ tên, email và mật khẩu.');
    email = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Email không hợp lệ.');
    if (password.length < 6) throw new Error('Mật khẩu cần tối thiểu 6 ký tự.');
    const { data, error } = await sb.auth.signUp({
      email, password,
      options: { data: { name: name.trim(), school, area, terms_version: terms, terms_accepted_at: new Date().toISOString() }, emailRedirectTo: CFG.siteUrl },
    });
    if (error) throw makeErr(error);
    // Supabase trả về user không có identities khi email đã đăng ký từ trước
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error('Email này đã được đăng ký.');
    localStorage.setItem(PENDING_KEY, email);
    if (data.session) { localStorage.removeItem(PENDING_KEY); await reload(); }
    return data.user;
  }

  async function verifyEmail(code) {
    const email = pendingEmail() || meEmail;
    if (!email) throw new Error('Không tìm thấy email cần xác thực. Hãy đăng ký hoặc đăng nhập lại.');
    const token = String(code).trim();
    let { error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
    if (error) ({ error } = await sb.auth.verifyOtp({ email, token, type: 'signup' }));
    if (error) throw makeErr(error);
    localStorage.removeItem(PENDING_KEY);
    await reload();
    return currentUser();
  }

  async function resendCode() {
    const email = pendingEmail() || meEmail;
    if (!email) throw new Error('Không tìm thấy email cần xác thực.');
    const { error } = await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: CFG.siteUrl } });
    if (error) throw makeErr(error);
  }

  function updateProfile(patch) {
    const u = currentUser();
    if (!u) throw new Error('Chưa đăng nhập.');
    if (patch.phone && !/^0\d{9}$/.test(patch.phone.trim())) throw new Error('Số điện thoại không hợp lệ (10 số, bắt đầu bằng 0).');
    if (patch.name !== undefined && !String(patch.name).trim()) throw new Error('Nhập họ tên.');
    Object.assign(u, patch);
    bg((async () => {
      await q(sb.from('profiles').update({ name: u.name, bio: u.bio || '', school: u.school, area: u.area }).eq('id', u.id));
      await q(sb.from('contacts').upsert({ user_id: u.id, phone: u.phone || '', show_phone: !!u.showPhone }));
    })());
    return u;
  }

  function activeClusterId() { return 'hoalac'; }

  // ---------- Tin đăng ----------
  function distanceKm(l, fromUser) {
    const a = ref.area(l.cluster, l.area) || { x: 0, y: 0 };
    let o = { x: 0, y: 0 };
    if (fromUser) o = ref.area(fromUser.cluster, fromUser.area) || o;
    return Math.round((Math.hypot(a.x - o.x, a.y - o.y) + (l.jitter || 0)) * 10) / 10;
  }
  function isBoosted(l) { return l.boostUntil && l.boostUntil > Date.now(); }
  const freshAt = l => Math.max(l.createdAt, l.bumpedAt || 0);
  const refreshedAt = l => Math.max(l.createdAt, l.renewedAt || 0, l.bumpedAt || 0);
  const expiresAt = l => refreshedAt(l) + LISTING_DAYS * D;

  // Máy chủ ẩn tin hết hạn mỗi giờ; giữa hai lần đó giao diện tự coi tin quá hạn là đã ẩn
  function expireListings() {
    db.listings.forEach(l => {
      if (l.status === 'available' && expiresAt(l) < Date.now()) { l.status = 'expired'; l.expiredAt = Date.now(); }
    });
  }
  function decorate(l, me) {
    return Object.assign({}, l, { distance: distanceKm(l, me), boosted: isBoosted(l), expiresAt: expiresAt(l) });
  }

  function searchListings(f = {}) {
    expireListings();
    const me = currentUser();
    const q2 = (f.q || '').trim().toLowerCase();
    const statuses = f.statuses || ['available'];
    let rs = db.listings.filter(l => statuses.includes(l.status));
    if (q2) rs = rs.filter(l => (l.title + ' ' + l.desc + ' ' + (l.tradeFor || '')).toLowerCase().includes(q2));
    if (f.cat) rs = rs.filter(l => l.cat === f.cat);
    if (f.type) rs = rs.filter(l => l.type === f.type);
    else if (!f.includeFree) rs = rs.filter(l => l.type !== 'free');
    if (f.school) rs = rs.filter(l => l.school === f.school);
    if (f.area) rs = rs.filter(l => l.area === f.area);
    if (f.cond) rs = rs.filter(l => l.condition === f.cond);
    if (f.min) rs = rs.filter(l => l.type !== 'sell' || l.price >= Number(f.min));
    if (f.max) rs = rs.filter(l => l.type !== 'sell' || l.price <= Number(f.max));
    if (f.seller) rs = rs.filter(l => l.seller === f.seller);
    if (f.exclude) rs = rs.filter(l => l.id !== f.exclude);
    rs = rs.map(l => decorate(l, me));
    if (f.dist) rs = rs.filter(l => l.distance <= Number(f.dist));
    const score = l => {
      let s = 0;
      if (l.boosted) s += 100;
      if (me && l.area === me.area) s += 30;
      if (me && l.school === me.school) s += 15;
      s -= l.distance * 5;
      s -= (Date.now() - freshAt(l)) / D * 2;
      return s;
    };
    const cmp = {
      priority: (a, b) => score(b) - score(a),
      near: (a, b) => a.distance - b.distance,
      new: (a, b) => freshAt(b) - freshAt(a),
      priceAsc: (a, b) => a.price - b.price,
      priceDesc: (a, b) => b.price - a.price,
    }[f.sort || 'priority'] || ((a, b) => score(b) - score(a));
    rs.sort(cmp);
    return rs;
  }

  const viewed = new Set();
  function getListing(id, countView) {
    expireListings();
    const l = db.listings.find(x => x.id === id);
    if (!l) return null;
    if (countView && !viewed.has(id) && l.seller !== meId) {
      viewed.add(id);
      l.views = (l.views || 0) + 1;
      sb.rpc('add_view', { p_id: id }).then(() => {}, () => {});
    }
    return decorate(l, currentUser());
  }

  function raw(id) {
    const l = db.listings.find(x => x.id === id);
    if (!l) throw new Error('Không tìm thấy tin đăng.');
    return l;
  }
  function assertOwner(l) {
    const me = currentUser();
    if (!me || l.seller !== me.id) throw new Error('Bạn không có quyền với tin này.');
    return me;
  }
  function validate(data) {
    if (!data.title || data.title.trim().length < 5) throw new Error('Tiêu đề cần tối thiểu 5 ký tự.');
    if (!data.cat) throw new Error('Chọn danh mục.');
    if (!data.images || !data.images.length) throw new Error('Thêm ít nhất 1 ảnh thật của sản phẩm.');
    if (data.type === 'sell' && !(data.price > 0)) throw new Error('Nhập giá bán.');
    if (data.type === 'trade' && !data.tradeFor) throw new Error('Nhập món bạn muốn đổi lấy.');
    if (!data.condition) throw new Error('Chọn tình trạng.');
    if (!data.area) throw new Error('Chọn khu vực giao dịch.');
  }
  function assertCanPost(me) {
    if (!me) throw new Error('Bạn cần đăng nhập để đăng tin.');
    if (!me.emailVerified) { const e = new Error('Xác thực email trước khi đăng tin.'); e.code = 'VERIFY'; throw e; }
    if (me.restricted) throw new Error('Tài khoản đang bị hạn chế đăng tin do vi phạm quy định nhiều lần.');
  }

  // Ảnh: chuyển sang WebP rồi tải vào kho ảnh, mỗi người một thư mục riêng
  function toBlob(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0);
        c.toBlob(b => (b ? resolve(b) : reject(new Error('Không xử lý được ảnh.'))), 'image/webp', 0.8);
      };
      img.onerror = () => reject(new Error('Không đọc được ảnh.'));
      img.src = dataUrl;
    });
  }
  async function uploadImages(images) {
    const out = [];
    for (const s of images) {
      if (!String(s).startsWith('data:')) { out.push(s); continue; }
      const blob = await toBlob(s);
      const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
      const path = `${meId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || 'image/jpeg', cacheControl: '31536000' });
      if (error) throw makeErr(error);
      out.push(sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
    }
    return out;
  }
  function storagePath(url) {
    const k = '/storage/v1/object/public/' + BUCKET + '/';
    const i = String(url).indexOf(k);
    return i >= 0 ? decodeURIComponent(url.slice(i + k.length)) : null;
  }
  function removeImages(urls) {
    const paths = urls.map(storagePath).filter(p => p && p.startsWith(meId + '/'));
    if (paths.length) sb.storage.from(BUCKET).remove(paths).then(() => {}, () => {});
  }
  function upsertListing(row) {
    const l = toListing(row);
    const i = db.listings.findIndex(x => x.id === l.id);
    if (i >= 0) db.listings[i] = l; else db.listings.unshift(l);
    return l;
  }

  async function createListing(data) {
    const me = currentUser();
    assertCanPost(me);
    validate(data);
    if (data.type !== 'free') {
      const qt = quota();
      if (!qt.freeLeft && !qt.credits) {
        const err = new Error(`Bạn đã dùng hết ${ref.pricing.freePosts} tin miễn phí của tài khoản. Mua thêm ${ref.pricing.extraPosts.posts} tin chỉ ${ref.pricing.extraPosts.price.toLocaleString('vi-VN')}đ.`);
        err.code = 'QUOTA';
        throw err;
      }
    }
    const images = await uploadImages(data.images);
    const row = await rpc('create_listing', { p: Object.assign({}, data, { images }) });
    const l = upsertListing(row);
    await refreshMe().catch(console.error);
    return l;
  }

  async function updateListing(id, data) {
    const l = raw(id);
    assertOwner(l);
    if (l.status === 'removed') throw new Error('Tin đã bị gỡ do vi phạm, không thể sửa.');
    validate(Object.assign({}, l, data));
    const images = await uploadImages(data.images || l.images);
    const row = await rpc('update_listing', { p_id: id, p: Object.assign({}, l, data, { images }) });
    removeImages(l.images.filter(u => !images.includes(u)));
    return upsertListing(row);
  }

  function deleteListing(id) {
    const l = raw(id);
    assertOwner(l);
    db.listings = db.listings.filter(x => x.id !== id);
    bg(sb.from('listings').delete().eq('id', id).then(r => { if (!r.error) removeImages(l.images); return r; }));
  }

  function setStatus(id, action, apply) {
    const l = raw(id);
    assertOwner(l);
    apply(l);
    bg(rpc('set_listing_status', { p_id: id, p_action: action }).then(upsertListing));
  }
  const markSold = id => setStatus(id, 'sold', l => { l.status = 'sold'; l.soldAt = Date.now(); });
  const reopen = id => setStatus(id, 'reopen', l => { l.status = 'available'; l.renewedAt = Date.now(); l.soldAt = 0; });
  function renew(id) {
    const l = raw(id);
    if (l.status !== 'available' && l.status !== 'expired') throw new Error('Tin này không gia hạn được.');
    setStatus(id, 'renew', x => { x.status = 'available'; x.renewedAt = Date.now(); x.expiredAt = 0; });
  }

  function quota() {
    const me = currentUser();
    if (!me) return { used: 0, freeLeft: 0, credits: 0 };
    const used = me.postsUsed || 0;
    return { used, freeLeft: Math.max(0, ref.pricing.freePosts - used), credits: me.postCredits || 0 };
  }

  /*
   * Thanh toán: tạo yêu cầu "chờ xác nhận" kèm mã chuyển khoản. Quản trị viên xác nhận khi nhận được tiền,
   * máy chủ mới cộng lượt đăng / đẩy tin / bật tin ưu tiên. kind: 'posts' | 'bump' | 'featured' | 'banner'
   */
  async function pay(kind, opts) {
    if (!currentUser()) throw new Error('Bạn cần đăng nhập.');
    opts = opts || {};
    const row = await rpc('request_payment', {
      p_kind: kind, p_listing: opts.listingId || null,
      p_opts: { months: opts.months, side: opts.side, shop: opts.shop, phone: opts.phone },
    });
    const p = toPay(row);
    db.payments.unshift(p);
    emit('private');
    return p;
  }
  function myPayments() {
    const me = currentUser();
    return me ? db.payments.filter(p => p.user === me.id).sort((a, b) => b.at - a.at) : [];
  }
  function adminPayments() {
    assertAdmin();
    return db.payments.slice().sort((a, b) => (a.status === 'pending') === (b.status === 'pending') ? b.at - a.at : (a.status === 'pending' ? -1 : 1))
      .map(p => Object.assign({}, p, { payer: getUser(p.user), listing: db.listings.find(l => l.id === p.listingId) || null }));
  }
  async function confirmPayment(id, ok) {
    assertAdmin();
    await rpc('confirm_payment', { p_id: id, p_ok: !!ok });
    const p = db.payments.find(x => x.id === id);
    if (p) { p.status = ok ? 'confirmed' : 'rejected'; p.confirmedAt = Date.now(); }
    await reload();
  }

  function featuredListings() {
    return searchListings({ sort: 'priority' }).filter(l => l.boosted);
  }

  // ---------- Thông báo ----------
  // Nhắc "sắp hết hạn" được tính ngay trên máy người dùng, trạng thái đã đọc lưu trong trình duyệt
  function readReminders() { try { return new Set(JSON.parse(localStorage.getItem(VREAD_KEY) || '[]')); } catch (e) { return new Set(); } }
  function saveReminders(set) { try { localStorage.setItem(VREAD_KEY, JSON.stringify([...set].slice(-300))); } catch (e) { /* bỏ qua */ } }
  function reminders(me) {
    const read = readReminders();
    const out = [];
    db.listings.forEach(l => {
      if (l.seller !== me.id) return;
      if (isBoosted(l) && l.boostUntil - Date.now() < D) {
        const id = 'v-exp-' + l.id + '-' + l.boostUntil;
        out.push({ id, to: me.id, kind: 'system', text: `Tin ưu tiên “${l.title}” sắp hết hạn. Gia hạn ${ref.pricing.featured.price.toLocaleString('vi-VN')}đ/${ref.pricing.featured.days} ngày để giữ vị trí.`, link: '#/item/' + l.id, at: l.boostUntil - D, read: read.has(id) });
      }
      if (l.status === 'available' && expiresAt(l) - Date.now() < 3 * D) {
        const id = 'v-soon-' + l.id + '-' + refreshedAt(l);
        out.push({ id, to: me.id, kind: 'status', text: `Tin “${l.title}” sẽ tự ẩn sau ít ngày nữa. Gia hạn miễn phí nếu món đồ vẫn còn, hoặc đánh dấu đã bán.`, link: '#/me', at: expiresAt(l) - 3 * D, read: read.has(id) });
      }
    });
    return out;
  }
  function notifications() {
    const me = currentUser();
    if (!me) return [];
    expireListings();
    return db.notifications.filter(n => n.to === me.id).concat(reminders(me)).sort((a, b) => b.at - a.at);
  }
  function unreadNotifications() { return notifications().filter(n => !n.read).length; }
  function markNotificationsRead(id) {
    const me = currentUser();
    if (!me) return;
    const list = notifications().filter(n => !n.read && (!id || n.id === id));
    if (!list.length) return;
    const read = readReminders();
    list.forEach(n => {
      if (String(n.id).startsWith('v-')) read.add(n.id);
      else { const x = db.notifications.find(y => y.id === n.id); if (x) x.read = true; }
    });
    saveReminders(read);
    const ids = list.filter(n => !String(n.id).startsWith('v-')).map(n => n.id);
    if (ids.length) bg(sb.from('notifications').update({ read: true }).in('id', ids));
  }

  // ---------- Báo cáo & kiểm duyệt ----------
  function report(id, reason, note) {
    const me = currentUser();
    if (!me) throw new Error('Đăng nhập để gửi báo cáo.');
    raw(id);
    db.reports.unshift({ id: 'tmp-' + Date.now(), listingId: id, by: me.id, reason, note: (note || '').trim(), at: Date.now(), status: 'open' });
    bg(sb.from('reports').insert({ listing_id: id, reporter: me.id, reason, note: (note || '').trim() }).then(r => { if (!r.error) reloadPrivate(); return r; }));
  }
  function assertAdmin() {
    if (!isAdmin(currentUser())) throw new Error('Chỉ quản trị viên mới thực hiện được thao tác này.');
    return currentUser();
  }
  function adminReports() {
    assertAdmin();
    expireListings();
    return db.reports.slice().sort((a, b) => (a.status === 'open') === (b.status === 'open') ? b.at - a.at : (a.status === 'open' ? -1 : 1))
      .map(r => Object.assign({}, r, { listing: db.listings.find(l => l.id === r.listingId) || null, reporter: getUser(r.by) }));
  }
  function violationCount(userId) {
    return db.reports.filter(r => r.status === 'resolved' && r.action !== 'dismiss' && (db.listings.find(l => l.id === r.listingId) || {}).seller === userId).length;
  }
  function moderate(reportId, action, modNote, restrict) {
    const admin = assertAdmin();
    const r = db.reports.find(x => x.id === reportId);
    if (!r) throw new Error('Không tìm thấy báo cáo.');
    const l = db.listings.find(x => x.id === r.listingId);
    const note = (modNote || '').trim();
    db.reports.filter(x => x.listingId === r.listingId && x.status === 'open')
      .forEach(x => Object.assign(x, { status: 'resolved', action, handledBy: admin.id, handledAt: Date.now(), modNote: note }));
    if (l && action !== 'dismiss') {
      l.status = action === 'remove' ? 'removed' : 'hidden';
      l.modNote = note || (action === 'remove' ? 'Vi phạm quy định cộng đồng.' : 'Thông tin chưa đúng quy định, cần chỉnh sửa.');
    }
    if (l && restrict) { const s = getUser(l.seller); if (s) s.restricted = true; }
    bg(rpc('moderate', { p_report: reportId, p_action: action, p_note: note, p_restrict: !!restrict }).then(() => reloadPrivate()));
  }
  function restoreListing(id) {
    assertAdmin();
    const l = raw(id);
    l.status = 'available'; l.modNote = ''; l.renewedAt = Date.now();
    bg(rpc('restore_listing', { p_id: id }));
  }
  function setRestricted(userId, value) {
    assertAdmin();
    const u = getUser(userId);
    if (!u) throw new Error('Không tìm thấy người dùng.');
    u.restricted = !!value;
    bg(rpc('set_restricted', { p_user: userId, p_value: !!value }));
  }
  function moderatedListings() {
    assertAdmin();
    return db.listings.filter(l => l.status === 'hidden' || l.status === 'removed').map(l => decorate(l, null));
  }
  function adminStats() {
    assertAdmin();
    const done = db.reports.filter(r => r.status === 'resolved' && r.handledAt);
    const within = done.filter(r => r.handledAt - r.at <= D).length;
    const avgH = done.length ? done.reduce((s, r) => s + (r.handledAt - r.at), 0) / done.length / H : 0;
    return {
      open: db.reports.filter(r => r.status === 'open').length,
      resolved: done.length,
      within24: done.length ? Math.round(within / done.length * 100) : 100,
      avgHours: Math.round(avgH * 10) / 10,
      activeListings: db.listings.filter(l => l.status === 'available').length,
      restricted: db.users.filter(u => u.restricted).length,
      pendingPayments: db.payments.filter(p => p.status === 'pending').length,
    };
  }

  // ---------- Tin nhắn ----------
  function lastAt(c) { return c.messages.length ? c.messages[c.messages.length - 1].at : c.createdAt || 0; }
  function conversations() {
    const me = currentUser();
    if (!me) return [];
    return db.conversations.filter(c => c.members.includes(me.id)).sort((a, b) => lastAt(b) - lastAt(a));
  }
  function getConversation(id) { return db.conversations.find(c => c.id === id) || null; }
  function unreadCount(c) {
    const me = currentUser();
    if (!me) return 0;
    const seen = (c.readBy && c.readBy[me.id]) || 0;
    return c.messages.filter(m => m.from !== me.id && m.at > seen).length;
  }
  function totalUnread() { return conversations().reduce((s, c) => s + unreadCount(c), 0); }
  function markRead(id) {
    const me = currentUser();
    const c = getConversation(id);
    if (!me || !c || !unreadCount(c)) return;
    c.readBy = c.readBy || {};
    c.readBy[me.id] = Date.now();
    bg(Promise.resolve(c.ready).then(() => rpc('mark_conv_read', { p_conv: id })));
  }
  function startConversation(listingId) {
    const me = currentUser();
    if (!me) throw new Error('Bạn cần đăng nhập để nhắn tin.');
    const l = raw(listingId);
    if (l.seller === me.id) throw new Error('Đây là tin của bạn.');
    let c = db.conversations.find(x => x.listingId === listingId && x.buyer === me.id);
    if (!c) {
      const id = crypto.randomUUID();
      c = { id, listingId, buyer: me.id, seller: l.seller, members: [me.id, l.seller], readBy: { [me.id]: Date.now() }, messages: [], createdAt: Date.now() };
      db.conversations.push(c);
      c.ready = rpc('start_conversation', { p_listing: listingId, p_id: id }).then(row => {
        if (row.id !== id) reload();
      });
      c.ready.catch(fail);
    }
    return c;
  }
  function sendMessage(convId, text) {
    const me = currentUser();
    const c = getConversation(convId);
    text = String(text || '').trim();
    if (!me || !c || !text) return;
    const tmp = { id: 'tmp-' + Date.now(), from: me.id, text, at: Date.now(), tmp: true };
    c.messages.push(tmp);
    c.readBy[me.id] = Date.now();
    bg(Promise.resolve(c.ready).then(async () => {
      const row = await q(sb.from('messages').insert({ conv_id: convId, sender: me.id, text }).select().single());
      const i = c.messages.indexOf(tmp);
      if (i >= 0 && !c.messages.some(m => m.id === row.id)) c.messages[i] = toMsg(row);
      else if (i >= 0) c.messages.splice(i, 1);
    }));
  }

  function stats() {
    expireListings();
    const ls = db.listings;
    return {
      active: ls.filter(l => l.status === 'available').length,
      free: ls.filter(l => l.type === 'free' && l.status === 'available').length,
      users: db.users.filter(u => !isAdmin(u)).length,
      done: ls.filter(l => l.status === 'sold').length,
    };
  }

  return {
    ready, isReady: () => isReady, onChange: f => changeListeners.push(f), onError: f => errorListeners.push(f),
    ref, currentUser, isAdmin, login, logout, register, verifyEmail, resendCode, pendingEmail, updateProfile,
    activeClusterId, getUser, allUsers,
    searchListings, getListing, createListing, updateListing, deleteListing, featuredListings,
    markSold, reopen, renew, report, quota, pay, myPayments, adminPayments, confirmPayment,
    notifications, unreadNotifications, markNotificationsRead,
    adminReports, moderate, restoreListing, setRestricted, moderatedListings, adminStats, violationCount,
    conversations, getConversation, unreadCount, totalUnread, markRead, startConversation, sendMessage,
    stats,
  };
})();
