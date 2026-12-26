# Kết nối Google Apps Script cho Temporal Odyssey (GitHub Pages)

## Bước 1 — Tạo Google Sheet & Apps Script
1. Mở [Google Sheets](https://sheets.google.com) → tạo 1 file mới (ví dụ: `Temporal Odyssey DB`).
2. Vào **Tiện ích mở rộng (Extensions) → Apps Script**.
3. Xóa code mặc định, copy toàn bộ nội dung file [`Code.gs`](./Code.gs) dán vào → bấm **Lưu (`Ctrl+S`)**.
4. Chọn hàm `setup` trên thanh công cụ → bấm **Run** (chấp nhận quyền truy cập Sheet khi được hỏi).
   - Script sẽ tự tạo 4 sheet: `Users`, `Sessions`, `Journal`, `QuizAttempts`.
   - Tự tạo sẵn tài khoản demo `datascience` / `uneti` (mật khẩu lưu dạng băm SHA-256 + salt).

## Bước 2 — (Tùy chọn) Bật Chatbot AI bằng Gemini
1. Trong Apps Script, bấm **Cài đặt dự án** (biểu tượng bánh răng).
2. Mục **Thuộc tính tập lệnh (Script Properties)** → bấm **Thêm thuộc tính**:
   - Property: `GEMINI_API_KEY`
   - Value: API key Gemini của bạn
3. *(Tùy chọn)* Thêm `GEMINI_MODEL` nếu muốn đổi model (mặc định `gemini-2.0-flash`).

## Bước 3 — Deploy Web App
1. Bấm **Deploy (Triển khai) → New deployment**.
2. Chọn loại: **Web app**.
3. Thiết lập:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
4. Bấm **Deploy** → copy đường dẫn có dạng:
   ```
   https://script.google.com/macros/s/AKfycb.../exec
   ```

## Bước 4 — Gắn URL vào GitHub Pages
Gửi URL Web App đó lại đây (hoặc dán vào biến `GAS_API_URL` trong `static-pages.js` của nhánh `gh-pages` rồi đẩy lên).

> **Lưu ý:** Sau này mỗi lần sửa `Code.gs`, hãy vào **Deploy → Manage deployments → Edit → New version** để URL cũ dùng bản code mới.
