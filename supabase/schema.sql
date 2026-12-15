-- =====================================================================
-- ReMarket – cơ sở dữ liệu trên Supabase
-- Chạy toàn bộ file này một lần trong Supabase → SQL Editor → New query.
-- Chạy lại được nhiều lần: bảng đã có thì giữ nguyên, hàm và policy được tạo lại.
-- =====================================================================

-- ---------- Bảng ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  school text not null default '',
  area text not null default 'ktx-fpt',
  cluster text not null default 'hoalac',
  bio text not null default '',
  role text not null default 'user' check (role in ('user', 'admin')),
  restricted boolean not null default false,
  email_verified boolean not null default false,
  posts_used int not null default 0,
  post_credits int not null default 0,
  joined_at timestamptz not null default now()
);

-- Số điện thoại tách riêng để chỉ hiện khi người dùng chọn hiển thị
create table if not exists public.contacts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  phone text not null default '',
  show_phone boolean not null default false
);

create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  seller uuid not null references public.profiles(id) on delete cascade,
  cluster text not null default 'hoalac',
  type text not null check (type in ('sell', 'trade', 'free')),
  title text not null check (char_length(title) between 5 and 120),
  descr text not null default '' check (char_length(descr) <= 3000),
  cat text not null,
  price int not null default 0 check (price >= 0 and price <= 500000000),
  trade_for text not null default '',
  condition text not null,
  used_time text not null default '',
  area text not null,
  school text not null default '',
  images text[] not null default '{}',
  status text not null default 'available' check (status in ('available', 'sold', 'expired', 'hidden', 'removed')),
  views int not null default 0,
  jitter real not null default (random() * 0.4),
  boost_until timestamptz,
  bumped_at timestamptz,
  renewed_at timestamptz,
  sold_at timestamptz,
  expired_at timestamptz,
  mod_note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists listings_status_idx on public.listings(status);
create index if not exists listings_seller_idx on public.listings(seller);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings(id) on delete cascade,
  reporter uuid references public.profiles(id) on delete set null default auth.uid(),
  reason text not null check (char_length(reason) <= 200),
  note text not null default '' check (char_length(note) <= 1000),
  status text not null default 'open' check (status in ('open', 'resolved')),
  action text,
  handled_by uuid references public.profiles(id) on delete set null,
  handled_at timestamptz,
  mod_note text not null default '',
  at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings(id) on delete set null,
  buyer uuid not null references public.profiles(id) on delete cascade,
  seller uuid not null references public.profiles(id) on delete cascade,
  buyer_read_at timestamptz not null default now(),
  seller_read_at timestamptz not null default 'epoch',
  reminded boolean not null default false,
  created_at timestamptz not null default now(),
  unique (listing_id, buyer)
);

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  conv_id uuid not null references public.conversations(id) on delete cascade,
  sender uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  text text not null check (char_length(text) between 1 and 2000),
  at timestamptz not null default now()
);
create index if not exists messages_conv_idx on public.messages(conv_id, at);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  to_user uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'system',
  text text not null,
  link text not null default '',
  read boolean not null default false,
  at timestamptz not null default now()
);
create index if not exists notifications_to_idx on public.notifications(to_user, at desc);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('posts', 'bump', 'featured', 'banner')),
  amount int not null,
  method text not null default 'Chuyển khoản',
  listing_id uuid references public.listings(id) on delete set null,
  descr text not null default '',
  code text not null,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  shop text not null default '',
  phone text not null default '',
  side text not null default '',
  months int not null default 0,
  at timestamptz not null default now(),
  confirmed_at timestamptz
);

-- ---------- Hàm tiện ích ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin')
$$;

create or replace function public.notify(p_to uuid, p_kind text, p_text text, p_link text default '')
returns void language sql security definer set search_path = public as $$
  insert into notifications (to_user, kind, text, link) values (p_to, p_kind, p_text, coalesce(p_link, ''))
$$;

