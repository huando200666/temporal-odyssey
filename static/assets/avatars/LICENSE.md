# Người du hành UNETI

Hai nhân vật do scripts/build-avatars.mjs dựng cho Temporal Odyssey. Phần hình học mới, tọa độ UV, rig và hoạt ảnh gốc được cung cấp theo [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

Biểu trưng trên ngực trái lấy từ [tệp của UNETI](https://uneti.edu.vn/wp-content/uploads/2024/07/cropped-logo-nen-trang-1.png). Quyền đối với biểu trưng vẫn thuộc chủ sở hữu. Biểu trưng trong uneti-official.png, uniform-atlas.png và hai GLB không thuộc CC0. Chưa có văn bản xác nhận quyền sử dụng riêng hoặc sự bảo trợ của trường. Khi dùng lại ngoài dự án, cần kiểm tra quyền hoặc thay vùng logo trong atlas. Quần và giày là lựa chọn minh họa.

## Dựng và sử dụng lại

Chạy `node scripts/build-avatars.mjs` từ gốc dự án để xuất male.glb, female.glb và manifest.json. Mỗi GLB chứa một mesh có skin, một vật liệu PBR, màu đỉnh, một PNG 1024 × 1024, hướng +Z, trục đứng Y và đơn vị mét. Các khối chibi dùng trọng số cứng theo từng phần cơ thể. Mỗi model có 17 xương, cùng tên, thứ tự và tư thế gốc, bắt đầu ở Hips. Giữ nguyên cấu trúc này khi chuyển các kênh xoay theo tên xương.

Bảy clip gồm idle, walk, run, turn, interact, wave và talk. Game hiện không có thao tác nhảy. Trình đọc travelers.js chỉ hỗ trợ tập con glTF 2.0 do script xuất. Gọi loadTraveler(gender, signal), thêm actor.root vào scene, cập nhật actor.animate(t, dt, speed, interact, pose) và gọi actor.dispose() khi đóng. Ảnh kiểm tra các góc nhìn và số đo nằm trong docs/timeline.
