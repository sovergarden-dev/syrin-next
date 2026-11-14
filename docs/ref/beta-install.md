# Cài đặt Syrin Next beta

Gói beta unpacked có định danh cố định riêng, khác với bản nguồn cũ không có key. Đây là bản thử nghiệm, chưa phải bản trên Chrome Web Store.

## Chuyển từ bản đang dùng

1. Trong bản cũ, mở Cài đặt & thư viện, mở Thư viện và chọn Xuất JSON. File chứa yêu thích, ghi chú/thư mục, danh sách bỏ qua và từ khóa.
2. Giữ bản cũ đã cài nhưng tắt nó trong Chrome Extensions. Không bật đồng thời hai bản trên cùng tab Facebook.
3. Giải nén ZIP có hậu tố `-beta` vào một thư mục mới. Bật Developer mode, chọn Load unpacked và chọn thư mục mới này.
4. Mở Thư viện của bản beta và nhập file JSON. Kiểm tra số mục và một vài ghi chú trước khi tiếp tục sử dụng.
5. Cài đặt cá nhân và nhật ký chặn Facebook vẫn ở bản cũ; file thư viện không chuyển hai loại dữ liệu đó. Cấu hình lại tùy chọn cần dùng trong beta và giữ bản cũ nếu còn cần nhật ký.

Việc này không chặn hay bỏ chặn thêm tài khoản Facebook. Những lần chặn đã thực hiện trên Facebook vẫn thuộc tài khoản Facebook, không phụ thuộc ID extension.

## Các lần cập nhật beta sau

Giữ cùng public key và cùng thư mục beta; thay nội dung rồi bấm Reload cho extension và tải lại tab Facebook. Chỉ bản beta chứa key; việc cập nhật mã nguồn trong checkout cũ không đổi định danh của bản nguồn đang nạp.

ID beta hiện tại: `lpchpfodbnamfkompdindpcpdcghodno`. Các bản được đóng gói từ cùng public key phải có cùng ID. Key chỉ dùng để cố định định danh unpacked; không có private signing key trong repo hay gói cài.

## Đồng bộ và giới hạn

Các máy phải dùng cùng ID extension và cùng giao thức dữ liệu. Chrome Sync chỉ đồng bộ khi Chrome và tài khoản cho phép; việc lưu dữ liệu cục bộ hoặc gửi cho Chrome Sync chưa chứng minh máy khác đã nhận. Đồng bộ qua máy chủ Google cần được kiểm thử riêng bằng tài khoản thử nghiệm được chọn rõ.

Hiện chưa có mục Chrome Web Store. Khi tạo mục đó, phải đối chiếu public key/ID chính thức và chuẩn bị chuyển dữ liệu nếu ID khác. Không coi ID beta hiện tại là một mục đã được giữ chỗ trên cửa hàng.

## Quay lại bản cũ

Tắt bản beta rồi bật lại bản cũ và tải lại tab Facebook. Các mục mới tạo trong beta cần xuất JSON và nhập trở lại nếu muốn giữ chúng ở bản cũ. Giữ bản sao xuất trước khi gỡ bất kỳ bản nào.
