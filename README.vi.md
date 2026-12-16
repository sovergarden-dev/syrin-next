# Syrin Next

[English](README.md) · [Quyền riêng tư](PRIVACY.md) · [Nhật ký thay đổi](CHANGELOG.md) · [Hướng dẫn nhanh](help.html#vi) · [Giấy phép MIT](LICENSE)

Tiện ích Chrome ưu tiên Facebook Reels để xem liên tục, bỏ qua Reel được tài trợ và chủ động chặn tác giả ngay trên Facebook, kèm các công cụ tùy chọn như Phát nổi (PiP), phát nền, tải đúng nguồn clip và thư viện cục bộ.

**Syrin Next 4.0.0** (xây dựng lại từ nền Auto Next 3.20.0). Đã có kiểm thử Facebook thật cho luồng chặn, Document PiP, phát nền, tải video và phiên xem liên tục 60 phút (`3.607s`, khoảng cách lấy mẫu tối đa `5.433 ms`, 4 lần tự phục hồi khi mạng chậm) với các giới hạn đo được ghi rõ trong [syrin-next-verification.md](docs/research/syrin-next-verification.md). Ngày 2026-12-16, chủ dự án quyết định bỏ cổng thử nhóm 3-5 người để chuẩn bị gói phát hành `4.0.0`; nhận diện quảng cáo thật (`NOT_VERIFIED`), âm thanh loa vật lý, bố cục/nền tảng khác và Google Sync (đã hoãn) vẫn được theo dõi tại [beta-verification.md](docs/plan/beta-verification.md). Repo: [sovergarden-dev/syrin-next](https://github.com/sovergarden-dev/syrin-next).

## Sử dụng

1. Giải nén gói `SyrinNext_4.0.0.zip` (hoặc tải mã nguồn) vào thư mục riêng. Nếu đang chuyển từ bản unpacked cũ hoặc bản beta phát triển, làm theo [hướng dẫn chuyển dữ liệu](docs/ref/beta-install.md) trước.
2. Mở `chrome://extensions`, bật **Developer mode**, chọn **Load unpacked** và chọn thư mục chứa trực tiếp `manifest.json`.
3. Mở Facebook Reels. Thanh điều khiển chính có tự lướt, clip kế tiếp, PiP, chặn trên Facebook và menu công cụ.
4. Mở popup để bật/tắt nhanh hoặc tạm ngừng tự lướt 15 phút. Trang **Cài đặt & thư viện** chứa cấu hình chi tiết, quyền nền tảng tùy chọn, sao lưu/khôi phục dữ liệu và trạng thái tải.

Giao diện tự chọn Việt/Anh theo trình duyệt và có thể đổi trong Cài đặt. Facebook là trải nghiệm ưu tiên; TikTok, YouTube Shorts, Instagram và X là tùy chọn thử nghiệm, chỉ yêu cầu cấp quyền riêng khi bật.

Sau khi cập nhật mã nguồn, bấm **Reload** cho Syrin Next trong `chrome://extensions`, rồi tải lại tab Facebook để nạp bản mới.

## Tính năng chính

- Tự chuyển khi clip kết thúc, có xác nhận điều hướng, chống chuyển trùng và hủy các bước còn chờ khi tắt.
- Tự lướt và bỏ quảng cáo là hai công tắc độc lập. Tắt tiện ích hoặc tạm ngừng 15 phút sẽ dừng cả hai; chế độ chỉ bỏ quảng cáo có trạng thái riêng.
- Mặc định xem hết clip. Có tùy chọn chuyển sớm/trễ trong phần nâng cao.
- Video chưa phát tiếp được sẽ hiện trạng thái chờ; tiện ích không tự bỏ clip chỉ vì chờ quá 10 giây. Bạn vẫn có thể bấm Clip tiếp theo.
- Nhận diện nhãn tài trợ trong khung clip hiện tại; giữ clip khi đang gõ, lặp clip hoặc xử lý thao tác tài khoản.
- Nút chặn mở hồ sơ tác giả trong tab riêng và đưa đến hộp xác nhận gốc của Facebook. Bạn kiểm tra tên rồi xác nhận ở đó. Nhật ký chỉ ghi khi Facebook báo chặn thành công; nếu chưa xác minh được, tiện ích thông báo rõ.
- “Bỏ qua tác giả” là bộ lọc riêng của tiện ích, không thay đổi danh sách chặn Facebook. Quản lý/bỏ chặn tài khoản bằng trang cài đặt của Facebook.
- PiP theo video mới, kể cả khi bật chế độ giảm tác vụ phụ, và chỉ mở thủ công qua nút Phát nổi (không tự mở khi đổi tab). Phát nền có thể bật riêng và được gỡ sạch khi tắt tiện ích.
- Tải clip hiện tại khi tìm được nguồn đúng clip, gồm định dạng progressive mới của Facebook. Nếu nguồn chưa được trang cung cấp, mở riêng Reel rồi thử lại. Quyền tải là tùy chọn; trạng thái tải lấy từ Chrome.
- Yêu thích và ghi chú khả dụng trên trang tiện ích riêng; thư mục, playlist, lọc nâng cao và thu thập link tải hàng loạt là tùy chọn tắt mặc định.
- Các mục Nhật ký chặn, Thư viện, Nâng cao, Nền tảng và Dữ liệu & chẩn đoán được thu gọn mặc định. Đăng ký danh sách từ URL đã ngừng hoạt động; danh sách từng nhập vẫn được giữ và quản lý bằng JSON.
- Sao lưu cục bộ gồm cài đặt, thư viện, tùy chọn hiển thị/âm lượng, lịch sử đã xem và nhật ký chặn; có xem trước khi nhập, giữ bản trước khôi phục và tiếp tục hoặc hủy lần khôi phục bị gián đoạn.

Việc tải hoàn tất không đồng nghĩa tiện ích đã kiểm chứng độc lập toàn bộ hình và tiếng. PiP/phát nền phụ thuộc khả năng và chính sách của trình duyệt. Facebook chỉ áp dụng chặn cho hồ sơ được chọn, không tự mở rộng sang hồ sơ khác của cùng một người.

## Nâng cấp và dữ liệu

Với bản unpacked đang dùng, **thay nội dung trong cùng thư mục rồi bấm Reload** để giữ định danh tiện ích. Đổi thư mục hoặc gỡ rồi cài lại có thể tạo định danh mới; hãy xuất bản sao đầy đủ trước khi làm vậy.

Gói phát hành chính thức `SyrinNext_4.0.0.zip` không chèn khóa cố định để Chrome Web Store cấp định danh chính thức khi tải lên; chỉ các bản phát triển mới chèn khóa beta unpacked riêng. Xem [hướng dẫn cài đặt và chuyển dữ liệu](docs/ref/beta-install.md) để giữ lại thư viện, cài đặt và nhật ký khi chuyển bản cài.

Syrin Next giữ dữ liệu cũ và tạo bản sao nâng cấp cục bộ. Thư viện ghi tuần tự và gộp thay đổi theo từng mục với dấu xóa để bản cũ không khôi phục mục đã bỏ. Chỉ áp dụng bản dữ liệu đã nhận đủ; nếu vượt dung lượng hoặc ghi đồng bộ thất bại, dữ liệu vẫn ở máy và Cài đặt hiển thị trạng thái đó. Lưu vào Chrome Sync chưa bảo đảm máy khác đã nhận được dữ liệu.

Đọc [quyền riêng tư](PRIVACY.md). Bản chẩn đoán mặc định không chứa URL xem, tác giả, tiêu đề, mã tài khoản hay nội dung thông báo tự do. Xem [Hướng dẫn nhanh](help.html#vi) cho các nút, phím tắt `Alt + Shift`, mẫu tên file và cách báo lỗi.

## Phát triển và kiểm chứng

Yêu cầu Node.js 22.13+ và Python 3.11+.

```sh
npm ci
npx playwright install chromium
npm run check
npm test
npm run test:browser
npm run package
npm run test:package
npm run package:test-kit
```

`check` kiểm tra cú pháp ES2023 cho script runtime và tooling, manifest, `_locales`, khóa giao diện `ui.js` và liên kết file cục bộ (kể cả liên kết có `#`). Unit tests chạy các script sản phẩm trong DOM cô lập. Browser tests nạp extension vào Chromium với profile tạm và trang kiểm thử không kết nối mạng Facebook thật.

Gói cài extension trong `dist/` được đóng gói tái lập (timestamp cố định, chuẩn hóa xuống dòng LF) và chỉ chứa các file runtime cùng tài liệu người dùng ở thư mục gốc (`README.md`, `README.vi.md`, `PRIVACY.md`, `LICENSE`, `help.html`, `privacy.html`), không có tài liệu nghiên cứu nội bộ, dependency phát triển hay profile trình duyệt.

Đo lõi điều hướng trên fixture Chromium, so với baseline (`c080527` cần có trong lịch sử local):

```sh
node scripts/measure.mjs
```

## Tài liệu

- [Phạm vi sản phẩm](docs/biz/product.md)
- [Kiến trúc và lưu trữ](docs/arch/runtime.md)
- [Kế hoạch xác minh hiện hành](docs/plan/beta-verification.md)
- [Kế hoạch và tiêu chí nghiệm thu đã hoàn tất](docs/plan/done/syrin-next.md)
- [Kết quả kiểm chứng](docs/research/syrin-next-verification.md)
- [Hướng dẫn cài đặt và chuyển dữ liệu](docs/ref/beta-install.md)
- [Hướng dẫn thử (VI)](docs/ref/beta-test.vi.md) · [Phiếu phản hồi](docs/ref/beta-feedback.md)
- [Nhật ký thay đổi](CHANGELOG.md)
- [Lịch sử Auto Next 3.20.0](https://github.com/sovergarden-dev/syrin-next/blob/c0805277e57e22fc18ecb663e2da49696030a36e/README.md)

## Giấy phép

Mã nguồn dùng giấy phép [MIT](LICENSE).
