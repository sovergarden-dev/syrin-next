# Syrin Next (Auto Next trong Chrome)

Tiện ích Chrome tự chuyển sang video tiếp theo khi clip hiện tại kết thúc trên **Facebook Reels**, **Instagram Reels**, **TikTok**, **YouTube Shorts** và **X (Twitter) Videos**.

[English](README.md) · [Bản ổn định v3.20.0](https://github.com/sovergarden-dev/syrin-next/releases/tag/v3.20.0) · [Cách cài đặt](#cách-cài-đặt) · [Quyền riêng tư và quyền truy cập](PRIVACY.md) · [Nhật ký cập nhật](CHANGELOG.md) · [Giấy phép MIT](LICENSE)

<img src=".github/assets/popup-v3.20.0.png" width="328" alt="Phần trên của popup Auto Next v3.20.0 trong Chrome, với các công tắc bật tự chuyển video cho từng nền tảng.">

## Cách cài đặt

1. Tải file `AutoNext_v<phiên-bản>.zip` trong mục **Assets** của [GitHub Releases](https://github.com/sovergarden-dev/syrin-next/releases). Hoặc mở [repo syrin-next](https://github.com/sovergarden-dev/syrin-next), chọn **Code → Download ZIP** để tải mã nguồn.
2. Giải nén file ZIP vào một thư mục riêng. Với **Download ZIP** của nhánh `main`, thư mục mã nguồn bên trong là `syrin-next-main`.
3. Mở Chrome, vào địa chỉ: `chrome://extensions`
4. Bật **Developer mode** (Chế độ nhà phát triển) ở góc trên bên phải.
5. Bấm **Load unpacked** (Tải tiện ích đã giải nén) và chọn thư mục chứa trực tiếp file `manifest.json`, cùng các file `background.js`, `content.js`, `features.js` và `popup.html`.
6. Mở Facebook Reels, Instagram, TikTok, YouTube Shorts hoặc X — biểu tượng extension sẽ hiện badge **ON**.

Nếu Chrome báo không tìm thấy `manifest.json`, hãy mở sâu vào thư mục vừa giải nén và chọn thư mục chứa file này; không chọn file ZIP hoặc thư mục cha của nó.

Khi cập nhật, giải nén bản mới vào thư mục đã dùng để cài, bấm **Reload** trên thẻ tiện ích tại `chrome://extensions`, rồi tải lại các tab video đang mở để nạp content script mới.

## Tính năng nổi bật

- ✅ Tự chuyển video khi clip kết thúc (Facebook Reels, Instagram Reels, TikTok, YouTube Shorts, X Videos)
- ✅ Watchdog Timer cứu hộ chống kẹt video khi buffering quay vòng hoặc mạng nghẽn quá 10s
- ✅ Chuyển video mượt mà không khoảng chết (Seamless Pre-scroll -0.5s)
- ✅ Chặn cứng tài khoản Facebook (Hard Account Block) trực tiếp từ giao diện Reels
- ✅ Hệ sinh thái danh sách chặn tập trung: Xem, chọn checkbox bỏ chặn hàng loạt, xuất/nhập file JSON
- ✅ Đồng bộ danh sách chặn trực tuyến qua link từ xa (Remote Blocklist Subscription qua URL)
- ✅ Hoạt động cả khi tab ở nền / bạn chuyển sang cửa sổ khác (event-driven, không phụ thuộc timer bị throttle)
- ✅ Tự tắt chế độ lặp (loop) của video để bắt được sự kiện kết thúc
- ✅ Nhiều tầng dự phòng: bấm nút Next thật → phím mũi tên → cuộn trang → vuốt giả lập
- ✅ Tự xác nhận đã chuyển video, nếu chưa thì thử lại (tối đa 8 lần)
- ✅ Bật/tắt riêng cho từng nền tảng trong popup
- ✅ Hỗ trợ nhãn nút đa ngôn ngữ (Việt, Anh, Pháp, Tây Ban Nha, Đức, Nhật, Hàn)

## Lưu ý quan trọng về chạy nền

Chrome sẽ **tạm dừng video** trong cửa sổ bị thu nhỏ (minimize) hoàn toàn — đây là giới hạn của trình duyệt, không extension nào vượt qua được. Để extension chạy ổn khi bạn làm việc khác:

- **Đừng minimize** cửa sổ chứa video. Hãy để nó hé một phần trên màn hình (hoặc kéo sang màn hình phụ).
- Có thể dùng tính năng **Picture-in-Picture** hoặc chia đôi màn hình.
- Nếu video vẫn chạy (có tiếng), extension sẽ chuyển video bình thường dù tab không được focus.

## Thay đổi chưa phát hành

- Sửa lỗi chọn nhầm tài khoản khi bỏ chặn Facebook: tên được so khớp chính xác sau khi chuẩn hóa Unicode, chữ hoa/thường và khoảng trắng đầu/cuối. Mỗi nút phải thuộc đúng hàng `[role="listitem"]`; không lấy tên từ ghi chú, hàng bên cạnh hoặc hàng lồng bên trong.
- Khi có nhiều tài khoản/nút cùng khớp, hoặc giao diện Facebook không cho xác định hàng tài khoản, tiện ích dừng và hướng dẫn bỏ chặn trực tiếp trong cài đặt Facebook. Bản sửa này hoàn thiện phần so khớp từng được mô tả trong v3.20.0 nhưng mã cũ vẫn cho phép khớp một phần tên.

## Kiểm tra cho người phát triển

Dùng Node.js 20.19 trở lên:

```sh
npm ci --ignore-scripts
npm test
```

Bộ kiểm tra gọi hàm xử lý thông điệp của `background.js`, dựng DOM từ HTML và giả lập API Chrome. Các trường hợp bao gồm tên chứa nhau, tên trùng, Unicode, hàng lồng nhau và lỗi thiếu hộp thoại xác nhận. Kiểm tra không truy cập Facebook hay thay đổi danh sách chặn thật; cấu trúc giao diện Facebook đang triển khai vẫn cần được kiểm chứng riêng.

## Cấu trúc file

| File | Vai trò |
|---|---|
| `manifest.json` | Khai báo extension (Manifest V3) |
| `background.js` | Service worker: badge, inject lại script khi cần |
| `content.js` | Logic chính: theo dõi video, phát hiện kết thúc, chuyển tiếp |
| `popup.html` / `popup.js` | Giao diện bật/tắt |
| `icons/` | Biểu tượng |

## Giấy phép

Phát hành theo giấy phép [MIT](LICENSE).
