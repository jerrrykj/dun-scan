# Dun Scan

Scan và xử lý tài liệu miễn phí, không giới hạn. Mọi xử lý chạy ngay trong trình duyệt, file không được gửi lên máy chủ. Không có giới hạn số trang, số lần hay dung lượng (chỉ phụ thuộc bộ nhớ máy bạn).

## Có những gì

| Nhóm | Công cụ |
|---|---|
| Chuyển đổi | **Scan tài liệu** · Word → PDF · PDF → Word · **Mở HWP/HWPX (한글)** · Excel ↔ PDF · PowerPoint ↔ PDF · OCR (Việt, Hàn, Anh, Nhật, Trung) · Ảnh (cả HEIC iPhone) → PDF · PDF → Ảnh |
| Sắp xếp | Sắp xếp trang (kéo thả, xoay, xóa, chèn trang trắng, ghép file) · Gộp · Tách · Trích xuất · Xóa trang · Xoay |
| Chỉnh sửa | Chỉnh sửa PDF (sửa chữ có sẵn, thêm chữ, vẽ, tô sáng, khung, chèn ảnh, **che và xóa hẳn chữ**) · Ký tên · Watermark · Đánh số trang |
| Bảo mật | Khóa PDF bằng mật khẩu (AES-256, chặn in/sao chép) · Mở khóa PDF |
| Dịch & tóm tắt | Dịch tài liệu (bản song ngữ Word) · Tóm tắt tài liệu |
| Tối ưu | Nén PDF 3 mức, giữ chữ chọn được |

### Scan (điện thoại và máy tính dùng chung chức năng, chỉ khác bố cục)

- **Màn chụp toàn màn hình:** khung viền tự bám tờ giấy ngay khi đưa camera vào (xanh lá = sẵn sàng), nút flash ⚡, nút Tự chụp (giữ yên máy là tự chụp), đổi camera. Trên máy tính: phím Space để chụp, Esc để đóng.
- **Báo trang lỗi:** chụp xong nếu ảnh mờ/rung, quá tối, bị lóa, tờ giấy quá nhỏ hoặc không thấy viền thì báo ngay, bấm **↺ Chụp lại**. Trang lỗi lỡ giữ lại có viền cam và nút 📷 để chụp lại đúng trang đó.
- **Khoanh vùng:** tự nhận 4 góc; sai thì kéo các góc tròn (có kính lúp phóng to khi kéo).
- **💾 Lưu:** ngay trong màn chụp hoặc nút dính đáy màn hình. Trên điện thoại có thêm nút **📤 Chia sẻ / Lưu** để lưu vào Ảnh, Tệp hoặc gửi Zalo.
- **Cài như app:** nút 📲 Cài app trên thanh trên cùng (Android, máy tính Chrome/Edge). iPhone: Safari → Chia sẻ → Thêm vào MH chính. Cài xong mở được cả khi mất mạng (các công cụ đã dùng qua một lần).
- Flash: Chrome trên Android bật được đèn. iPhone (Safari) chưa cho web bật đèn, web sẽ nhắc bật đèn pin của máy.


- Chụp liên tục bằng camera điện thoại (đổi camera, bật đèn) hoặc chọn ảnh có sẵn.
- Tự nhận 4 góc tờ giấy, nắn thẳng, xóa bóng, làm nền trắng. Chỉnh góc bằng tay nếu cần.
- 5 bộ lọc: Màu nét, Tài liệu, Đen trắng, Xám, Ảnh gốc. Xoay, xóa, kéo thả đổi thứ tự trang.
- Xuất cùng lúc nhiều định dạng: PDF, PDF tìm kiếm được (OCR), JPG, PNG, Word, TXT, hoặc gom tất cả vào một file ZIP.
- Chọn khổ giấy (A4, Letter, vừa ảnh) và chất lượng.

## Chạy thử trên máy

Mở Terminal trong thư mục này rồi chạy:

```bash
python3 -m http.server 8000
```

Sau đó mở http://localhost:8000. Không mở trực tiếp file index.html bằng cách bấm đúp, vì một số thư viện cần chạy qua máy chủ.

## Đưa lên mạng miễn phí

Trang web chỉ gồm các file tĩnh (`index.html`, `style.css`, các file `.js`, `manifest.webmanifest`, thư mục `icons`), nên đưa lên host miễn phí nào cũng được.

**Cách nhanh nhất: Netlify Drop**
1. Vào https://app.netlify.com/drop
2. Kéo cả thư mục này thả vào. Vài giây sau bạn có link dạng `ten-gi-do.netlify.app`.

**Cloudflare Pages** (nhanh ở châu Á, không giới hạn băng thông)
1. Vào dash.cloudflare.com → Workers & Pages → Create → Pages → Upload assets.
2. Tải thư mục này lên.

**GitHub Pages**
1. Tạo repo mới trên GitHub, tải các file lên.
2. Settings → Pages → Branch `main` → Save.

Lưu ý: camera chỉ chạy trên link `https://` (cả 3 nơi trên đều có sẵn https).

## Mở kết quả bằng Google Docs, Sheets, Slides

Mỗi file Word, Excel, PowerPoint xuất ra đều có nút **↗ Google Docs / Google Sheets / Google Slides**.

- **Mặc định:** bấm nút, file được tải về và Google Docs (hoặc Sheets) mở ra. Bấm biểu tượng thư mục 📁 → Tải lên → chọn file vừa tải.
- **Mở thẳng, không cần tải lên tay** (làm một lần sau khi đã đưa web lên mạng):
  1. Vào https://console.cloud.google.com, tạo một project.
  2. APIs & Services → Library → bật **Google Drive API**.
  3. OAuth consent screen → chọn External, điền tên app "Dun Scan", thêm scope `drive.file`.
  4. Credentials → Create credentials → OAuth client ID → Web application. Ở "Authorized JavaScript origins" thêm địa chỉ web của bạn (ví dụ `https://dunscan.netlify.app`).
  5. Copy Client ID, dán vào `index.html` tại dòng `googleClientId: ''`.

  Sau đó bấm nút là đăng nhập Google, file được đưa vào Google Drive của chính người dùng và mở ngay dưới dạng Google Docs/Sheets. Quyền `drive.file` chỉ cho web đụng tới file do web tạo, không đọc được file khác trong Drive.

## Những điểm còn chưa hoàn hảo

- File Office đời cũ (.doc, .xls, .ppt) chưa đọc được: lưu lại thành .docx, .xlsx, .pptx trước.
- Word, PowerPoint, HWP có bố cục rất phức tạp (text box chồng nhau, biểu đồ, hiệu ứng) có thể hơi khác bản gốc.
- Dịch và tóm tắt dùng AI có sẵn trong Google Chrome 138 trở lên trên máy tính. Trình duyệt khác hoặc điện thoại sẽ báo chưa hỗ trợ.
- File rất lớn (vài trăm trang ảnh) cần máy có nhiều RAM, điện thoại yếu có thể chậm.
