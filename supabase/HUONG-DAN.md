# Đưa ReMarket lên chạy thật – các bước trên Supabase và Cloudflare

Code đã nối sẵn với project Supabase `RemarketVN` (`https://wpykfkiohkxmxmlsuqyr.supabase.co`).
Làm lần lượt 7 bước dưới đây. Bước 1–5 làm trên Supabase, bước 6–7 trên Cloudflare và GitHub.

## 1. Tạo cơ sở dữ liệu (5 phút)

1. Vào Supabase → project **RemarketVN** → **SQL Editor** → **New query**.
2. Mở file `supabase/schema.sql`, chép toàn bộ nội dung, dán vào ô truy vấn, bấm **Run**.
3. Kết quả đúng: báo `Success`, không có dòng đỏ. Vào **Table Editor** sẽ thấy 8 bảng: `profiles`, `contacts`, `listings`, `reports`, `conversations`, `messages`, `notifications`, `payments`.

Nếu báo lỗi ở dòng `create extension ... pg_cron`: vào **Integrations → Cron** bật Cron lên, rồi chạy lại file. Chạy lại nhiều lần không sao, dữ liệu đã có được giữ nguyên.

## 2. Bật đăng ký bằng email + mã 6 số

1. **Authentication → Sign In / Providers → Email**:
   - **Enable Email provider**: bật.
   - **Confirm email**: bật (người dùng phải nhập mã mới đăng nhập được).
   - **Minimum password length**: 6.
   - **Email OTP Length** (nếu có): 6.
2. **Authentication → Emails → Templates → Confirm signup**. Thay nội dung bằng mẫu dưới, bấm **Save**. Quan trọng nhất là dòng `{{ .Token }}`: đó là mã 6 số người dùng nhập trên web.

   - Subject: `Mã xác thực ReMarket của bạn`
   - Body:

   ```html
   <h2>Chào mừng bạn đến ReMarket!</h2>
   <p>Mã xác thực email của bạn là:</p>
   <p style="font-size:28px;font-weight:bold;letter-spacing:6px">{{ .Token }}</p>
   <p>Nhập mã này trên trang ReMarket để hoàn tất đăng ký. Mã hết hạn sau 1 giờ.</p>
   <p>Nếu bạn không đăng ký ReMarket, hãy bỏ qua email này.</p>
   ```

## 3. Địa chỉ website

**Authentication → URL Configuration**:

- **Site URL**: `https://remarketvn.work`
- **Redirect URLs**: thêm `https://remarketvn.work/**`, `https://www.remarketvn.work/**`, và link `*.workers.dev` của Worker (dạng `https://exe.<tên-tài-khoản>.workers.dev/**`).

## 4. Gửi email bằng Resend (bắt buộc trước khi mở cho người dùng)

Email mặc định của Supabase chỉ dùng để thử: theo tài liệu Supabase, nó chỉ gửi tới email của thành viên trong tổ chức Supabase và giới hạn vài email mỗi giờ. Người dùng thật sẽ không nhận được mã. Cần nối Resend (gói Free: 3.000 email/tháng, 100 email/ngày):

1. Đăng ký [resend.com](https://resend.com) → **Domains → Add Domain** → nhập `remarketvn.work`.
2. Resend đưa ra vài bản ghi DNS (MX, TXT cho SPF và DKIM). Vào Cloudflare → **remarketvn.work → DNS → Records**, thêm đúng từng bản ghi. Quay lại Resend bấm **Verify**. Thường mất vài phút tới vài giờ.
3. Resend → **API Keys → Create API Key** (quyền Sending access). Chép khóa, khóa chỉ hiện một lần. **Không gửi khóa này cho ai, không đưa lên GitHub.**
4. Supabase → **Authentication → Emails → SMTP Settings** → bật **Enable Custom SMTP**:
   - Sender email: `noreply@remarketvn.work`
   - Sender name: `ReMarket`
   - Host: `smtp.resend.com`
   - Port: `465`
   - Username: `resend`
   - Password: API key vừa tạo
5. Bấm **Save**. Thử đăng ký bằng một email cá nhân xem mã có tới không (kiểm tra cả mục Spam).

## 5. Tạo tài khoản quản trị viên

1. Mở web, đăng ký và xác thực email như người dùng bình thường bằng email của người làm quản trị.
2. Supabase → **SQL Editor**, chạy (thay email):

   ```sql
   update public.profiles set role = 'admin'
   where id = (select id from auth.users where email = 'email-quan-tri@gmail.com');
   ```

3. Tải lại web: menu sẽ có mục **🛡 Kiểm duyệt**, gồm báo cáo vi phạm và tab **Thanh toán** để xác nhận chuyển khoản.

## 6. Điền thông tin nhận chuyển khoản

Mở `js/config.js`, điền `bank.name`, `bank.account`, `bank.holder` (tên ngân hàng, số tài khoản, chủ tài khoản). Khi người dùng mua gói, web hiện thông tin này kèm mã nội dung chuyển khoản (dạng `RM123456`). Quản trị viên đối chiếu mã trong sao kê rồi bấm **Đã nhận tiền** ở trang Kiểm duyệt → Thanh toán, gói mới được kích hoạt.

## 7. Đưa bản mới lên Cloudflare

1. Cloudflare → Worker **exe** → **Settings → Build** → sửa **Build command** thành:

   ```
   sh build.sh
   ```

   `build.sh` chép vào `dist` đúng các file của web: `index.html`, `css`, `js`, `assets` (logo, icon, ảnh chia sẻ), `robots.txt`, `sitemap.xml`, `llms.txt`, `site.webmanifest`. Khi thêm file mới cho web, sửa `build.sh` thay vì sửa lệnh trên Cloudflare.

   Thư mục `images` (168 MB) chỉ chứa ảnh của dữ liệu mẫu cũ. Web thật lưu ảnh người dùng trong kho ảnh Supabase nên không đưa thư mục này lên.
2. Code mới nằm ở nhánh `trien-khai-supabase` trên GitHub. Sau khi làm xong bước 1–5, gộp nhánh này vào `main`:

   ```
   git checkout main
   git merge trien-khai-supabase
   git push origin main
   ```

   Cloudflare tự build và đưa bản mới lên trong 1–2 phút.

**Không gộp vào `main` trước khi chạy xong bước 1**: web mới đọc dữ liệu từ các bảng trên Supabase, chưa có bảng thì web chỉ hiện "Không kết nối được máy chủ".

## Sau khi mở web

- **Tin tự ẩn sau 30 ngày**: Supabase tự chạy mỗi giờ (lịch `remarket-expire-listings` trong **Integrations → Cron**).
- **Theo dõi dung lượng**: Supabase → **Settings → Usage**. Gói Free có 1 GB ảnh và 5 GB băng thông mỗi tháng.
- **Sao lưu**: gói Free không có bản sao lưu tải về được. Định kỳ vào **Table Editor**, xuất CSV các bảng quan trọng, hoặc nâng gói Pro khi có doanh thu.
