# Temporal Odyssey · Huyền thoại Rồng Tiên

> Hướng dẫn cho bản thử nghiệm ban đầu. Xem [Chương 01 hiện tại, quy trình triển khai và báo cáo kiểm thử](../chuong-01/README.md) để dùng phiên bản học theo sử liệu.

Bản thử nghiệm miễn phí cho màn Lạc Long Quân và Âu Cơ. Nhánh `feature/rong-tien-adventure` dựa trên `67b21f364bc3a9fb83760e067fb5fae629b7c1a5`. Đây là truyền thuyết dân gian. Nhà sàn, phục trang và phong cảnh là hình ảnh tái dựng cách điệu. Người giữ ký ức cùng các mảnh ký ức là chi tiết trò chơi hư cấu.

[Xem nâng cấp ánh sáng, ảnh trước và sau cùng kết quả kiểm thử mới](../anh-sang/README.md)

![Chọn nhân vật trên máy tính](../anh-sang/Start.jpg)

## Chơi thử nhanh

1. Tải [ZIP của nhánh thử nghiệm](https://github.com/huando200666/temporal-odyssey/archive/refs/heads/feature/rong-tien-adventure.zip), giải nén và mở thư mục chứa `main.py`.
2. Nếu có Node.js 20 trở lên trên Windows, mở `Choi-thu.cmd`. Trên hệ điều hành khác, chạy `node scripts/preview-adventure.cjs` từ thư mục gốc. Máy chủ chỉ lắng nghe trên máy hiện tại. Thư mục đầu ra là `dist/preview`.
3. Mở [trang thử trên máy](http://127.0.0.1:8093/#/adventure/laclong), chọn **Chơi ngay**. Trên bản này hãy dùng hồ sơ khách vì máy chủ tĩnh không xử lý tài khoản. Dừng bằng Ctrl+C trong cửa sổ lệnh.
4. Nếu đang ở bản đồ **Huyền Thoại**, chọn nút đầu tiên rồi chọn **Nhập vai khám phá · 3D**. Nút **Học qua video** giữ luồng kể chuyện và câu hỏi cũ.

| Thiết bị | Di chuyển và nhìn | Tương tác |
| --- | --- | --- |
| Máy tính | WASD, giữ Shift để chạy. Kéo chuột xoay, lăn để thay khoảng cách. | E để dẫn đường hoặc tương tác. J mở nhật ký, B mở túi. Esc tạm dừng. |
| Điện thoại | Cần trái để đi, vuốt phần cảnh bên phải để xoay, giữ biểu tượng chạy. | Chạm nút vàng. Dùng các biểu tượng nhật ký, túi và tạm dừng ở phía trên. |

Chọn nhân vật rồi đi tới người đội nón. Nếu chưa rõ hướng, dùng **Dẫn đường**. Khi đến gần, bấm **Trò chuyện** rồi **Hãy kể cho tôi nghe**. Phim chính dài 3 phút 09 giây. Sau khi xem, đến ba địa điểm, nhận từng mảnh rồi quay lại người giữ ký ức. Đáp án sai có thể thử lại hoặc xem lại phim. Hoàn thành mở ba thẻ, ghi nhật ký và cho phép chuyển tới Sự tích bánh chưng bánh dày theo quy tắc lượt chơi sẵn có. Màn nhập vai không trừ lượt.

![Hai lựa chọn trên bản đồ](Map.jpg)
![Làng cổ từ cổng thời gian](../anh-sang/Play.jpg)
![Hội thoại với người giữ ký ức](Keeper.jpg)

[Chọn nhân vật trên điện thoại](mobile-select.jpg) · [Điện thoại dọc](mobile-game.jpg) · [Điện thoại ngang](mobile-land.jpg) · [Kết quả kiểm thử và giới hạn](TESTS.md)

## Chạy với backend

Cần Python 3.11 hoặc 3.12 và môi trường ảo. Ví dụ cho PowerShell từ thư mục gốc.

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Trên macOS hoặc Linux có thể thay lệnh tạo môi trường bằng `python3 -m venv .venv` và dùng `.venv/bin/python`. Mở [bản đồ](http://127.0.0.1:8000/map/myth) hoặc [màn 3D](http://127.0.0.1:8000/adventure/laclong). Có thể đăng ký hoặc đăng nhập bằng tài khoản của chính máy chủ này. Dữ liệu phát triển mặc định nằm trong SQLite. Cần giữ khóa ký máy chủ ổn định nếu muốn phiên đăng nhập còn hiệu lực sau khi khởi động lại.

## Triển khai

Bản thử này chưa được phát hành. Sao lưu cơ sở dữ liệu và giữ bản phát hành hiện tại để có thể quay lui. Thử trên bản sao có cùng thiết lập trước khi đưa lên trang thật. Không ghi đè nhánh gh-pages bằng một bản dựng chưa cấu hình tài khoản.

- **FastAPI phục vụ cùng miền**. Cài `requirements.txt`, chạy `main:app` như Procfile hiện tại. Đặt `ENV=production`, PostgreSQL trong `DATABASE_URL`, `SECRET_KEY`, `ADMIN_KEY` riêng đủ mạnh cùng `ALLOWED_HOSTS` và `ALLOWED_ORIGINS` phù hợp ở máy chủ. Không bật tài khoản mẫu. Khởi động sẽ tạo thêm bảng `adventure_progress` qua `init_db()`. Không có lệnh xóa hay chuyển dữ liệu cũ.
- **Pages với FastAPI**. Đặt URL HTTPS của API vào `window.TEMPORAL_API_BASE` trong `static/runtime-config.js` và cho phép origin Pages ở backend. Chạy `node scripts/build-pages.cjs dist/pages-api`. Phát hành riêng nội dung thư mục sinh ra, gồm cả .nojekyll, theo quy trình Pages của dự án. Thử đường dẫn `/temporal-odyssey/#/adventure/laclong`. Khi không cấu hình API, dùng khách.
- **Pages với Google Apps Script như trang đang chạy**. Mã cầu nối trong `gas/static-pages.js` dựa trên bản gh-pages đã kiểm tra, bỏ URL mặc định. Chạy `node scripts/adventure-config.cjs`, kiểm tra cột J của Users còn trống hoặc mang tên adventures_json. Cập nhật dự án Apps Script hiện có từ `gas/Code.gs`, tạo phiên bản triển khai mới trên đúng bảng tính. Không chạy lại setup trên cơ sở dữ liệu đang dùng. Đặt `window.GAS_API_URL` trong runtime-config.js thành URL Web App kết thúc bằng /exec và để TEMPORAL_API_BASE trống. Chạy `node scripts/build-pages.cjs dist/pages-gas --gas`. Gói này gồm bộ nối và kho quiz tĩnh. Kiểm tra tài khoản, phim, lưu và bản đồ trên staging rồi mới phát hành. Không trộn token của hai hệ thống.
- **Tắt tính năng**. Đặt `window.TEMPORAL_ADVENTURE = false` trong runtime-config.js và dựng lại nếu chạy Pages. Giao diện bỏ lựa chọn 3D, dữ liệu vẫn còn. Cờ giao diện không chặn API riêng tại máy chủ.

## Kiến trúc và dữ liệu

| Thành phần | Trách nhiệm |
| --- | --- |
| `static/js/app.js`, `journey-map.js` | EVS, CATS, cửa sổ thông tin và router của SPA. Trạng thái bản đồ dựa trên event_progress và mục complete của nhật ký. |
| `adventure-entry.js` | Xác định màn có hỗ trợ, kiểm tra WebGL 2, nạp động module sau khi người chơi chọn, cô lập CSS bằng Shadow DOM, tháo tài nguyên khi rời màn. |
| `adventure/laclong.json` | Vị trí, giới hạn, NPC, nhiệm vụ, quy tắc xem, vật phẩm, thẻ, khóa sang EVS, thưởng và đích tiếp theo. |
| `world.js`, `models.js` | Địa hình, nhà sàn, cây, 100 trứng, cổng đồng, vách núi, nước, mây, nhân vật khớp nối. Ba nhân vật được sinh tại chỗ bằng hình học Three.js. Không cần tải GLB hay dịch vụ dựng hình. |
| `controls.js` | Chuột, phím, đa chạm, camera, tìm đường theo lưới cùng hàm va chạm với điều khiển tay, bản đồ nhỏ. |
| `engine.js`, `ui.js`, `style.css` | Điều phối nhiệm vụ, NPC, HUD, tương tác, hội thoại, kết quả, nhật ký và thẻ. |
| `video.js`, `audio.js` | Video HTML5, mốc xem, xử lý lỗi, Web Audio cho hiệu ứng. Nền nhạc cũ do background-music.js quản lý. |
| `progress.js`, `adventure.py`, `gas/Code.gs` | Trình tự lệnh, tiến độ khách và tài khoản, xác thực mở khóa, sổ XP và phép đo cục bộ. |

Mã 3D nằm trong `static/js/adventure/`. Three.js r170 được lưu kèm giấy phép MIT trong vendor. Ảnh chân dung lấy từ atlas có sẵn của dự án. Các mô hình, shader, màu bề mặt, chuyển động khớp và hiệu ứng âm thanh được viết cho màn này. Không có tài nguyên game thương mại bổ sung.

Phim lấy trực tiếp từ `EVS.laclong.vidUrl`, tức cảnh A trong `static/assets/videos/demo/lac-long-quan-au-co/optimized/`. Cảnh B và C vẫn là video giải thích các nhánh sai trong phần học cũ. Câu hỏi cuối lấy từ `scene` và `choices` của EVS, đảo thứ tự hiển thị, chấm theo chỉ số gốc. Kho câu hỏi phụ `data/quiz_bank.json` và quy tắc 2/3 của quiz cũ không đổi. Nhánh nhập vai dùng một thử thách riêng theo yêu cầu. Nội dung giải thích dựa trên truyện và đáp án đúng sẵn có. Cần người phụ trách chuyên môn duyệt thêm lời thoại, hình ảnh phục dựng và diễn giải hai tiếng “đồng bào” trước khi dùng trong lớp.

### Trạng thái và phần thưởng

- Khách dùng `temporal.adv.laclong` trên cùng origin. Tổng XP, lượt chơi, nhật ký và trạng thái bản đồ vẫn dùng `temporal_guest_profile_v1`. Khi chuyển sang tài khoản trống, người chơi có thể tự chọn mang theo nhân vật và vị trí. Tiến độ phim, điểm, thẻ và mảnh phải lấy lại trên máy chủ. Không tự hợp nhất hai sổ điểm.
- FastAPI dùng POST `/api/adventure/laclong` với Bearer token và các lệnh load, start, save, accept, play, pulse, collect, answer. Phía máy chủ kiểm tra phiên, vị trí trong biên, khoảng cách, thứ tự, mốc phát và đáp án. Cặp tài khoản và màn là khóa chính. Kiểm tra phiên bản dòng và cập nhật trong cùng giao dịch ngăn trao thưởng trùng khi gửi đồng thời. Đã hoàn thành hoặc nhận XP truyện trước đó thì lượt nhập vai ghi nhận 0 XP. Cơ chế thưởng độc lập của luồng cũ vẫn giữ nguyên.
- Apps Script xử lý action adventure dưới khóa ghi của doPost, lưu JSON và XP cùng dòng Users. Sheets thiếu giao dịch liên bảng nên vẫn cần đối soát nếu lỗi giữa lúc lưu Users và ghi Journal.
- Trong lần đầu, miền được xem là hợp liên tục từ 0 đến mốc xa nhất. Trình phát đọc `video.played`, kiểm tra thời gian trôi, cấm tua qua mốc, cho phép tua lại. Mỗi khoảng mới được hợp vào đúng một khoảng không trùng. Nhịp lưu 4 giây. Đóng hoặc tạm dừng cũng gửi mốc. Muốn hoàn thành phải có ended và mốc trong sai số 0,15 giây so với thời lượng phim đã đo. Chỉ khi đó mới mở khóa vật phẩm. Trình duyệt và máy chủ không chứng minh được người thật đang chú ý xem.
- Bộ đếm `temporal.measures.laclong` lưu trên máy theo lượt mở, bắt đầu, xem xong, mảnh, trả lời trước và sau, hoàn thành, thời gian hoạt động và bước rời màn. Dự đoán đầu vào là tự nguyện. Không gửi thống kê lên dịch vụ phân tích. Khi so sánh, cần tính cả lượt tiếp tục và phân biệt câu trả lời đầu tiên với số lần thử.
- NPC dùng hội thoại biên soạn. Chatbot hiện có của nền tảng vẫn giữ riêng. Không gửi lời thoại hay dữ liệu tài khoản tới dịch vụ AI mới.

## Thêm màn tiếp theo

1. Dùng một khóa EVS chưa bị khóa có phim và câu hỏi đã được duyệt. Sao chép laclong.json sang tên khóa mới. Đo thời lượng từ tệp gốc, đặt chỉ số đáp án đúng trước khi đảo, giữ XP khớp với EVS. Cập nhật tên, nhiệm vụ, vị trí, thẻ và khóa next.
2. Đăng ký khóa tại adventure-entry.js, LEVELS trong adventure.py và scripts/adventure-config.cjs. Đồng bộ Code.gs nếu dùng GAS. Thêm nút bản đồ và điểm vào trong openEv cho màn đã duyệt.
3. Kiểm tra lại vị trí và khoảng tiếp cận. Mẫu hiện có gắn với bản đồ bờ biển và ba loại mảnh. Bối cảnh khác cần hàm dựng cảnh mới, cập nhật minimap, nhãn, CSS, vị trí khởi đầu, trường phản hồi, cùng các phần đặc thù trong ui.js và engine.js.
4. Kiểm thử lại cả hai luồng học, đăng nhập, dữ liệu khách, phim, lỗi mạng, thưởng lặp và điều hướng ngược trước khi mở cờ. Hiện chỉ có màn laclong được bật.

## Danh sách thay đổi

Xem [tệp thêm và sửa](FILES.md). Không xóa tệp có sẵn. Các nhánh main và gh-pages không nằm trong phạm vi phát hành của lần thử này.
