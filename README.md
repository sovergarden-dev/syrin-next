# Syrin Next

Bộ thử cho nhóm nhỏ gồm [hướng dẫn tiếng Việt](docs/ref/beta-test.vi.md), [tiếng Anh](docs/ref/beta-test.en.md), [hướng dẫn chuyển dữ liệu](docs/ref/beta-install.md) và [phiếu phản hồi](docs/ref/beta-feedback.md). Chủ dự án gửi trực tiếp; chưa có bản trên Chrome Web Store. Lệnh `npm run package:test-kit` kiểm tra ZIP khớp mã nguồn, đóng gói tài liệu và tạo mã gói/checksum để đối chiếu phản hồi với đúng bản cài.

Xem Facebook Reels liền mạch, bỏ qua Reel được tài trợ và chủ động chặn tác giả trên Facebook.

**Bản phát triển trên nền Auto Next 3.20.0. Đã có kiểm thử Facebook thật cho luồng chặn, PiP, phát nền, tải video và phiên xem một giờ với các giới hạn đo được ghi rõ. Quảng cáo thật và phản hồi nhóm thử vẫn chưa được xác minh trước khi phát hành ổn định.** Repo: [sovergarden-dev/syrin-next](https://github.com/sovergarden-dev/syrin-next).

## Sử dụng

1. Tải mã nguồn, hoặc giải nén gói `SyrinNext_3.20.0-beta.zip` vào thư mục riêng. Nếu đang dùng bản cũ, làm theo [hướng dẫn chuyển sang beta](docs/ref/beta-install.md) trước.
2. Mở `chrome://extensions`, bật Developer mode, chọn **Load unpacked** và chọn thư mục có `manifest.json`.
3. Mở Facebook Reels. Thanh điều khiển chính có tự lướt, clip kế tiếp, PiP, chặn trên Facebook và menu công cụ.
4. Mở popup để bật/tắt nhanh hoặc tạm ngừng tự lướt 15 phút. Trang **Cài đặt & thư viện** chứa cấu hình chi tiết, quyền nền tảng, dữ liệu và trạng thái tải.

Giao diện tự chọn Việt/Anh theo trình duyệt và có thể đổi trong Cài đặt. Facebook là trải nghiệm ưu tiên; TikTok, YouTube Shorts, Instagram và X là tùy chọn thử nghiệm, yêu cầu cấp quyền riêng khi bật.

Sau khi cập nhật mã nguồn, bấm **Reload** cho Syrin Next trong `chrome://extensions`, rồi tải lại tab Facebook để nạp bản mới.

## Tính năng chính

- Tự chuyển khi clip kết thúc, có xác nhận điều hướng, chống chuyển trùng và hủy các bước còn chờ khi tắt.
- Tự lướt và bỏ quảng cáo là hai công tắc độc lập. Tắt tiện ích hoặc tạm ngừng 15 phút sẽ dừng cả hai; chế độ chỉ bỏ quảng cáo có trạng thái riêng.
- Mặc định xem hết clip. Có tùy chọn chuyển sớm/trễ trong phần nâng cao.
- Video chưa phát tiếp được sẽ hiện trạng thái chờ; tiện ích không tự bỏ clip chỉ vì chờ quá 10 giây. Bạn vẫn có thể bấm Clip tiếp theo.
- Nhận diện nhãn tài trợ trong khung clip hiện tại; giữ clip khi đang gõ, lặp clip hoặc xử lý một thao tác tài khoản.
- Nút chặn mở hồ sơ tác giả trong tab riêng và đưa đến hộp xác nhận gốc của Facebook. Bạn kiểm tra tên rồi xác nhận ở đó. Nhật ký chỉ ghi khi Facebook báo chặn thành công; nếu chưa xác minh được, tiện ích thông báo rõ.
- “Bỏ qua tác giả” là bộ lọc riêng của tiện ích. Nó không thay đổi danh sách chặn Facebook. Quản lý/bỏ chặn tài khoản bằng trang cài đặt của Facebook.
- PiP theo video mới, kể cả khi bật chế độ giảm tác vụ phụ. Phát nền có thể bật riêng và được gỡ khi tắt tiện ích hoặc rời trang phù hợp.
- PiP được mở bằng nút Phát nổi; tiện ích không tự mở cửa sổ khi đổi tab.
- Tải clip hiện tại khi tìm được nguồn đúng clip, gồm định dạng progressive mới của Facebook. Nếu nguồn chưa được trang cung cấp, mở riêng Reel rồi thử lại. Quyền tải là tùy chọn; trạng thái tải được lấy từ Chrome.
- Yêu thích và ghi chú khả dụng trong Thư viện; thư mục, playlist, lọc nâng cao và tải hàng loạt vẫn có trong công cụ nâng cao. Thu thập link tải mặc định tắt; không chạy việc này chỉ vì bạn đang lướt video.
- Các mục Nhật ký chặn, Thư viện, Nâng cao, Nền tảng và Dữ liệu & chẩn đoán được thu gọn mặc định. Đăng ký danh sách từ URL đã ngừng hoạt động; danh sách từng nhập vẫn được giữ và có thể quản lý bằng JSON.
- Sao lưu cục bộ gồm cài đặt, thư viện, tùy chọn hiển thị/âm lượng, lịch sử đã xem và nhật ký chặn. Có xem trước khi nhập, giữ bản trước khôi phục và tiếp tục hoặc hủy lần khôi phục bị gián đoạn.

Việc tải hoàn tất không đồng nghĩa tiện ích đã kiểm chứng độc lập toàn bộ hình và tiếng. PiP/phát nền phụ thuộc khả năng và chính sách của trình duyệt. Đổi tab, đổi cửa sổ và thu nhỏ cửa sổ là các tình huống kiểm thử khác nhau.

Facebook áp dụng chặn cho hồ sơ được chọn. Những hồ sơ khác của cùng một người không tự động bị chặn; Syrin Next không mở rộng thao tác sang các hồ sơ chưa được chọn.

## Nâng cấp và dữ liệu

Với bản unpacked đang dùng, **thay nội dung trong cùng thư mục rồi bấm Reload** để giữ định danh tiện ích. Đổi thư mục hoặc gỡ rồi cài lại có thể tạo định danh mới; hãy xuất yêu thích và danh sách bỏ qua trước khi làm vậy. Đổi tên repo không tự chuyển bộ nhớ giữa hai định danh extension.

Gói beta mới có định danh cố định riêng; không dùng nó để ghi đè thư mục bản cũ chưa có key. Mã nguồn trong checkout không đổi key của bản đang nạp. Xem [cài đặt và chuyển dữ liệu beta](docs/ref/beta-install.md) để giữ lại thư viện, cài đặt và nhật ký cũ.

Syrin Next giữ dữ liệu cũ và tạo bản sao nâng cấp cục bộ. Thư viện ghi tuần tự và gộp thay đổi theo từng mục; dấu xóa được giữ lại để bản dữ liệu cũ không khôi phục mục đã bỏ. Chỉ áp dụng bản dữ liệu đã nhận đủ. Nếu vượt dung lượng hoặc ghi đồng bộ thất bại, dữ liệu vẫn ở máy và Cài đặt hiển thị trạng thái đó. Lưu vào Chrome Sync chưa bảo đảm máy khác đã nhận được dữ liệu. Các máy cần cùng nâng cấp; Auto Next cũ và bản phát triển dùng giao thức trước không đọc được bản dữ liệu mới.

Đọc [quyền riêng tư](PRIVACY.md). Bản chẩn đoán mặc định không chứa URL xem, tác giả, tiêu đề, mã tài khoản hay nội dung thông báo tự do.

Trong **Dữ liệu & chẩn đoán**, chọn **Xuất bản sao đầy đủ** để giữ dữ liệu trước khi chuyển bản cài. Nhập bản sao thay cài đặt và gộp danh sách, giữ mục đã có trên máy. Nhật ký nhập lại được đánh dấu riêng và không thực hiện chặn/bỏ chặn Facebook. Giới hạn file là 2 MB; quyền trình duyệt và file video đã tải không chuyển theo. Tải lại các tab video sau khi khôi phục.

[Hướng dẫn nhanh](help.html#vi) giải thích các nút, phím tắt `Alt + Shift`, mẫu tên file và cách báo lỗi. File sao lưu chứa dữ liệu riêng tư; chỉ gửi bản chẩn đoán đã xem lại khi báo lỗi.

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

`check` kiểm tra cú pháp ES2023 cho script runtime và tooling, manifest, `_locales`, khóa giao diện `ui.js` và liên kết file cục bộ (kể cả liên kết có `#`). Unit tests chạy các script sản phẩm trong DOM cô lập. Browser tests nạp extension vào Chromium với profile tạm, chặn mạng Facebook bằng trang kiểm thử và kiểm tra UI, luồng chặn, phát nền cùng Document PiP với luồng hình thật do fixture tạo. Các bài test không dùng tài khoản Facebook cá nhân.

Gói cài extension trong `dist/` được đóng gói tái lập (timestamp cố định, chuẩn hóa xuống dòng LF) và chỉ chứa các file runtime cùng tài liệu người dùng ở thư mục gốc (`README.md`, `PRIVACY.md`, `LICENSE`, `help.html`, `privacy.html`), không có tài liệu nghiên cứu nội bộ, dependency phát triển hay profile trình duyệt. Gói `test-kit` đóng gói thêm hướng dẫn thử song ngữ, hướng dẫn chuyển dữ liệu, phiếu phản hồi và checksum. Manifest giữ số phiên bản đã phát hành gần nhất cho đến khi có lệnh phát hành; nhãn development phân biệt bản đang sửa.

Đo lõi điều hướng trên fixture Chromium, so với baseline đã khảo sát:

```sh
node scripts/measure.mjs
```

Phép đo này cần commit `c080527` trong lịch sử local. Nó không đại diện cho CPU/RAM của Facebook thật hoặc một phiên xem dài.

## Trước phát hành công khai

Phải kiểm tra DOM Facebook hiện tại bằng tài khoản thử nghiệm và đối tượng được chọn rõ, các dạng Reel và ngôn ngữ hỗ trợ, hành vi khi mạng chậm, chuyển tài khoản, phiên xem dài, cập nhật từ bản cũ và quyền truy cập thực tế. Unit/browser fixtures không thay thế bước này. Đối chiếu khai báo dữ liệu trên cửa hàng trước khi xuất bản. Mã nguồn dùng giấy phép [MIT](LICENSE).

- [Phạm vi sản phẩm](docs/biz/product.md)
- [Kiến trúc và lưu trữ](docs/arch/runtime.md)
- [Kế hoạch xác minh beta hiện hành](docs/plan/beta-verification.md)
- [Kế hoạch và tiêu chí nghiệm thu đã hoàn tất](docs/plan/done/syrin-next.md)
- [Kết quả kiểm chứng](docs/research/syrin-next-verification.md)
- [Nhật ký thay đổi](CHANGELOG.md)
- [Lịch sử Auto Next](https://github.com/sovergarden-dev/syrin-next/blob/c0805277e57e22fc18ecb663e2da49696030a36e/README.md)

## English

Syrin Next is a Facebook-first Chrome extension for continuous Reels playback, scoped sponsored-content skipping and target-confirmed Facebook blocking. It includes optional PiP, background play, exact-source downloads and library tools. Its interface supports English and Vietnamese.

This is an unreleased development build. Load the folder containing `manifest.json` as an unpacked extension, or run the checks above before packaging. Keep the same unpacked-extension directory when updating if you want to preserve its identity and data. See the [English tester guide](docs/ref/beta-test.en.md), [data transfer guide](docs/ref/beta-install.md#english), [feedback form](docs/ref/beta-feedback.md), [privacy policy](PRIVACY.md) and [active beta verification plan](docs/plan/beta-verification.md) before public distribution.