create or replace function public.notify_admins(p_kind text, p_text text, p_link text default '')
returns void language sql security definer set search_path = public as $$
  insert into notifications (to_user, kind, text, link)
  select id, p_kind, p_text, coalesce(p_link, '') from profiles where role = 'admin'
$$;

create or replace function public.vnd(n int) returns text language sql immutable as $$
  select replace(to_char(n, 'FM999G999G999'), ',', '.') || 'đ'
$$;

-- ---------- Tài khoản: tự tạo hồ sơ khi đăng ký, đánh dấu đã xác thực email ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, name, school, area, email_verified)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)), 80),
    left(coalesce(new.raw_user_meta_data->>'school', ''), 80),
    left(coalesce(new.raw_user_meta_data->>'area', 'ktx-fpt'), 40),
    new.email_confirmed_at is not null
  ) on conflict (id) do nothing;
  insert into contacts (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_email_confirmed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email_confirmed_at is not null and old.email_confirmed_at is null then
    update profiles set email_verified = true where id = new.id;
    perform notify(new.id, 'system', 'Chào mừng bạn đến ReMarket! Tài khoản của bạn có 2 tin bán / trao đổi miễn phí; tin cho tặng luôn miễn phí và không tính vào hạn mức.', '#/pricing');
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_confirmed on auth.users;
create trigger on_auth_user_confirmed after update of email_confirmed_at on auth.users
  for each row execute function public.handle_email_confirmed();

-- ---------- Tin đăng ----------
create or replace function public.check_listing(p jsonb) returns void language plpgsql as $$
declare t text := p->>'type'; img text;
begin
  if t not in ('sell', 'trade', 'free') then raise exception 'Loại tin không hợp lệ.'; end if;
  if char_length(trim(coalesce(p->>'title', ''))) < 5 then raise exception 'Tiêu đề cần tối thiểu 5 ký tự.'; end if;
  if coalesce(p->>'cat', '') = '' then raise exception 'Chọn danh mục.'; end if;
  if jsonb_array_length(coalesce(p->'images', '[]')) = 0 then raise exception 'Thêm ít nhất 1 ảnh thật của sản phẩm.'; end if;
  if jsonb_array_length(p->'images') > 6 then raise exception 'Tối đa 6 ảnh mỗi tin.'; end if;
  for img in select jsonb_array_elements_text(p->'images') loop
    if img not like '%/storage/v1/object/public/listing-images/%' then raise exception 'Ảnh phải được tải lên từ máy của bạn.'; end if;
  end loop;
  if t = 'sell' and coalesce((p->>'price')::int, 0) <= 0 then raise exception 'Nhập giá bán.'; end if;
  if t = 'trade' and coalesce(p->>'tradeFor', '') = '' then raise exception 'Nhập món bạn muốn đổi lấy.'; end if;
  if coalesce(p->>'condition', '') = '' then raise exception 'Chọn tình trạng.'; end if;
  if coalesce(p->>'area', '') = '' then raise exception 'Chọn khu vực giao dịch.'; end if;
end $$;

create or replace function public.create_listing(p jsonb) returns public.listings
language plpgsql security definer set search_path = public as $$
declare me profiles; l listings; t text := p->>'type';
begin
  select * into me from profiles where id = auth.uid() for update;
  if me.id is null then raise exception 'Bạn cần đăng nhập để đăng tin.'; end if;
  if not me.email_verified then raise exception 'VERIFY|Xác thực email trước khi đăng tin.'; end if;
  if me.restricted then raise exception 'Tài khoản đang bị hạn chế đăng tin do vi phạm quy định nhiều lần.'; end if;
  perform check_listing(p);
  if t <> 'free' then
    if me.posts_used < 2 then update profiles set posts_used = posts_used + 1 where id = me.id;
    elsif me.post_credits > 0 then update profiles set post_credits = post_credits - 1 where id = me.id;
    else raise exception 'QUOTA|Bạn đã dùng hết 2 tin miễn phí của tài khoản. Mua thêm 2 tin chỉ 5.000đ.';
    end if;
  end if;
  insert into listings (seller, type, title, descr, cat, price, trade_for, condition, used_time, area, school, images)
  values (me.id, t, trim(p->>'title'), left(coalesce(p->>'desc', ''), 3000), p->>'cat',
          case when t = 'free' then 0 else coalesce((p->>'price')::int, 0) end,
          case when t = 'trade' then coalesce(p->>'tradeFor', '') else '' end,
          p->>'condition', left(coalesce(p->>'usedTime', ''), 60), p->>'area', left(coalesce(p->>'school', ''), 80),
          array(select jsonb_array_elements_text(p->'images')))
  returning * into l;
  return l;
end $$;

create or replace function public.update_listing(p_id uuid, p jsonb) returns public.listings
language plpgsql security definer set search_path = public as $$
declare l listings; t text := p->>'type'; was_hidden boolean;
begin
  select * into l from listings where id = p_id for update;
  if l.id is null then raise exception 'Không tìm thấy tin đăng.'; end if;
  if l.seller <> auth.uid() then raise exception 'Bạn không có quyền với tin này.'; end if;
  if l.status = 'removed' then raise exception 'Tin đã bị gỡ do vi phạm, không thể sửa.'; end if;
  was_hidden := l.status = 'hidden';
  if (t = 'free') <> (l.type = 'free') then raise exception 'Không đổi được giữa tin cho tặng và tin bán / trao đổi. Hãy đăng tin mới.'; end if;
  perform check_listing(p);
  update listings set
    type = t, title = trim(p->>'title'), descr = left(coalesce(p->>'desc', ''), 3000), cat = p->>'cat',
    price = case when t = 'free' then 0 else coalesce((p->>'price')::int, 0) end,
    trade_for = case when t = 'trade' then coalesce(p->>'tradeFor', '') else '' end,
    condition = p->>'condition', used_time = left(coalesce(p->>'usedTime', ''), 60), area = p->>'area',
    school = left(coalesce(p->>'school', ''), 80), images = array(select jsonb_array_elements_text(p->'images')),
    status = case when status = 'hidden' then 'available' else status end,
    renewed_at = case when status = 'hidden' then now() else renewed_at end
  where id = p_id returning * into l;
  if was_hidden then
    perform notify_admins('report', 'Tin “' || l.title || '” đã được người bán chỉnh sửa và hiển thị lại.', '#/admin');
  end if;
  return l;
end $$;

-- action: sold | reopen | renew
create or replace function public.set_listing_status(p_id uuid, p_action text) returns public.listings
language plpgsql security definer set search_path = public as $$
declare l listings;
begin
  select * into l from listings where id = p_id for update;
  if l.id is null then raise exception 'Không tìm thấy tin đăng.'; end if;
  if l.seller <> auth.uid() then raise exception 'Bạn không có quyền với tin này.'; end if;
  if p_action = 'sold' and l.status in ('available', 'expired') then
    update listings set status = 'sold', sold_at = now() where id = p_id returning * into l;
  elsif p_action = 'reopen' and l.status = 'sold' then
    update listings set status = 'available', renewed_at = now(), sold_at = null where id = p_id returning * into l;
  elsif p_action = 'renew' and l.status in ('available', 'expired') then
    update listings set status = 'available', renewed_at = now(), expired_at = null where id = p_id returning * into l;
  else
    raise exception 'Tin này không đổi trạng thái được.';
  end if;
  return l;
end $$;

create or replace function public.add_view(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update listings set views = views + 1 where id = p_id and status = 'available'
$$;

-- Tin quá 30 ngày không cập nhật thì tự ẩn (chạy định kỳ bằng pg_cron, xem cuối file)
create or replace function public.expire_listings() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in
    update listings set status = 'expired', expired_at = now()
    where status = 'available' and greatest(created_at, coalesce(renewed_at, created_at), coalesce(bumped_at, created_at)) < now() - interval '30 days'
    returning id, seller, title
  loop
    perform notify(r.seller, 'status', 'Tin “' || r.title || '” đã tự ẩn vì 30 ngày chưa cập nhật. Gia hạn miễn phí nếu món đồ vẫn còn.', '#/me');
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- Báo cáo & kiểm duyệt ----------
create or replace function public.on_report_created() returns trigger
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  select title into t from listings where id = new.listing_id;
  perform notify(new.reporter, 'report', 'Đã nhận báo cáo “' || new.reason || '”. Đội kiểm duyệt sẽ xử lý trong vòng 24 giờ.', '#/item/' || new.listing_id);
  perform notify_admins('report', 'Báo cáo mới: “' || coalesce(t, 'tin đăng') || '” – ' || new.reason || '.', '#/admin');
  return new;
end $$;
drop trigger if exists report_created on public.reports;
create trigger report_created after insert on public.reports for each row execute function public.on_report_created();

-- action: edit (ẩn, yêu cầu sửa) | remove (gỡ) | dismiss (không vi phạm)
create or replace function public.moderate(p_report uuid, p_action text, p_note text, p_restrict boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r reports; l listings; note text := trim(coalesce(p_note, '')); x record;
begin
  if not is_admin() then raise exception 'Chỉ quản trị viên mới thực hiện được thao tác này.'; end if;
  if p_action not in ('edit', 'remove', 'dismiss') then raise exception 'Thao tác không hợp lệ.'; end if;
  select * into r from reports where id = p_report;
  if r.id is null then raise exception 'Không tìm thấy báo cáo.'; end if;
  select * into l from listings where id = r.listing_id;
  for x in update reports set status = 'resolved', action = p_action, handled_by = auth.uid(), handled_at = now(), mod_note = note
    where listing_id = r.listing_id and status = 'open' returning reporter loop
    if x.reporter is not null then
      perform notify(x.reporter, 'report', case when p_action = 'dismiss'
        then 'Báo cáo về “' || coalesce(l.title, 'tin đăng') || '” đã được kiểm tra: chưa phát hiện vi phạm.'
        else 'Cảm ơn bạn! Tin “' || coalesce(l.title, '') || '” đã được ' || case when p_action = 'remove' then 'gỡ' else 'ẩn để người bán chỉnh sửa' end || '.' end, '#/notifications');
    end if;
  end loop;
  if l.id is not null and p_action <> 'dismiss' then
    if note = '' then note := case when p_action = 'remove' then 'Vi phạm quy định cộng đồng.' else 'Thông tin chưa đúng quy định, cần chỉnh sửa.' end; end if;
    update listings set status = case when p_action = 'remove' then 'removed' else 'hidden' end, mod_note = note where id = l.id;
    perform notify(l.seller, 'report', case when p_action = 'remove'
      then 'Tin “' || l.title || '” đã bị gỡ: ' || note
      else 'Tin “' || l.title || '” đang bị ẩn: ' || note || ' Sửa tin để hiển thị lại.' end, '#/me');
  end if;
  if l.id is not null and p_restrict then
    update profiles set restricted = true where id = l.seller;
    perform notify(l.seller, 'report', 'Tài khoản của bạn bị hạn chế đăng tin do vi phạm quy định nhiều lần.', '#/me');
  end if;
end $$;

create or replace function public.restore_listing(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l listings;
begin
  if not is_admin() then raise exception 'Chỉ quản trị viên mới thực hiện được thao tác này.'; end if;
  update listings set status = 'available', mod_note = '', renewed_at = now() where id = p_id returning * into l;
  if l.id is not null then perform notify(l.seller, 'report', 'Tin “' || l.title || '” đã được khôi phục hiển thị.', '#/item/' || l.id); end if;
end $$;

create or replace function public.set_restricted(p_user uuid, p_value boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Chỉ quản trị viên mới thực hiện được thao tác này.'; end if;
  update profiles set restricted = p_value where id = p_user;
  perform notify(p_user, 'report', case when p_value then 'Tài khoản của bạn bị hạn chế đăng tin do vi phạm quy định.' else 'Tài khoản của bạn đã được mở lại quyền đăng tin.' end, '#/me');
end $$;

-- ---------- Thanh toán: tạo yêu cầu chờ xác nhận, quản trị viên xác nhận khi nhận được chuyển khoản ----------
create or replace function public.request_payment(p_kind text, p_listing uuid, p_opts jsonb) returns public.payments
language plpgsql security definer set search_path = public as $$
declare l listings; p payments; amt int; d text; m int := 0;
begin
  if auth.uid() is null then raise exception 'Bạn cần đăng nhập.'; end if;
  if p_kind in ('bump', 'featured') then
    select * into l from listings where id = p_listing;
    if l.id is null or l.seller <> auth.uid() then raise exception 'Bạn không có quyền với tin này.'; end if;
    if l.type = 'free' then raise exception 'Tin cho tặng không cần mua dịch vụ hiển thị.'; end if;
  end if;
  if p_kind = 'posts' then amt := 5000; d := 'Mua thêm 2 tin đăng';
  elsif p_kind = 'bump' then amt := 5000; d := 'Đẩy tin lên đầu mục Mới đăng';
  elsif p_kind = 'featured' then amt := 10000; d := 'Tin ưu tiên 3 ngày';
  elsif p_kind = 'banner' then
    m := greatest(1, least(3, coalesce((p_opts->>'months')::int, 1)));
    amt := 300000 * m;
    d := 'Banner đối tác ' || case when p_opts->>'side' = 'right' then 'bên phải' else 'bên trái' end || ' ' || m || ' tháng'
         || case when coalesce(p_opts->>'shop', '') <> '' then ' – ' || left(p_opts->>'shop', 80) else '' end;
  else raise exception 'Gói không hợp lệ.';
  end if;
  insert into payments (user_id, kind, amount, listing_id, descr, code, shop, phone, side, months)
  values (auth.uid(), p_kind, amt, l.id, d, 'RM' || lpad((floor(random() * 1000000))::int::text, 6, '0'),
          left(coalesce(p_opts->>'shop', ''), 80), left(coalesce(p_opts->>'phone', ''), 20), coalesce(p_opts->>'side', ''), m)
  returning * into p;
  perform notify_admins('pay', 'Yêu cầu thanh toán mới ' || vnd(amt) || ' – ' || d || ' (mã ' || p.code || ').', '#/admin?tab=payments');
  return p;
end $$;

create or replace function public.confirm_payment(p_id uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare p payments; l listings;
begin
  if not is_admin() then raise exception 'Chỉ quản trị viên mới thực hiện được thao tác này.'; end if;
  select * into p from payments where id = p_id for update;
  if p.id is null or p.status <> 'pending' then raise exception 'Yêu cầu này đã được xử lý.'; end if;
  if not p_ok then
    update payments set status = 'rejected', confirmed_at = now() where id = p_id;
    perform notify(p.user_id, 'pay', 'Chưa nhận được chuyển khoản ' || vnd(p.amount) || ' (mã ' || p.code || '). Liên hệ ReMarket nếu bạn đã chuyển.', '#/me?tab=payments');
    return;
  end if;
  if p.kind = 'posts' then update profiles set post_credits = post_credits + 2 where id = p.user_id;
  elsif p.kind = 'bump' then update listings set bumped_at = now() where id = p.listing_id returning * into l;
  elsif p.kind = 'featured' then update listings set boost_until = greatest(now(), coalesce(boost_until, now())) + interval '3 days' where id = p.listing_id returning * into l;
  end if;
  update payments set status = 'confirmed', confirmed_at = now() where id = p_id;
  perform notify(p.user_id, 'pay', 'Đã xác nhận chuyển khoản ' || vnd(p.amount) || ' – ' || p.descr || case when l.id is not null then ' cho “' || l.title || '”' else '' end || '.',
                 case when l.id is not null then '#/item/' || l.id else '#/me?tab=payments' end);
end $$;

-- ---------- Tin nhắn ----------
create or replace function public.start_conversation(p_listing uuid, p_id uuid) returns public.conversations
language plpgsql security definer set search_path = public as $$
declare l listings; c conversations;
begin
  if auth.uid() is null then raise exception 'Bạn cần đăng nhập để nhắn tin.'; end if;
  select * into l from listings where id = p_listing;
  if l.id is null then raise exception 'Không tìm thấy tin đăng.'; end if;
  if l.seller = auth.uid() then raise exception 'Đây là tin của bạn.'; end if;
  select * into c from conversations where listing_id = p_listing and buyer = auth.uid();
  if c.id is null then
    insert into conversations (id, listing_id, buyer, seller) values (coalesce(p_id, gen_random_uuid()), p_listing, auth.uid(), l.seller)
    returning * into c;
  end if;
  return c;
end $$;

create or replace function public.mark_conv_read(p_conv uuid) returns void
language sql security definer set search_path = public as $$
  update conversations set
    buyer_read_at = case when buyer = auth.uid() then now() else buyer_read_at end,
    seller_read_at = case when seller = auth.uid() then now() else seller_read_at end
  where id = p_conv and auth.uid() in (buyer, seller)
$$;

-- Người mua hẹn gặp / chốt mua → nhắc người bán cập nhật trạng thái tin
create or replace function public.on_message_created() returns trigger
language plpgsql security definer set search_path = public as $$
declare c conversations; t text; n text;
begin
  select * into c from conversations where id = new.conv_id;
  if new.sender = c.buyer and not c.reminded
     and new.text ~* '(gặp|hẹn|qua .{0,25}(xem|lấy)|lấy luôn|chốt|em lấy|mình lấy|chuyển khoản)' then
    update conversations set reminded = true where id = c.id;
    select title into t from listings where id = c.listing_id;
    select name into n from profiles where id = new.sender;
    perform notify(c.seller, 'status', n || ' vừa hẹn gặp về “' || coalesce(t, 'tin đăng') || '”. Nếu đã bán hoặc cho tặng, hãy cập nhật trạng thái để người khác không hỏi nữa.', '#/item/' || c.listing_id);
  end if;
  return new;
end $$;
drop trigger if exists message_created on public.messages;
create trigger message_created after insert on public.messages for each row execute function public.on_message_created();

-- ---------- Phân quyền (Row Level Security) ----------
alter table public.profiles enable row level security;
alter table public.contacts enable row level security;
alter table public.listings enable row level security;
alter table public.reports enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.payments enable row level security;

drop policy if exists "profiles đọc công khai" on public.profiles;
create policy "profiles đọc công khai" on public.profiles for select using (true);
drop policy if exists "profiles tự sửa" on public.profiles;
create policy "profiles tự sửa" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "contacts xem khi được phép" on public.contacts;
create policy "contacts xem khi được phép" on public.contacts for select to authenticated using (show_phone or user_id = auth.uid() or is_admin());
drop policy if exists "contacts tự sửa" on public.contacts;
create policy "contacts tự sửa" on public.contacts for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "contacts tự tạo" on public.contacts;
create policy "contacts tự tạo" on public.contacts for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "listings đọc" on public.listings;
create policy "listings đọc" on public.listings for select
  using (status in ('available', 'sold', 'expired') or seller = auth.uid() or is_admin());
drop policy if exists "listings tự xóa" on public.listings;
create policy "listings tự xóa" on public.listings for delete to authenticated using (seller = auth.uid());

drop policy if exists "reports gửi" on public.reports;
create policy "reports gửi" on public.reports for insert to authenticated with check (reporter = auth.uid());
drop policy if exists "reports xem" on public.reports;
create policy "reports xem" on public.reports for select to authenticated using (reporter = auth.uid() or is_admin());

drop policy if exists "conversations xem" on public.conversations;
create policy "conversations xem" on public.conversations for select to authenticated using (auth.uid() in (buyer, seller));

drop policy if exists "messages xem" on public.messages;
create policy "messages xem" on public.messages for select to authenticated
  using (exists (select 1 from conversations c where c.id = conv_id and auth.uid() in (c.buyer, c.seller)));
drop policy if exists "messages gửi" on public.messages;
create policy "messages gửi" on public.messages for insert to authenticated
  with check (sender = auth.uid() and exists (select 1 from conversations c where c.id = conv_id and auth.uid() in (c.buyer, c.seller)));

drop policy if exists "notifications xem" on public.notifications;
create policy "notifications xem" on public.notifications for select to authenticated using (to_user = auth.uid());
drop policy if exists "notifications đánh dấu đã đọc" on public.notifications;
create policy "notifications đánh dấu đã đọc" on public.notifications for update to authenticated using (to_user = auth.uid()) with check (to_user = auth.uid());

drop policy if exists "payments xem" on public.payments;
create policy "payments xem" on public.payments for select to authenticated using (user_id = auth.uid() or is_admin());

-- Cấp quyền cho Data API (dự án tắt "tự cấp quyền cho bảng mới", nên cấp rõ từng bảng)
grant usage on schema public to anon, authenticated;
revoke all on all tables in schema public from anon, authenticated;
grant select on public.profiles, public.listings to anon, authenticated;
grant update (name, school, area, bio) on public.profiles to authenticated;
grant select, insert, update (phone, show_phone) on public.contacts to authenticated;
grant delete on public.listings to authenticated;
grant select, insert (listing_id, reporter, reason, note) on public.reports to authenticated;
grant select on public.conversations to authenticated;
grant select, insert (conv_id, sender, text) on public.messages to authenticated;
grant select, update (read) on public.notifications to authenticated;
grant select on public.payments to authenticated;

-- Supabase mặc định cho mọi vai trò gọi mọi hàm: thu hồi hết rồi chỉ mở hàm cần thiết,
-- để người dùng không tự gọi được notify() hay các hàm nội bộ khác.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.add_view(uuid) to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.create_listing(jsonb), public.update_listing(uuid, jsonb), public.set_listing_status(uuid, text),
  public.moderate(uuid, text, text, boolean), public.restore_listing(uuid), public.set_restricted(uuid, boolean),
  public.request_payment(text, uuid, jsonb), public.confirm_payment(uuid, boolean),
  public.start_conversation(uuid, uuid), public.mark_conv_read(uuid) to authenticated;

-- ---------- Realtime: tin nhắn, thông báo, tin đăng cập nhật tức thì ----------
do $$
declare t text;
begin
  foreach t in array array['messages', 'notifications', 'listings', 'conversations'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- Kho ảnh: ai cũng xem được, mỗi người chỉ tải vào thư mục của mình ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-images', 'listing-images', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'];

drop policy if exists "ảnh tin: tự tải lên" on storage.objects;
create policy "ảnh tin: tự tải lên" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-images' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "ảnh tin: tự xóa" on storage.objects;
create policy "ảnh tin: tự xóa" on storage.objects for delete to authenticated
  using (bucket_id = 'listing-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Lịch tự ẩn tin hết hạn: mỗi giờ một lần ----------
create extension if not exists pg_cron with schema pg_catalog;
select cron.unschedule(jobid) from cron.job where jobname = 'remarket-expire-listings';
select cron.schedule('remarket-expire-listings', '0 * * * *', 'select public.expire_listings()');

-- =====================================================================
-- Sau khi đăng ký tài khoản quản trị trên web, chạy riêng câu này (thay email):
--   update public.profiles set role = 'admin'
--   where id = (select id from auth.users where email = 'email-quan-tri@gmail.com');
-- =====================================================================
