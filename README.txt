================================================
  Đêm Giáng sinh — Ngọc Mai (Web 3D tương tác)
================================================

Cách mở:
- Mở trực tiếp file index.html bằng Chrome / Safari / Edge
  (hoặc dùng Live Server / python -m http.server để mượt nhất).

Cấu trúc thư mục:
- index.html : Giao diện chính
- styles.css : CSS tối ưu cả máy tính và iPhone 11 Pro Max (414x896)
- config.js  : Chỉnh sửa tiêu đề, lời chúc, ảnh chân dung, link nhạc
- audio.js   : Nhạc tích hợp sẵn (We Wish You a Merry Christmas & Merry Christmas Mr. Lawrence piano)
- mai3d.js   : Cây mai vàng 3D tương tác (xoay bằng kéo chuột / chạm tay)
- app.js     : Bông tuyết 3D -> Cây thông 3D -> Thư & ảnh -> Trái tim 3D -> Cây mai 3D
- audio/     : (Tuỳ chọn) Bỏ file we-wish-you.mp3 và mr-lawrence.mp3 vào đây
               rồi cập nhật musicUrl / maiMusicUrl trong config.js nếu muốn dùng bản thu riêng.
