# Kiểm thử demo Rồng Tiên

Báo cáo dưới đây ghi lại bản đầu tiên. [Xem kết quả của bản nâng cấp đồ họa](../anh-sang/README.md#kiểm-thử).

Kiểm thử cục bộ trên Linux, Chromium Headless 143 với WebGL 2 qua SwiftShader, Playwright, Python 3.12, FastAPI và SQLite cách ly. Không dùng tài khoản cá nhân hay ghi dữ liệu lên hệ thống đang hoạt động. Không phát hành lên Pages hoặc thay thế Apps Script của người dùng.

## Kết quả

**Luồng khách đã đi hết màn với phim gốc ở tốc độ thường.** Từ 120 XP và 5 lượt, sau khi chọn sai rồi chọn đúng, người chơi có 145 XP, 5 lượt, ba thẻ và một lượt Huyền Thoại được ghi nhận. Tải lại, vào xem kết quả và quay lại bản đồ vẫn có 145 XP và nút đầu tiên ở trạng thái hoàn thành.

| Hạng mục | Quan sát |
| --- | --- |
| 1. Tài khoản | Đăng ký một người dùng thử cục bộ qua API, đăng nhập lại qua giao diện FastAPI. Tải hồ sơ thành công. Chưa đăng nhập vào dịch vụ thật. |
| 2–4. Khách và hai lựa chọn | Đã chạy luồng khách qua trang xác thực, bản đồ và liên kết sâu. Học qua video mở trình phát gốc. Nhập vai tải Three.js theo yêu cầu. Khi tắt cờ, nút 3D biến mất và màn cũ mở được. |
| 5–6. Điều khiển | WASD được kiểm tra bằng phím W và thay đổi tọa độ. Kiểm tra E, Esc, kéo chuột và dẫn đường. Trên trình duyệt mô phỏng cảm ứng, thao tác vuốt và joystick hoạt động, vị trí chuyển từ [0,14] tới [0,5.145]. Chưa xác minh đầy đủ đa chạm và giữ Shift trên phần cứng thật. |
| 7. NPC | Có thể tới NPC, dự đoán, nhận nhiệm vụ và phát phim. Không có bước thanh toán. |
| 8. Video | Dùng canh-a-720p.mp4 từ kho gốc, đối chiếu đúng Git blob ea5fdfec1c2834f68cf3a1fdbbeabbaf8f08e5e5. Đo 189,219 giây, H.264 1280×720 và AAC, không có track phụ đề riêng. Tệp không thay đổi. Đã phát tới ended cả với bộ lưu khách và bộ lưu FastAPI. |
| 9–11. Thoát, tiếp tục, tua | Tua gần hết ngay sau khi phát bị chặn. Khách đóng và tải lại sau 3,60 giây, phát tiếp rồi tua lùi để kiểm tra hợp khoảng. Tài khoản lưu ở 7,45 giây, sau khi tải lại phim đang chạy ở 9,12 giây khi đọc lần kế tiếp. Không mở vật phẩm trước khi xem xong. |
| 12. Lỗi phim | Chặn yêu cầu MP4 trong Playwright. Nút Thử lại xuất hiện. Cho phép lại yêu cầu, phim chạy qua 2,56 giây và vẫn ghi chưa hoàn thành. |
| 13–15. Vật phẩm, thử thách, thưởng | Đã đi tới trứng, núi, biển, trở lại người hướng dẫn, chọn một phương án sai rồi đáp án đúng. Kết quả có 3 sao, 3/3 ký ức và 3 thẻ. |
| 16–17. Gửi lặp và tải lại | FastAPI nhận ba yêu cầu trả lời đúng đồng thời trong bài kiểm thử riêng, tổng thưởng 25 XP và một mục complete. Khách tải lại không nhận thêm XP. Apps Script vượt bài kiểm thử lệnh trên bộ mô phỏng Sheets. |
| 18–19. Giao diện và hiệu năng | Kiểm tra màn 3D ở 1280×720, 900×520, 390×844 và 844×390. Xem phép đo bên dưới. |
| 20. GitHub Pages | Dựng cả hai cấu hình. Kiểm tra local dưới /project/, hash, đường dẫn tệp, tải lại, chuyển từ nhập vai sang video gốc. Luồng giao tiếp Apps Script thật chưa kiểm thử. |
| 21. WebGL | Cho canvas trả về null. Lựa chọn Học qua video hiển thị thay cho màn 3D. |
| 22. Hồi quy | guest-smoke và landing-smoke đạt. journey-smoke và pages-smoke ban đầu báo HTTP 404 ở MP3 vì bản làm việc kiểm thử không có nhạc. Chạy lại với tùy chọn nhạc tắt từ đầu thì đạt, bao gồm kiểm tra 33 nút bản đồ. Không xác nhận phát nhạc nền. Tệp nhạc trên Git vẫn được kế thừa từ phiên bản gốc. |

Lượt chạy tự động ban đầu dùng bộ dựng hình phần mềm ở mức cân bằng quá chậm, dừng trước khi tới biển. Đã chia bước mô phỏng di chuyển và tăng thời gian chờ. Bài kiểm thử toàn luồng cuối cùng chạy mức thấp và không thay đổi tốc độ hoặc giả lập sự kiện kết thúc phim.

![Mảnh ký ức](memory-0.jpg)
![Thử thách dùng câu hỏi gốc](quiz.jpg)
![Kết quả sau hai lần trả lời](result.jpg)

## Hiệu năng và tài nguyên

Đo cảnh di chuyển từ cổng vào làng bằng 12 khung hình liên tiếp ở mỗi mức, bỏ 2 khung đầu. Mỗi khung gọi readPixels để chờ hoàn thành, nên phép đo gồm cả chi phí đồng bộ. Các thử nghiệm khác cũng đang chạy trên máy. Đây là mẫu chẩn đoán ngắn bằng phần mềm, không thể suy ra FPS của GPU điện thoại hoặc máy tính thật.

| Đồ họa | Vùng nhìn | Bộ đệm | FPS mẫu | Lệnh vẽ ở khung cuối | Tam giác |
| --- | --- | --- | ---: | ---: | ---: |
| Thấp | 390×844 | 296×641 | 9,43 | 114 | 113.698 |
| Cân bằng | 1280×720 | 1280×720 | 0,87 | 154 | 311.704 |
| Cao | 1280×720 | 1280×720 | 0,75 | 154 | 311.704 |

Bộ đếm geometry/texture của renderer từ 19/0 ở mức thấp và 17/1 ở hai mức còn lại đều trở về 0/0 sau dispose. Không còn phần tử gốc của màn sau khi thoát. Chưa đo heap dài hạn hoặc bộ nhớ GPU bằng công cụ hệ điều hành. Mục tiêu 30 FPS điện thoại và 60 FPS máy tính chưa được xác nhận. Cần đo thêm trên thiết bị thật khi đi xuyên rừng và khi trở lại từ video.

## Cách tái kiểm tra

Từ thư mục gốc đã cài thư viện Python, chạy các lệnh sau trong môi trường thử riêng.

```sh
python -m unittest discover -s test/ui -p '*_test.py'
node test/ui/adventure-gas.cjs
node test/ui/gas-progress.cjs
node scripts/build-pages.cjs dist/pages-api
node scripts/build-pages.cjs dist/pages-gas --gas
```

Các bài Python dùng cơ sở dữ liệu tạm. Bài kiểm tra đồng thời điều khiển đồng hồ mô phỏng ở tầng API, độc lập với lần xem phim thật trong trình duyệt. Dùng Node.js có gói playwright, Chromium hỗ trợ H.264 và WebGL 2. Có thể đặt TEMPORAL_PLAYWRIGHT tới module và TEMPORAL_CHROMIUM tới tệp thực thi.

- Cửa sổ thứ nhất chạy `node scripts/preview-adventure.cjs`.
- Cửa sổ thứ hai chạy `node test/ui/adventure-flow.cjs`. Dành ít nhất bốn phút vì bài này phát phim nguyên tốc độ. Ảnh được ghi tại _shots_adventure.
- Chạy thêm từng bài có sẵn bằng Node.js trong test/ui gồm guest-smoke.cjs, journey-smoke.cjs, landing-smoke.cjs và pages-smoke.cjs. Dùng bản checkout đủ tài nguyên khi kiểm tra âm thanh.

## Giới hạn và việc cần làm trước phát hành

- Đây là bản 3D cách điệu dùng mô hình sinh bằng mã, không có GLB quét thực hoặc hoạt cảnh ghi chuyển động. Bản đồ, góc máy và số loại vật phẩm còn có chi tiết riêng cho chương đầu. NPC dùng thoại cố định. Chưa tích hợp gia sư AI vào NPC.
- Chưa kiểm thử trên iOS Safari, Android vật lý, PostgreSQL, máy chủ Google Apps Script trực tuyến hoặc mạng di động yếu. Phụ đề riêng cần nguồn được duyệt. Điều khiển toàn màn hình, âm lượng phụ thuộc trình duyệt.
- Mốc xem dựa vào HTMLMediaElement, nhịp gửi và thời gian trên máy chủ. Đây là kiểm tra luồng học, chưa bảo đảm chống giả mạo toàn diện. Mất kết nối, tắt đột ngột hoặc làm mới ngay khi gửi có thể làm mất vài giây gần nhất. Khách có thể sửa bộ nhớ cục bộ. Không dùng điểm khách để xét thành tích chính thức.
- Thuật toán dẫn đường theo lưới có thể cần người chơi bước ra khoảng trống nếu mắc ở góc hẹp. Đường tới các mục tiêu đã được kiểm tra trong lượt hoàn thành. Cần chơi thử nhiều hướng tiếp cận và thử xoay camera ở sát chướng ngại vật.
- Không thay đổi quy tắc thanh toán và cộng điểm chung của dự án cũ. Đường API cập nhật hồ sơ và cơ chế điểm cũ nên được rà soát riêng trước khi dùng bảng xếp hạng có giá trị thực. Chưa có bảng thống kê tập trung.
