# Cài đặt Syrin Next beta

Gói beta unpacked có định danh cố định riêng, khác với bản nguồn cũ không có key. Đây là bản thử nghiệm, chưa phải bản trên Chrome Web Store.

## Chuyển từ bản đang dùng

1. Trong bản cũ, mở Cài đặt & thư viện, mở Dữ liệu & chẩn đoán và chọn Xuất bản sao đầy đủ. Nếu chưa có nút này, cập nhật mã nguồn trong đúng thư mục cũ rồi Reload, hoặc dùng Xuất JSON ở mục Thư viện để chuyển riêng thư viện.
2. Giữ bản cũ đã cài nhưng tắt nó trong Chrome Extensions. Không bật đồng thời hai bản trên cùng tab Facebook.
3. Giải nén ZIP có hậu tố `-beta` vào một thư mục mới. Bật Developer mode, chọn Load unpacked và chọn thư mục mới này.
4. Trong bản beta, mở Dữ liệu & chẩn đoán, chọn bản sao, kiểm tra nội dung xem trước rồi bấm Áp dụng bản sao. Cài đặt được thay thế; các danh sách được gộp và giữ mục đã có trên máy. File chỉ chứa thư viện vẫn dùng Nhập JSON trong Thư viện.
5. Kiểm tra cài đặt, số mục và một vài ghi chú. Nhật ký chặn nhập lại mang nhãn Lịch sử nhập lại; nó không chứng minh trạng thái Facebook hiện tại. Cấp lại quyền tùy chọn cần dùng và tải lại các tab video. Giữ bản cũ đến khi đối chiếu xong.

Việc này không chặn hay bỏ chặn thêm tài khoản Facebook. Những lần chặn đã thực hiện trên Facebook vẫn thuộc tài khoản Facebook, không phụ thuộc ID extension.

Bản sao đầy đủ tối đa 2 MB chứa cài đặt, thư viện, tùy chọn hiển thị/âm lượng, lịch sử đã xem và nhật ký chặn. Nó không chứa cookie, mật khẩu, quyền trình duyệt, file video hay phiên playlist đang chạy. Trước khi áp dụng, tiện ích giữ một bản trên máy để xuất lại. Nếu khôi phục bị gián đoạn, dùng Tiếp tục khôi phục hoặc Dừng lần khôi phục chưa xong; đừng gỡ bản cài khi chưa xuất dữ liệu cần giữ. File chỉ chứa thư viện không chuyển cài đặt và nhật ký.

## Các lần cập nhật beta sau

Giữ cùng public key và cùng thư mục beta; thay nội dung rồi bấm Reload cho extension và tải lại tab Facebook. Chỉ bản beta chứa key; việc cập nhật mã nguồn trong checkout cũ không đổi định danh của bản nguồn đang nạp.

ID beta hiện tại: `lpchpfodbnamfkompdindpcpdcghodno`. Các bản được đóng gói từ cùng public key phải có cùng ID. Key chỉ dùng để cố định định danh unpacked; không có private signing key trong repo hay gói cài.

## Đồng bộ và giới hạn

Các máy phải dùng cùng ID extension và cùng giao thức dữ liệu để dùng Chrome Sync. Chrome Sync phụ thuộc cài đặt tài khoản; việc lưu dữ liệu cục bộ hoặc gửi cho Chrome Sync chưa chứng minh máy khác đã nhận. Kiểm thử Google Sync được chủ dự án hoãn trong đợt này. Có thể chuyển dữ liệu bằng bản sao cục bộ mà không đăng nhập Google.

Hiện chưa có mục Chrome Web Store. Khi tạo mục đó, phải đối chiếu public key/ID chính thức và chuẩn bị chuyển dữ liệu nếu ID khác. Không coi ID beta hiện tại là một mục đã được giữ chỗ trên cửa hàng.

## Quay lại bản cũ

Tắt bản beta rồi bật lại bản cũ và tải lại tab Facebook. Các mục mới tạo trong beta cần xuất JSON và nhập trở lại nếu muốn giữ chúng ở bản cũ. Giữ bản sao xuất trước khi gỡ bất kỳ bản nào.
