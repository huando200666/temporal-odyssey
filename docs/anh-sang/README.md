# Temporal Odyssey · Ánh sáng trên hành trình Rồng Tiên

![Mặt trời lặn trên vịnh, thuyền buồm và bóng người du hành](sunset.jpg)

Để ngắm cảnh này, vào **Huyền thoại Rồng Tiên**, chọn biểu tượng mặt trời lặn và đặt **Đồ họa** ở mức **Cao**. Đi về phía đông, tới bờ biển gần mảnh ký ức **Biển cả**. Kéo camera ngang tầm vai và xoay về phía thuyền buồm. Nhấn **Esc** hoặc nút tạm dừng để chuyển sang **Đêm trăng** ngay tại chỗ.

[Tải ZIP của nhánh thử nghiệm](https://github.com/huando200666/temporal-odyssey/archive/refs/heads/feature/rong-tien-adventure.zip) · [Hướng dẫn chạy trên máy](../rong-tien/README.md#chơi-thử-nhanh)

## Xem trước và sau

Các cặp ảnh dưới đây chụp từ cảnh WebGL ở mức Cao với cùng vị trí nhân vật, hướng nhìn, thời điểm chuyển động và khung hình 1280 × 720. Ảnh so sánh được chụp trực tiếp từ phần dựng cảnh, ẩn giao diện để dễ quan sát. Bản trước có mã `9f0a177`.

| Góc nhìn | Trước | Sau |
| --- | --- | --- |
| Bờ biển | ![Bờ biển cũ](water.jpg) | ![Bờ biển có sóng, phản chiếu và bóng đổ](sea-new.jpg) |
| Đường qua nhà sàn | ![Đường làng cũ](path.jpg) | ![Bóng tre trên đất và ánh đèn bên hiên](village-new.jpg) |

![Bóng trăng trên mặt biển và mảnh ký ức](seaNight.jpg)

## Logo và nhân vật

Màn chọn nhân vật dùng trực tiếp [logo dự án](../../static/assets/images/icons/icon-2.jpg), cùng tệp với trang đăng nhập. Ảnh gốc 1254 × 1254 được giữ nguyên. Các hiệu ứng ánh sáng trong môi trường 3D không làm đổi màu logo trên giao diện.

![Màn hình chọn nhân vật với logo Temporal Odyssey](Start.jpg)

| Hoàng hôn | Đêm trăng |
| --- | --- |
| ![Nhân vật nữ trong ánh chiều](Dusk.jpg) | ![Khung cảnh về đêm](Moon.jpg) |

![Bước qua cổng thời gian trong trò chơi](Play.jpg)

## Mức đồ họa

Màn hình chọn nhân vật và menu tạm dừng đều có nút đổi ánh sáng và đồ họa. Trình duyệt ghi nhớ hai lựa chọn riêng, độc lập với tiến độ học. Khi chưa từng chọn mức đồ họa, thiết bị dùng con trỏ cảm ứng chính bắt đầu ở mức Thấp. Các thiết bị còn lại bắt đầu ở mức Cao.

| Mức | Hiệu ứng |
| --- | --- |
| Thấp | Giảm số đa giác và độ phân giải, bỏ bóng động và các lượt hậu kỳ. Giữ màu trời, sóng, vệt sáng và bóng tiếp xúc dưới chân. |
| Cân bằng | Thêm bóng mềm, tán lá, quầng sáng, tia sáng theo phần bầu trời nhìn thấy và điều chỉnh màu. Mặt biển mô phỏng phản chiếu từ màu trời. |
| Cao | Thêm một camera phản chiếu cảnh ở mặt biển, bóng 2048 × 2048, làm tối khe tiếp xúc, thêm cỏ, làm mờ phông sau nhân vật lúc chọn và khi hội thoại. Giới hạn khung dựng ở khoảng 2,7 triệu điểm ảnh. |

Cảnh biển dùng phép phản chiếu qua mặt phẳng nước và biến dạng theo sóng. Khi camera ở sâu trong làng và quay khỏi biển, trò chơi bỏ qua lượt vẽ phản chiếu. Nếu trình duyệt thiếu bộ đệm màu số thực, hậu kỳ dùng bộ đệm 8 bit. Cảnh quan, nhân vật, trang phục và thuyền buồm đều được dựng cách điệu để kể truyền thuyết.

<details>
<summary>Giao diện điện thoại dọc</summary>

<img src="mobile.jpg" width="320" alt="Logo và nút đồ họa nằm phía trên nhân vật trên điện thoại">

</details>

## Kiểm thử

- Bản dựng tĩnh và đường dẫn con của GitHub Pages đã được thử cục bộ. Trình duyệt mô phỏng cảm ứng đã kiểm tra cần di chuyển, lưu vị trí, quay camera, mở video gốc và chuyển sang học qua video khi thiếu WebGL 2.
- [Bài thử toàn hành trình](../../test/ui/adventure-flow.cjs) đã hoàn tất ở mức Thấp trên bản nâng cấp trong quá trình tinh chỉnh hình ảnh. Đã phát phim gốc ở tốc độ thường, lấy đủ ba mảnh, trả lời sai rồi đúng, nhận ba thẻ và quay về bản đồ. Tải lại kết quả vẫn giữ 145 XP và 5 lượt.
- [Bài thử giao diện đồ họa](../../test/ui/adventure-lighting.cjs) kiểm tra logo, ba chế độ ánh sáng, đổi mức đồ họa, tải lại và hai chiều màn hình. Chạy bằng Node.js với Playwright và Chromium hỗ trợ WebGL 2 sau khi khởi động máy chủ xem thử.
- Đã đổi liên tục Thấp → Cao → Cân bằng → Cao → Thấp ngay ở biển. WebGL trả về khung hình hợp lệ ở cả năm lần. Bộ đếm hình học và texture của Three.js về 0 sau khi giải phóng cảnh.

### Hiệu năng đo trên máy thử

Chromium chạy WebGL 2 qua SwiftShader trên CPU. Mẫu ngắn lấy 10 khung hình khi nhân vật nữ đi từ cổng vào làng, sau 2 khung khởi động. Mỗi khung có đọc lại một điểm ảnh để đợi quá trình vẽ hoàn tất. Số lệnh vẽ và tam giác tính cả các lượt tạo bóng và hậu kỳ ở khung cuối.

| Mức | Vùng nhìn | Bộ đệm chính | Lệnh vẽ | Tam giác | FPS mẫu |
| --- | --- | --- | --- | --- | --- |
| Thấp | 390 × 844 | 296 × 641 | 118 | 136.428 | 4,98 |
| Cân bằng | 1280 × 720 | 1280 × 720 | 295 | 726.488 | 0,75 |
| Cao | 1280 × 720 | 1676 × 943 | 311 | 817.824 | 0,82 |

Các mức cao chạy rất chậm khi chỉ có CPU. Tải máy thay đổi giữa các lần đo nên mẫu ngắn này không đủ để xếp hạng hai mức cao. Chưa xác nhận mục tiêu 30 FPS trên điện thoại hay 60 FPS trên máy tính có GPU. Cần đo thêm khi nhìn ra biển vì phản chiếu ở mức Cao dùng thêm một lượt dựng cảnh.

### Mã nguồn

- [Ánh sáng](../../static/js/adventure/lighting.js) điều khiển bầu trời, nguồn sáng, sương, bóng và hậu kỳ.
- [Ven biển](../../static/js/adventure/coast.js) dựng thuyền, đảo, chuyển động nước và camera phản chiếu.
- [Vật liệu](../../static/js/adventure/craft.js) tạo ánh kim, hoa văn mặt cổng và đom đóm. [Thảm thực vật](../../static/js/adventure/foliage.js) dựng thêm các lớp lá và cỏ.
- [Thế giới](../../static/js/adventure/world.js) phối hợp các lớp cảnh. [Mô hình](../../static/js/adventure/models.js) định hình trang sức và trang phục.
