/*
 * Cấu hình ReMarket. Hai khóa Supabase dưới đây là khóa CÔNG KHAI (publishable),
 * được phép nằm trong code web. Tuyệt đối không đặt service_role / secret key ở đây.
 */
window.REMARKET_CONFIG = {
  supabaseUrl: 'https://wpykfkiohkxmxmlsuqyr.supabase.co',
  supabaseKey: 'sb_publishable_aTiHCkP81BBcdaY1N9aeQQ_wswd-yoz',
  siteUrl: 'https://remarketvn.work',
  // Liên hệ quản trị viên: hiện ở chân trang và trong Điều khoản (khiếu nại, yêu cầu xóa dữ liệu)
  supportName: 'Nguyễn Quang Duy',
  supportEmail: 'Nduy20112005@gmail.com',
  supportPhone: '0936036612',
  // Thông tin nhận chuyển khoản hiện trong cửa sổ thanh toán. Điền thông tin thật trước khi bán dịch vụ.
  // Banner đối tác đã trả tiền và được duyệt. Để trống thì hiện ô "Banner đối tác" mời đặt chỗ.
  // Mẫu: { name: 'Tên cửa hàng', phone: '09xx xxx xxx', ad: 'Nội dung ngắn', color: ['#0ea5e9', '#2563eb'], icon: '🖨' }
  advertisers: [],
  bank: {
    name: 'MB Bank',
    account: '0904760286',
    holder: 'NGUYEN QUANG DUY',
  },
};
