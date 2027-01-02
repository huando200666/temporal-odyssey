# Tranh minh họa lịch sử

Tranh gốc tạo cho Temporal Odyssey bằng ImageGen tích hợp, xuất WebP. Không lấy ảnh chụp màn hình làm phông giao diện. Tên chương, nút, trạng thái, tiến độ và điều hướng do HTML/CSS/JS hiển thị. Nền cảnh và biểu trưng chính giữ nguyên từ dự án. Tài sản tạo sinh chỉ dùng để minh họa giáo dục, không có giá trị xác nhận phục dựng lịch sử. Việc sử dụng tuân theo điều khoản áp dụng cho đầu ra ImageGen, không kèm giấy phép đối với thương hiệu của bên thứ ba.

## Mô tả tạo tranh bìa

Mỗi dòng là một ảnh độc lập trong static/assets/images/chapters. Chỉ dẫn chung là tranh dọc chibi 3D kể chuyện lịch sử Việt Nam cho học sinh, ánh sáng tự nhiên, màu xanh ngọc và vàng, khuôn mặt thân thiện, cảnh vật có chiều sâu, chủ thể ở trung tâm, không chữ, khung, logo hay nút.

| Tệp | Chủ đề |
| --- | --- |
| 01.webp | Trẻ em, trống đồng, nhà sàn và ruộng nước |
| 02.webp | Hai Bà Trưng cưỡi voi ở trung du |
| 03.webp | Vương triều Hoa Lư, bản đồ và núi đá vôi |
| 04.webp | Học tập ở Thăng Long và rồng thời Lý |
| 05.webp | Lê Lợi trong rừng Lam Sơn |
| 06.webp | Văn thư và khoa cử Đại Việt |
| 07.webp | Thương thuyền, phố thị và Tây Sơn |
| 08.webp | Kiến trúc cung đình Huế |
| 09.webp | Sách báo và phong trào yêu nước đầu thế kỷ XX |
| 10.webp | Thư từ, đời sống hậu phương thời kháng chiến chống Pháp |
| 11.webp | Học tập ở hậu phương và khát vọng hòa bình |
| 12.webp | Trường học, công nghệ và đô thị Việt Nam hiện đại |

event-chibi.webp gồm 36 ô vuông liền nhau, 6 hàng và 6 cột, cùng phong cách chibi, không chữ. Các ô đầu minh họa 33 câu chuyện theo thứ tự artIds trong scripts/build-timeline.cjs. history-chibi.webp dùng lưới tương tự, 29 ô đầu theo historyIds. Chỉ mục từng ô là vị trí hình, độc lập với ID sự kiện và tiến độ.

## Prompt cho history-chibi.webp

Create one SQUARE game asset sprite sheet, a precise uniform SIX columns by SIX rows grid, exactly 36 completely separate edge-to-edge equal square colorful thumbnails. NO margins NO gutters NO text, numbers, badges, border, UI, writing or logos. Consistent premium whimsical chibi 3D storybook renders, Vietnamese heritage game for school, large expressive faces and bright daylight, detailed clothing, verdant jade karst landscapes, golden colors. Each square independent, center subject, no violence, chronological educational imagery. Grid strictly six columns per row. Left to right each row:
Row 1: ancient Vietnamese sailboat and wooden stakes in estuary; two Trung sisters in red and green with elephant; Quang Trung in red cloth turban on horse at dawn; young Dinh leader holding silvergrass banner; general Ly Thuong Kiet in gold armor with map; Tran Hung Dao in blue armor holding scroll near river.
Row 2: king in gold before limestone Hoa Lu; Thang Long golden ascending dragon by boats; Hue emperor before palace; Tran cavalry standard by crowded wooden fleet; scholar Nguyen Trai with scroll at desk; Vietnamese queen in red raising flag on hill.
Row 3: Lady Trieu in yellow riding white elephant; Ly Bi in crown spring flowers; local Vietnamese leader in brown meeting village elders; Le Dai Hanh in dark armor overlooking river; Ngo Quyen kneeling at wooden river stakes; earth rampart and shield on green river.
Row 4: medieval Vietnamese boats at East wharf; council of white-bearded elders; majestic Chi Lang valley pass with red pennants; Le Loi in forest; Le Hoan in gold royal robes outside palace; Mac dynasty king and two scholars.
Row 5: Tay Son drummer and drums; orange tiled imperial palace Hue gate; Vietnamese youth holding newspapers in 1920s; 1945 independence crowd with Vietnamese red flag with single gold star; Vietnamese mythical king with ancient feather crown alone by peach blossoms; smiling old spirit holding magical staff.
Row 6: lotus pond; Vietnamese bronze drums; Vietnamese rice terraces; village well; lacquer brush and ink stone; bamboo village lantern.
Be very precise 6 by 6 regular grid. Charming, saturated, cohesive.
