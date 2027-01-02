# Bàn giao Dòng thời gian và người du hành

Bản nâng cấp từ a1cb5cc trên nhánh feature/timeline-chibi-uneti. [Mở web](https://huando200666.github.io/temporal-odyssey/#/timeline). Chọn chơi khách hoặc đăng nhập. Vào Chương 01, chọn Nguồn cội, Lạc Long Quân & Âu Cơ rồi bắt đầu. Chạm nút Người du hành ở đầu trang để đặt tên, chọn mẫu và kéo xoay nhân vật.

[Đối chiếu trước khi sửa](../TIMELINE-AUDIT.md) · [Dòng thời gian](timeline-desktop.webp) · [Điện thoại](timeline-390.webp) · [Sự kiện](chapter-desktop.webp) · [Chương trên điện thoại](chapter-390.webp) · [Chọn nhân vật](scene-selection.webp) · [Trong game](scene-gameplay.webp)

## Thay đổi

- static/index.html, static/js/app.js, static/cleanup.js, static/js/timeline*.js và static/css/timeline.css bổ sung trang giai đoạn, nhóm sự kiện, kho văn hóa và đường dẫn cũ. 12 thẻ dùng 12 ảnh bìa. Mỗi trong 62 mục có một ô ảnh riêng. Trạng thái dựa trên hồ sơ và bản lưu nhập vai của đúng tài khoản.
- scripts/build-timeline.cjs đọc nguyên dữ liệu EVS và mã video cũ. 61 ID cũ gồm 33 Huyền Thoại, cộng một thẻ giới thiệu Kinh Dương Vương đang phát triển. 44 mục trong các chương và 18 mục văn hóa. Không có migration phá vỡ bản lưu. Câu hỏi, phim, điều kiện mở, tài khoản và cách tính XP được giữ lại.
- static/js/avatar-select.js, static/js/adventure-entry.js và adventure/{engine,world,ui,travelers,style} tích hợp hai GLB. [Quyền và cách dựng](../../static/assets/avatars/LICENSE.md) · [Nguồn minh họa](../../static/assets/images/chapters/ASSETS.md).
- static/api-layer.js dùng hàm xác thực hiện hành khi bộ hẹn giờ chạy. gas/static-pages.js lưu lựa chọn qua journal_add với XP bằng 0. scripts/build-pages.cjs đổi phiên bản bộ nhớ đệm của lớp kết nối Pages.
- Dùng `git diff --name-only a1cb5cc...feature/timeline-chibi-uneti` để xem toàn bộ danh sách tệp.

## Kiểm thử trên Windows

Chromium 161.0.8219.4 chạy không cửa sổ. WebGL 2 qua ANGLE, AMD Radeon Graphics, Direct3D 11. [Báo cáo giao diện](smoke-report.json) và [báo cáo mô hình](traveler-report.json) được xuất từ trình duyệt. Ảnh giao diện và các góc nhân vật được chụp từ game hoặc trình dựng Three.js. Không có số liệu điện thoại vật lý.

| Phạm vi | Kết quả |
| --- | --- |
| Desktop, tablet, dọc và ngang, nhỏ nhất 320 px | Đủ bốn thẻ trên desktop, cuộn phím và vuốt, không tràn trang ở kích thước kiểm tra |
| 12 chương | Mở từng thẻ, so danh sách theo tab, kiểm tra chi tiết và nút của 44 mục, kiểm tra tách truyện dân gian |
| Khách | Chọn và lưu nhân vật, vào 3D, điều khiển, tạm dừng, tải lại, thoát, trở về chương |
| Tài khoản mô phỏng Apps Script | Khôi phục lựa chọn từ nhật ký sau khi bỏ bản lưu cục bộ, XP giữ nguyên, không gọi cấp điểm hay trừ lượt |
| Màn Rồng Tiên | Video gốc 189 giây, thử tua vượt đoạn, thoát rồi tiếp tục, 38 nhiệm vụ, thử lại, tìm sử liệu, hoàn thành và chơi lại. Khách từ 120 lên 145 XP đúng một lần |
| Cảm ứng mô phỏng | Cần điều khiển làm thay đổi tọa độ lưu sau khi tạm dừng. Đã gửi thao tác vuốt camera. Máy thiếu WebGL 2 chuyển sang video |
| Máy chủ | Ba kiểm thử API Python trên cơ sở dữ liệu tạm, kiểm thử trạng thái học và Sheets mô phỏng đều đạt |

Đo cảnh bằng adventure-measure.cjs trong quá trình tích hợp, mẫu 10 khung hình sau khởi động. Thời gian đầu gồm nạp và dựng trong môi trường cục bộ. Đây là số đo ngắn, chưa đủ kết luận tốc độ ổn định.

| Mức | Bộ đệm hình | FPS | Lần vẽ | Tam giác | Khung đầu (ms) |
| --- | --- | ---: | ---: | ---: | ---: |
| Thấp | 296 × 641 | 98,6 | 97 | 137678 | 2602 |
| Vừa | 1280 × 720 | 54,9 | 345 | 774956 | 2970 |
| Cao | 1676 × 943 | 25,5 | 361 | 866292 | 1261 |

Chế độ cao chưa đạt mục tiêu 60 FPS trên máy đo. Nên chọn mức thấp khi máy chậm. Cần đo dài hơn trên Android và iOS thật, kiểm tra camera và nhiệt độ thiết bị trước khi công bố ngưỡng 30 FPS di động. Mô hình nam 9582 tam giác, nữ 10614, mỗi mẫu 17 xương và 7 clip. Kiểm thử riêng ghi nhận một lần vẽ khi hiển thị một nhân vật, 0 hình học và 0 texture sau giải phóng.

## Chạy lại và mở rộng

Dùng Node.js và Chromium với Playwright. Có thể đặt TEMPORAL_PLAYWRIGHT và TEMPORAL_CHROMIUM nếu cài ở đường dẫn riêng. Chạy các lệnh từ thư mục gốc.

```sh
node scripts/build-timeline.cjs
node scripts/build-avatars.mjs
node scripts/preview-adventure.cjs
```

Giữ máy chủ ở cổng 8093. Trong cửa sổ thứ hai chạy lần lượt các lệnh bên dưới. Bản thử dùng bộ kết nối Apps Script với dữ liệu tài khoản mô phỏng.

```sh
node scripts/build-pages.cjs dist/preview --gas
node test/ui/timeline-smoke.cjs
node test/ui/timeline-compat.cjs
node test/ui/timeline-touch.cjs
node test/ui/traveler-render.cjs
node test/ui/adventure-flow.cjs
node test/ui/adventure-measure.cjs
node test/ui/adventure-study.mjs
node test/ui/adventure-gas.cjs
python -m unittest discover -s test/ui -p "*_test.py"
```

Khi thêm nội dung, khai báo ID bền vững, nhóm, ảnh, nguồn, mốc và độ chắc chắn trong scripts/build-timeline.cjs. Thêm cấu hình nhiệm vụ và điều kiện mở trong nguồn game sau khi duyệt. Chạy lại bộ sinh, cập nhật kiểm tra số lượng, kiểm tra tiến độ của bản lưu cũ. Mỗi câu chuyện chỉ có một ID thưởng kể cả khi trải dài nhiều chương.

Để phát hành, giữ giá trị TEMPORAL_GAS_WEBAPP đang triển khai, chạy `node scripts/build-pages.cjs dist/publish --gas`, chép nội dung dist/publish vào worktree gh-pages, bảo toàn tài nguyên cũ và 404.html, kiểm tra diff rồi đẩy commit thông thường. Nếu cần quay lại, dùng git revert với commit phát hành trên gh-pages. Bản trước là 14a5834. Không cần xóa dữ liệu người chơi.

## Giới hạn

- Lạc Long Quân & Âu Cơ là màn nhập vai 3D hiện có. Các bài mở khác giữ cách chơi cũ. Chiến Trận, Triều Đại và các mục chưa có bài hoàn chỉnh tiếp tục theo trạng thái cũ. Chương 11 và 12 chưa có bài riêng.
- Niên đại phân chương theo đề cương dự án. Nội dung cũ chưa qua thẩm định sử học độc lập toàn bộ. Ảnh chibi có thể chứa chi tiết cách điệu, không dùng làm tư liệu. Không phát hành toàn văn bản dịch sử ký.
- GitHub Pages giữ TEMPORAL_SHEETS_CHAPTER tắt như trước. Tiến độ 3D lưu tại thiết bị theo tài khoản. Muốn đồng bộ tiến độ và XP 3D lên Sheets cần xuất bản đúng trình xử lý chương trước khi bật cờ. Lựa chọn nhân vật dùng nhật ký hiện có, hồ sơ máy chủ trả 60 dòng gần nhất. Nếu đã trôi khỏi danh sách, máy mới cần chọn lại. Chưa kiểm tra bằng tài khoản thật hoặc mạng di động chập chờn.
- Logo trường lấy từ website chính thức. Dự án chưa có giấy phép riêng cho nhãn hiệu do trường cung cấp.
