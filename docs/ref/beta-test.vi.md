# Thử Syrin Next beta

Dành cho nhóm 3-5 người thử trên Chrome máy tính. Dự kiến 20-30 phút. Đây là bản phát triển, chưa phải bản phát hành trên Chrome Web Store. Facebook Reels là phạm vi chính; các nền tảng khác và Google Sync không nằm trong bài thử này.

## Cài bản thử

1. Giải nén bộ thử. Trong đó có ZIP tiện ích, hướng dẫn, `beta-install.md` và phiếu phản hồi. Giải nén tiếp ZIP tiện ích vào một thư mục cố định.
2. Nếu đã dùng Auto Next hoặc Syrin Next, xuất bản sao trong bản cũ trước. Giữ bản cũ nhưng tắt nó; không bật đồng thời hai bản trên cùng tab.
3. Mở `chrome://extensions`, bật Developer mode, chọn Load unpacked và chọn thư mục có `manifest.json` vừa giải nén.
4. Kiểm tra trong `chrome://extensions`: định danh (ID) của Syrin Next beta phải là `lpchpfodbnamfkompdindpcpdcghodno`. Tải lại tab Facebook rồi tự đăng nhập nếu cần. Không gửi tài khoản hoặc mật khẩu cho người phát triển.
5. Mở popup hoặc Cài đặt của Syrin Next, chọn tiếng Việt hoặc tiếng Anh. Bắt đầu với cài đặt mặc định; chỉ bật Phát nền hoặc quyền tải khi đến bài thử tương ứng.

Hướng dẫn chuyển dữ liệu chi tiết nằm trong `beta-install.md` của bộ thử (hoặc `docs/ref/beta-install.md` trong repo). Nếu cần quay lại bản cũ, tắt beta, bật bản cũ và tải lại Facebook. Xuất dữ liệu mới trước khi gỡ beta.

## Các thao tác

Ghi Đạt, Có lỗi hoặc Chưa thử cho từng hàng trong `feedback.md` (khớp đúng 8 bài bên dưới). Ghi thêm nếu phải nhờ người hướng dẫn.

| Bài | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 1. Tự lướt | Xem hết 3-5 Reel ngắn. Thử tạm dừng và gõ vào ô bình luận mà không gửi. | Mỗi clip kết thúc chuyển một lần. Không tự chuyển khi bạn chủ động giữ clip hoặc đang gõ. |
| 2. Quảng cáo | Nếu gặp Reel có nhãn Được tài trợ/Sponsored, quan sát khi Bỏ qua Reel được tài trợ đang bật. | Chuyển khỏi Reel tài trợ một lần; không bỏ clip chỉ vì nội dung nhắc tới quảng cáo. Không gặp mẫu thì ghi Chưa quan sát. |
| 3. Phát nền | Bật Tiếp tục phát khi đổi tab, chuyển sang tab khác khoảng 2 phút và thu nhỏ Chrome khoảng 2 phút. | Video tiếp tục phát ở nền; khi tắt tùy chọn này hoặc tắt tiện ích, hành vi nền được gỡ sạch. Ghi thời gian đứng hình nếu có. |
| 4. Hình và tiếng PiP | Trở lại tab Reels, bấm Phát nổi (PiP), nghe tiếng và bấm Clip tiếp theo hai lần. | PiP có hình đúng clip mới, phát/dừng đồng bộ với trang chính và tiếng không mất hoặc phát chồng. |
| 5. Tải đúng clip | Chọn clip ngắn, cho phép quyền tải khi được hỏi. Khi Chrome báo hoàn tất, mở file bằng trình phát đang có. | File thuộc đúng clip, có hình và tiếng. Nếu báo chưa xác định được nguồn, ghi thông báo đó; không coi đây là tải thành công. |
| 6. Chặn và bỏ qua | Chọn một tác giả, bấm biểu tượng Chặn trên Facebook (`⊘`) trên thanh điều khiển video, kiểm tra tên trong hộp thoại gốc rồi Hủy. | Đúng tác giả, hủy được và quay lại xem. Chỉ xác nhận chặn thật khi chính bạn muốn chặn người đó. Bỏ qua tác giả là bộ lọc riêng. |
| 7. Xem trước sao lưu | Lưu một yêu thích rồi thêm ghi chú trong Cài đặt → Thư viện. Xuất bản sao đầy đủ, chọn lại file để xem trước, rồi Hủy. | Nội dung xem trước dễ hiểu; hủy không đổi cài đặt hoặc thư viện. Giữ file riêng. |
| 8. Dọn dữ liệu | Mở Dữ liệu & chẩn đoán → Dọn dữ liệu lưu trên máy. Xem từng nhóm và thử mở rồi hủy xác nhận nếu có dữ liệu. | Nhìn rõ nhóm sẽ bị xóa. Hủy không xóa dữ liệu. Chỉ thử xóa thật với bản sao/nhật ký bạn không cần, sau khi xuất bản cần giữ. |

Nếu gặp mất dữ liệu, sai tác giả chặn hoặc tải sai clip, dừng bài đó và ghi lại các bước. Không lặp lại thao tác chặn thật để kiểm tra.

## Gửi phản hồi

Điền `feedback.md` bằng mã T01-T05 do chủ dự án cấp; không cần tên thật hoặc email. Gửi riêng cho chủ dự án bằng kênh hai bên đã thống nhất. Tiện ích không tự gửi báo cáo.

Bản chẩn đoán được sao chép từ popup hoặc Cài đặt. Xem lại trước khi gửi. Không gửi file sao lưu, cookie, mã tài khoản, liên kết riêng tư hoặc ảnh có thông tin cá nhân. Một bài Chưa thử hoặc Chưa quan sát không được tính là Đạt.
