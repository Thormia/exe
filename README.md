# ReMarket – Giao dịch đồ cũ cộng đồng Hòa Lạc

Website ReMarket theo báo cáo Checkpoint 4, chạy thật trên **Supabase** (cơ sở dữ liệu, đăng nhập, kho ảnh, realtime) và **Cloudflare Workers** (phục vụ trang web tại `https://remarketvn.work`).

Các bước cấu hình Supabase, email và Cloudflare: xem [`supabase/HUONG-DAN.md`](supabase/HUONG-DAN.md).

## Chạy trên máy

```bash
python -m http.server 5500
# mở http://localhost:5500
```

Bản chạy trên máy dùng chung cơ sở dữ liệu Supabase với web thật. Muốn thử nghiệm riêng thì tạo project Supabase khác và đổi khóa trong `js/config.js`.

## Chức năng (phạm vi MVP trong cp4)

- **Tài khoản email**: đăng ký bằng email bất kỳ, xác thực bằng mã 6 số gửi qua email trước khi đăng tin.
- **Đăng tin**: Bán / Trao đổi / Cho tặng. Ảnh được nén sang WebP trên máy người dùng rồi lưu vào kho ảnh Supabase. Tin hiển thị ngay, kiểm duyệt sau.
- **Hạn mức**: 2 tin bán / trao đổi miễn phí mỗi tài khoản, tin cho tặng không tính. Kiểm tra trên máy chủ, người dùng không tự sửa được.
- **Tìm kiếm & lọc** theo từ khóa, danh mục, hình thức, giá, khu trọ / KTX, trường, khoảng cách, tình trạng; bản đồ khu Hòa Lạc.
- **Nhắn tin** trên web, cập nhật tức thì (realtime). Số điện thoại chỉ hiện khi người bán tự chọn hiển thị và người xem đã đăng nhập.
- **Trạng thái tin**: người bán tự đánh dấu đã bán / đã cho tặng / đã trao đổi. Người mua hẹn gặp trong tin nhắn thì hệ thống nhắc người bán cập nhật. Tin quá **30 ngày** không cập nhật tự ẩn (lịch chạy mỗi giờ trên Supabase), gia hạn miễn phí.
- **Báo cáo & kiểm duyệt**: người dùng báo cáo tin; quản trị viên ẩn để sửa / gỡ / bỏ qua, hạn chế quyền đăng khi tái phạm.
- **Dịch vụ trả phí** (chuyển khoản, quản trị viên xác nhận khi nhận tiền thì mới kích hoạt): thêm 2 tin 5.000đ, đẩy tin 5.000đ, tin ưu tiên 10.000đ/3 ngày, banner đối tác 300.000đ/tháng. Hoa hồng giao dịch: 0đ.

## Cấu trúc

```
index.html             khung trang, thẻ SEO, dữ liệu có cấu trúc (JSON-LD), nội dung tĩnh cho máy tìm kiếm
css/style.css          giao diện
assets/                logo Cóc Nghèo, icon, ảnh chia sẻ mạng xã hội (og-image)
robots.txt, sitemap.xml, llms.txt, site.webmanifest   SEO & tìm kiếm AI
build.sh               build cho Cloudflare: chép file web vào dist
js/config.js           khóa công khai Supabase, tên miền, tài khoản nhận chuyển khoản, banner đối tác
js/data.js             dữ liệu tham chiếu: khu vực Hòa Lạc, danh mục, tình trạng (phần dữ liệu mẫu cũ không còn dùng)
js/store.js            lớp dữ liệu window.api: đọc / ghi Supabase, realtime
js/app.js              router theo hash (#/...), các trang, tiêu đề / mô tả SEO từng trang
js/fx3d.js             cảnh 3D trang chủ, linh vật Cóc Nghèo 3D
js/coc-*.js, icons.js  linh vật 2D, tiếng kêu, cóc níu kéo, bộ icon
supabase/schema.sql    bảng, phân quyền (RLS), hàm máy chủ, kho ảnh, lịch tự ẩn tin
supabase/HUONG-DAN.md  các bước cấu hình khi triển khai
wrangler.jsonc         cấu hình Cloudflare Workers (đưa thư mục dist lên)
```

## Bảo mật

- `js/config.js` chỉ chứa **publishable key** (khóa công khai). Không bao giờ đưa `service_role` / secret key hay API key của Resend vào repo.
- Mọi quy tắc quan trọng (hạn mức tin, xác nhận thanh toán, kiểm duyệt, ai được sửa gì) chạy trong `supabase/schema.sql` trên máy chủ. Giao diện chỉ hiển thị.
