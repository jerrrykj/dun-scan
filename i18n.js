/* Dun Scan — ngôn ngữ giao diện (Tiếng Việt / 한국어)
   Giao diện viết bằng tiếng Việt; khi chọn tiếng Hàn, file này dịch mọi chữ trên trang (kể cả chữ hiện ra sau:
   thông báo, lỗi, tiến trình) bằng từ điển bên dưới. ⟨x⟩ là phần thay đổi (số, tên file); ⟨1⟩ ⟨2⟩… là vị trí của nó trong câu tiếng Hàn. */
(function () {
  const saved = localStorage.getItem('dun-lang');
  const LANG = saved || (/^ko\b/i.test(navigator.language || '') ? 'ko' : 'vi');
  window.DUN_LANG = LANG;
  document.documentElement.lang = LANG;

  const KO = [
    // ---- khung trang
    ['Dun Scan · Scan và công cụ PDF miễn phí, không giới hạn', 'Dun Scan · 무료 무제한 스캔 & PDF 도구'],
    ['Dun Scan: scan tài liệu bằng điện thoại, OCR tiếng Việt và tiếng Hàn, mở file HWP, Word, Excel, PowerPoint sang PDF, sửa, ký, nén PDF. Miễn phí, không giới hạn, file xử lý ngay trên máy bạn.', 'Dun Scan: 휴대폰으로 문서 스캔, 한국어·베트남어 OCR, HWP·Word·Excel·PowerPoint를 PDF로 변환, PDF 편집·서명·압축. 무료, 무제한, 파일은 내 기기에서만 처리됩니다.'],
    ['Dun Scan, về trang chủ', 'Dun Scan, 홈으로'],
    ['Mọi file được xử lý ngay trên máy bạn', '모든 파일은 내 기기에서 처리됩니다'],
    ['File không rời khỏi máy', '파일이 기기 밖으로 나가지 않아요'],
    ['Riêng tư', '안전'],
    ['Cài app', '앱 설치'],
    ['Scan', '스캔'], ['Chuyển đổi', '변환'], ['Sửa PDF', 'PDF 편집'], ['Sắp xếp', '정리'], ['Bảo mật', '보안'],
    ['Scan tài liệu.', '문서 스캔.'], ['Không giới hạn.', '무제한.'],
    ['Mở camera', '카메라 열기'], ['Chọn ảnh', '사진 선택'],
    ['NÉT OK · SÁNG OK', '초점 OK · 밝기 OK'],
    ['Mọi file xử lý ngay trên máy bạn. Không tài khoản, không giới hạn, dùng được cả khi mất mạng.', '모든 파일은 내 기기에서 바로 처리돼요. 계정 없이, 무제한, 오프라인에서도 사용 가능.'],
    ['⟨x⟩ công cụ · đều miễn phí', '도구 ⟨1⟩개 · 모두 무료'],
    ['Nhóm công cụ', '도구 분류'], ['Lọc theo nhóm', '분류별 보기'], ['Tất cả', '전체'],
    ['Tất cả công cụ', '모든 도구'],
    ['Kéo thả file vào đây', '여기에 파일을 끌어다 놓으세요'],
    ['hoặc bấm để chọn file ·', '또는 눌러서 파일 선택 ·'],
    ['Bắt đầu', '시작'], ['Làm lại', '다시 하기'], ['Hoàn tất.', '완료.'],
    ['Đang xử lý…', '처리 중…'],
    ['Dun Scan · Miễn phí, không giới hạn · Chạy trên pdf-lib, pdf.js, Tesseract.js, qpdf và các thư viện mã nguồn mở khác', 'Dun Scan · 무료, 무제한 · pdf-lib, pdf.js, Tesseract.js, qpdf 등 오픈소스 라이브러리로 동작'],
    ['Có lỗi xảy ra. Hãy thử lại.', '오류가 발생했어요. 다시 시도해 주세요.'],
    // ---- hóa đơn xuất file
    ['Hóa đơn xuất file', '내보내기 영수증'],
    ['Mỗi file bạn xuất sẽ được in vào đây.', '내보낸 파일이 여기에 기록돼요.'],
    ['Chưa có file nào', '아직 파일이 없어요'],
    ['trang, lượt, dung lượng', '페이지, 횟수, 용량'],
    ['Tổng', '합계'], ['Đã gửi lên máy chủ', '서버로 전송된 데이터'],
    ['Xong. ⟨x⟩ file sẵn sàng, xử lý ngay trên máy bạn.', '완료. 파일 ⟨1⟩개 준비됨, 내 기기에서 처리했어요.'],
    ['Xem', '보기'], ['Tải về', '다운로드'], ['Chia sẻ / Lưu', '공유 / 저장'], ['Chia sẻ', '공유'],
    ['Copy văn bản', '텍스트 복사'], ['Đã copy', '복사됨'],
    ['Lưu vào thư viện Ảnh', '사진 앱에 저장'], ['⟨x⟩ ảnh', '사진 ⟨1⟩장'],
    ['Đã mở bảng lưu ảnh', '저장 창을 열었어요'], ['chọn "Lưu hình ảnh"', '"이미지 저장"을 누르세요'],
    ['Không mở được. Hãy dùng nút Tải về', '열 수 없어요. 다운로드 버튼을 이용하세요'],
    // ---- tên & mô tả công cụ
    ['Scan tài liệu', '문서 스캔'],
    ['Không giới hạn', '무제한'], ['Hàn Quốc', '한국'], ['AI trên máy', '온디바이스 AI'],
    ['Chụp bằng điện thoại hoặc chọn ảnh có sẵn. Tự cắt viền, nắn thẳng, báo trang mờ để chụp lại. Xuất PDF, Word, Excel, ảnh.', '휴대폰으로 찍거나 사진을 골라요. 테두리 자동 자르기, 반듯하게 펴기, 흐린 페이지는 다시 찍도록 알려줘요. PDF, Word, Excel, 이미지로 저장.'],
    ['Chụp hoặc tải ảnh, tự cắt viền, nắn thẳng, làm nét. Xuất PDF, PDF tìm kiếm được, JPG, PNG, Word, văn bản.', '촬영하거나 사진을 올리면 테두리 자르기, 반듯하게 펴기, 선명하게 보정. PDF, 검색 가능한 PDF, JPG, PNG, Word, 텍스트로 저장.'],
    ['Mở HWP / HWPX', 'HWP / HWPX 열기'],
    ['Xem file 한글 (.hwp, .hwpx) không cần cài Hancom, đổi sang PDF, Word hoặc văn bản.', '한컴 설치 없이 한글 파일(.hwp, .hwpx)을 보고 PDF, Word, 텍스트로 변환.'],
    ['Hỗ trợ HWP 5.0 trở lên và HWPX. Bảng, hình phức tạp có thể hiển thị chưa giống hệt Hancom.', 'HWP 5.0 이상과 HWPX 지원. 복잡한 표나 그림은 한컴과 똑같이 보이지 않을 수 있어요.'],
    ['Word sang PDF', 'Word → PDF'], ['PDF sang Word', 'PDF → Word'], ['Excel sang PDF', 'Excel → PDF'], ['PDF sang Excel', 'PDF → Excel'],
    ['PowerPoint sang PDF', 'PowerPoint → PDF'], ['PDF sang PowerPoint', 'PDF → PowerPoint'], ['PDF sang ảnh', 'PDF → 이미지'], ['Ảnh sang PDF', '이미지 → PDF'],
    ['Chuyển .docx thành PDF giữ bố cục: đầu trang, chân trang, bảng, ảnh, cột. Chữ trong PDF vẫn tìm kiếm, copy được.', '.docx를 레이아웃 그대로 PDF로: 머리글, 바닥글, 표, 이미지, 단. PDF 속 글자도 검색·복사 가능.'],
    ['Chuyển bài trình chiếu .pptx thành PDF, mỗi slide một trang.', '.pptx 프레젠테이션을 PDF로, 슬라이드마다 한 페이지.'],
    ['Chuyển bảng tính .xlsx, .xls, .csv thành PDF, mỗi trang tính một phần.', '.xlsx, .xls, .csv 스프레드시트를 PDF로, 시트별로 나눠서.'],
    ['Đổi PDF thành Word sửa được: giữ cỡ chữ, in đậm, nghiêng, canh lề. Tự OCR trang scan.', 'PDF를 편집 가능한 Word로: 글자 크기, 굵게, 기울임, 정렬 유지. 스캔 페이지는 자동 OCR.'],
    ['Lấy bảng trong PDF ra file Excel (.xlsx), tự chia cột. Trang scan được OCR.', 'PDF 속 표를 Excel(.xlsx)로, 열 자동 분리. 스캔 페이지는 OCR 처리.'],
    ['Mỗi trang PDF thành một slide .pptx sắc nét, chữ của trang được chép vào phần ghi chú.', 'PDF 각 페이지를 선명한 .pptx 슬라이드로, 페이지 글자는 노트에 복사.'],
    ['Xuất mỗi trang PDF thành ảnh JPG hoặc PNG.', 'PDF 각 페이지를 JPG 또는 PNG 이미지로.'],
    ['Ghép ảnh JPG, PNG, WEBP thành một file PDF.', 'JPG, PNG, WEBP 이미지를 PDF 하나로 합치기.'],
    ['OCR nhận dạng chữ', 'OCR 글자 인식'],
    ['Biến ảnh/PDF scan thành PDF tìm kiếm được và văn bản. Có tiếng Việt, Hàn, Anh.', '이미지/스캔 PDF를 검색 가능한 PDF와 텍스트로. 한국어, 베트남어, 영어 지원.'],
    ['Dịch tài liệu', '문서 번역'], ['Tóm tắt tài liệu', '문서 요약'], ['Dịch & tóm tắt (AI)', '번역 & 요약 (AI)'],
    ['Dịch PDF, Word, ảnh giữa tiếng Việt, Hàn, Anh, Nhật, Trung… Ra Word song ngữ và văn bản.', 'PDF, Word, 이미지를 한국어, 베트남어, 영어, 일본어, 중국어… 사이에서 번역. 대역 Word와 텍스트로.'],
    ['Tóm tắt ý chính của PDF, Word, ảnh tài liệu dài, trả lời bằng tiếng Việt, Hàn hoặc Anh.', '긴 PDF, Word, 문서 이미지의 핵심을 한국어, 베트남어 또는 영어로 요약.'],
    ['Chỉnh sửa & ký', '편집 & 서명'], ['Chỉnh sửa PDF', 'PDF 편집'],
    ['Sửa chữ có sẵn, thêm chữ, vẽ, tô sáng, che xóa, chèn ảnh, ghi chú.', '기존 글자 수정, 글자 추가, 그리기, 형광펜, 가리기, 이미지 삽입, 메모.'],
    ['Ký tên PDF', 'PDF 서명'], ['Vẽ chữ ký rồi đặt vào vị trí bất kỳ trên trang.', '서명을 그려서 페이지 원하는 곳에 넣기.'],
    ['Đóng dấu watermark', '워터마크'], ['Chèn chữ mờ (vd: BẢN MẬT) lên mọi trang.', '모든 페이지에 흐린 글자(예: 대외비) 넣기.'],
    ['Đánh số trang', '페이지 번호'], ['Thêm số trang vào đầu hoặc cuối mỗi trang.', '각 페이지 위나 아래에 번호 넣기.'],
    ['Sắp xếp trang', '페이지 정리'],
    ['Kéo thả đổi thứ tự, xoay, xóa, chèn trang trắng, ghép nhiều PDF. Xem trước từng trang.', '끌어서 순서 바꾸기, 회전, 삭제, 빈 페이지 추가, 여러 PDF 합치기. 페이지별 미리보기.'],
    ['Gộp PDF', 'PDF 합치기'], ['Ghép nhiều file PDF thành một. Kéo lên xuống để đổi thứ tự.', '여러 PDF를 하나로. 위아래로 끌어서 순서 변경.'],
    ['Tách PDF', 'PDF 나누기'], ['Tách thành từng trang hoặc theo khoảng trang.', '페이지별 또는 범위별로 나누기.'],
    ['Trích xuất trang', '페이지 추출'], ['Lấy một số trang ra thành file PDF mới.', '일부 페이지를 새 PDF로.'],
    ['Xóa trang', '페이지 삭제'], ['Bỏ những trang không cần khỏi PDF.', 'PDF에서 필요 없는 페이지 삭제.'],
    ['Xoay PDF', 'PDF 회전'], ['Xoay tất cả hoặc một số trang.', '전체 또는 일부 페이지 회전.'],
    ['Nén PDF', 'PDF 압축'], ['Giảm dung lượng PDF để gửi email, nộp hồ sơ. Chữ vẫn tìm kiếm, copy được ở mọi mức.', '이메일, 서류 제출용으로 PDF 용량 줄이기. 어느 단계든 글자 검색·복사 가능.'],
    ['Khóa PDF bằng mật khẩu', 'PDF 비밀번호 잠금'], ['Khóa PDF', 'PDF 잠금'],
    ['Đặt mật khẩu mở file (mã hóa AES-256), có thể cấm in, cấm copy, cấm sửa.', '열기 비밀번호 설정(AES-256 암호화), 인쇄·복사·편집 금지 가능.'],
    ['Mở khóa PDF', 'PDF 잠금 해제'], ['Gỡ mật khẩu và các hạn chế in, copy khỏi PDF của bạn (cần biết mật khẩu mở file nếu có).', 'PDF의 비밀번호와 인쇄·복사 제한 해제 (열기 비밀번호가 있다면 알아야 해요).'],
    // ---- tùy chọn chung
    ['Bộ lọc', '필터'], ['Màu nét', '선명 컬러'], ['(nền trắng, giữ màu)', '(흰 배경, 색 유지)'], ['Tài liệu', '문서'], ['(xám, chữ đậm)', '(회색, 진한 글자)'],
    ['Đen trắng', '흑백'], ['Xám', '회색'], ['Ảnh gốc', '원본'],
    ['Xuất ra', '저장 형식'], ['(chọn bao nhiêu cũng được)', '(여러 개 선택 가능)'],
    ['PDF có chữ', '텍스트 PDF'], ['(OCR, tìm và copy được)', '(OCR, 검색·복사 가능)'],
    ['Ảnh JPG', 'JPG 이미지'], ['Ảnh PNG', 'PNG 이미지'], ['(bảng, hóa đơn)', '(표, 영수증)'], ['Văn bản (.txt)', '텍스트 (.txt)'], ['Gộp file .zip', '.zip으로 묶기'],
    ['Tùy chọn khác', '기타 설정'], ['khổ giấy, chất lượng, tên file', '용지, 화질, 파일 이름'],
    ['Tự động cắt viền và nắn thẳng tờ giấy khi thêm ảnh', '사진 추가 시 테두리 자동 자르기 및 반듯하게 펴기'],
    ['Tự xóa tay, ngón tay và bóng đổ trên trang', '손, 손가락, 그림자 자동 지우기'],
    ['Khổ giấy PDF', 'PDF 용지'], ['Khổ giấy', '용지'], ['Đúng kích thước ảnh', '이미지 크기 그대로'], ['A4 (tự xoay ngang/dọc)', 'A4 (가로/세로 자동)'],
    ['Chất lượng', '화질'], ['Cao (300 dpi)', '높음 (300 dpi)'], ['Vừa (200 dpi)', '보통 (200 dpi)'], ['Nhẹ (150 dpi, file nhỏ)', '가볍게 (150 dpi, 작은 파일)'],
    ['Rất cao (288 dpi)', '매우 높음 (288 dpi)'], ['Vừa (108 dpi)', '보통 (108 dpi)'], ['Cao (216 dpi)', '높음 (216 dpi)'],
    ['Ngôn ngữ (cho OCR, Word, văn bản)', '언어 (OCR, Word, 텍스트용)'], ['Ngôn ngữ OCR', 'OCR 언어'], ['Ngôn ngữ trong tài liệu', '문서 언어'], ['Ngôn ngữ kết quả', '결과 언어'],
    ['Việt + Anh', '베트남어 + 영어'], ['Hàn + Anh', '한국어 + 영어'], ['Việt + Hàn + Anh', '베트남어 + 한국어 + 영어'], ['Anh', '영어'], ['Nhật + Anh', '일본어 + 영어'], ['Trung + Anh', '중국어 + 영어'],
    ['Tiếng Việt', '베트남어'], ['Tiếng Hàn', '한국어'], ['Tiếng Anh', '영어'], ['Tiếng Nhật', '일본어'], ['Tiếng Trung', '중국어'], ['Tiếng Pháp', '프랑스어'], ['Tiếng Đức', '독일어'], ['Tiếng Thái', '태국어'], ['Tiếng Tây Ban Nha', '스페인어'],
    ['Tiếng Việt + Anh', '베트남어 + 영어'], ['Tiếng Hàn + Anh', '한국어 + 영어'], ['Tiếng Nhật + Anh', '일본어 + 영어'], ['Tiếng Trung + Anh', '중국어 + 영어'], ['Tự nhận ngôn ngữ', '언어 자동 감지'],
    ['Tên file', '파일 이름'], ['DunScan-ngày-giờ', 'DunScan-날짜-시간'],
    ['Lưu về máy', '기기에 저장'], ['Lưu PDF', 'PDF 저장'], ['Lưu', '저장'],
    ['Định dạng', '형식'], ['Kiểu', '방식'], ['Kiểu chuyển', '변환 방식'], ['Cách chuyển', '변환 방법'], ['Cách tách', '나누는 방법'],
    ['Khoảng trang', '페이지 범위'], ['(trống = tất cả)', '(비우면 전체)'], ['(mỗi khoảng thành một file, vd: 1-3, 4-6, 7)', '(범위마다 파일 하나, 예: 1-3, 4-6, 7)'],
    ['Mỗi trang một file', '페이지마다 파일 하나'], ['Theo khoảng', '범위별'],
    ['Các trang cần lấy', '추출할 페이지'], ['Các trang cần xóa', '삭제할 페이지'],
    ['Góc xoay', '회전 각도'], ['90° phải', '오른쪽 90°'], ['90° trái', '왼쪽 90°'], ['180°', '180°'],
    ['Mức nén', '압축 단계'], ['Nhẹ', '약하게'], ['Vừa', '보통'], ['Mạnh', '강하게'], ['(khuyên dùng)', '(추천)'], ['(nhỏ nhất)', '(가장 작게)'], ['(gần như không đổi chất lượng)', '(화질 거의 그대로)'], ['Tối ưu', '최적화'],
    ['Mật khẩu', '비밀번호'], ['mật khẩu', '비밀번호'], ['Nhập lại mật khẩu', '비밀번호 확인'], ['Mật khẩu hiện tại', '현재 비밀번호'],
    ['(để trống nếu file chỉ bị cấm in/copy)', '(인쇄/복사만 막힌 파일이면 비워 두세요)'],
    ['Quyền khi mở bằng mật khẩu trên', '위 비밀번호로 열었을 때 권한'], ['Cấm in', '인쇄 금지'], ['Cấm copy chữ', '글자 복사 금지'], ['Cấm sửa', '편집 금지'],
    ['Hãy nhớ mật khẩu. Nếu quên thì không ai mở lại được file.', '비밀번호를 꼭 기억하세요. 잊어버리면 아무도 파일을 열 수 없어요.'],
    ['Nội dung', '내용'], ['Cỡ chữ', '글자 크기'], ['Độ mờ', '투명도'], ['Màu', '색상'], ['Đỏ', '빨강'], ['Đen', '검정'], ['Chéo', '대각선'], ['Vị trí', '위치'], ['Hướng', '방향'],
    ['Trên, giữa', '위, 가운데'], ['Trên, phải', '위, 오른쪽'], ['Dưới, giữa', '아래, 가운데'], ['Dưới, phải', '아래, 오른쪽'], ['Dưới, trái', '아래, 왼쪽'],
    ['Bắt đầu từ số', '시작 번호'], ['Kích thước', '크기'], ['Lề', '여백'], ['Không lề', '여백 없음'], ['Lề nhỏ', '작은 여백'], ['Lề lớn', '큰 여백'], ['Nhỏ', '작게'], ['Lớn', '크게'],
    ['Chỉ trang đầu', '첫 페이지만'], ['Tất cả trang tính', '모든 시트'], ['Trang tính', '시트'], ['Dữ liệu', '데이터'],
    ['Gộp tất cả vào một trang tính', '모두 시트 하나로'], ['Mỗi trang PDF một trang tính', 'PDF 페이지마다 시트 하나'], ['⟨x⟩ bảng, mỗi bảng một trang tính', '표 ⟨1⟩개, 표마다 시트 하나'], ['Bảng ⟨x⟩', '표 ⟨1⟩'],
    ['Chữ sửa được', '편집 가능한 글자'], ['chữ sửa được', '편집 가능한 글자'], ['Giống hệt bản gốc', '원본과 똑같이'], ['giống hệt bản gốc', '원본과 똑같이'],
    ['(giữ định dạng)', '(서식 유지)'], ['(mỗi trang là một ảnh)', '(페이지마다 이미지)'], ['(chữ chọn được)', '(글자 선택 가능)'], ['(chữ vector, file nhỏ)', '(벡터 글자, 작은 파일)'],
    ['PDF có lớp chữ ẩn: tìm kiếm, copy được', '숨은 텍스트 레이어 PDF: 검색·복사 가능'], ['tìm kiếm, copy chữ được', '검색·복사 가능'],
    ['Văn bản', '텍스트'], ['chỉ có văn bản', '텍스트만'], ['Cả hai file', '두 파일 모두'],
    ['Qua hộp thoại In', '인쇄 창으로'], ['PDF qua hộp thoại In', '인쇄 창으로 PDF'], ['Tải PDF về ngay', 'PDF 바로 다운로드'],
    ['Tự nhận dạng chữ (OCR) cho trang scan', '스캔 페이지 글자 자동 인식 (OCR)'],
    ['Xóa hẳn chữ gốc nằm dưới vùng "Che xóa" và "Sửa chữ có sẵn"', '"가리기"와 "기존 글자 수정" 영역 아래 원본 글자를 완전히 삭제'],
    ['Lần đầu sẽ tải dữ liệu ngôn ngữ (khoảng 5 đến 15 MB). Trình duyệt lưu lại nên lần sau nhanh hơn.', '처음에는 언어 데이터(약 5~15 MB)를 내려받아요. 브라우저에 저장되므로 다음부터 빨라요.'],
    ['Dịch từ', '원문 언어'], ['Word song ngữ (bản gốc và bản dịch xen kẽ)', '대역 Word (원문과 번역문 번갈아)'],
    ['Kiểu tóm tắt', '요약 방식'], ['Gạch đầu dòng ý chính', '핵심 글머리표'], ['Một đoạn ngắn', '짧은 문단'], ['Một câu tiêu đề', '한 줄 제목'],
    ['Độ dài', '길이'], ['Ngắn', '짧게'], ['Dài', '길게'],
    ['Dùng AI có sẵn trong Google Chrome, chạy trên máy bạn: miễn phí, không giới hạn, không gửi tài liệu đi đâu.', 'Google Chrome에 내장된 AI가 내 기기에서 실행돼요: 무료, 무제한, 문서를 어디에도 보내지 않아요.'],
    ['Dùng AI dịch có sẵn trong Google Chrome, chạy trên máy bạn: miễn phí, không giới hạn, không gửi tài liệu đi đâu.', 'Google Chrome에 내장된 번역 AI가 내 기기에서 실행돼요: 무료, 무제한, 문서를 어디에도 보내지 않아요.'],
    ['Tính năng này dùng AI có sẵn trong Google Chrome (bản 138 trở lên, trên máy tính Windows, Mac hoặc Linux, còn trống khoảng 22 GB ổ đĩa), chạy ngay trên máy bạn nên miễn phí và không giới hạn. Trình duyệt hoặc máy bạn đang dùng chưa hỗ trợ. Hãy mở Dun Scan bằng Chrome mới nhất trên máy tính.', '이 기능은 Google Chrome 내장 AI(버전 138 이상, Windows·Mac·Linux 컴퓨터, 디스크 여유 공간 약 22 GB)를 사용해 내 기기에서 실행되므로 무료·무제한이에요. 지금 브라우저나 기기는 아직 지원하지 않아요. 컴퓨터에서 최신 Chrome으로 Dun Scan을 열어 주세요.'],
    // ---- scan
    ['Mở camera để scan', '카메라로 스캔'], ['Hoặc chọn ảnh có sẵn. Không giới hạn số trang.', '또는 갖고 있는 사진을 고르세요. 페이지 수 제한 없음.'],
    ['⟨x⟩ trang', '⟨1⟩페이지'], ['· kéo thả để đổi thứ tự · bấm biểu tượng để cắt, chụp lại, xoay', '· 끌어서 순서 변경 · 아이콘으로 자르기, 다시 찍기, 회전'],
    ['· ⟨x⟩ ảnh có thể bị lỗi, xem ở danh sách trang', '· 사진 ⟨1⟩장에 문제가 있을 수 있어요, 페이지 목록을 확인하세요'],
    ['Chỉnh vùng cắt', '자르기 영역 조정'], ['Chụp lại trang này', '이 페이지 다시 찍기'], ['Xoay', '회전'], ['Xóa', '삭제'],
    ['Xem trang', '페이지 보기'], ['Trang trước', '이전 페이지'], ['Trang sau', '다음 페이지'], ['Cắt lại', '다시 자르기'], ['Xong', '완료'], ['Đóng', '닫기'],
    ['Đang xử lý ảnh ⟨x⟩/⟨x⟩…', '사진 처리 중 ⟨1⟩/⟨2⟩…'], ['Đã thêm ⟨x⟩ trang.', '⟨1⟩페이지 추가됨.'],
    ['Đang làm nét trang ⟨x⟩/⟨x⟩…', '페이지 보정 중 ⟨1⟩/⟨2⟩…'],
    ['Chưa có trang nào. Hãy chụp hoặc chọn ảnh.', '아직 페이지가 없어요. 촬영하거나 사진을 고르세요.'],
    ['Hãy chọn ít nhất một định dạng để xuất.', '저장 형식을 하나 이상 고르세요.'],
    ['Không tự nhận được viền. Hãy kéo 4 góc bằng tay.', '테두리를 찾지 못했어요. 네 모서리를 직접 끌어 주세요.'],
    ['Không tự nhận được viền, hãy kéo 4 góc bằng tay.', '테두리를 찾지 못했어요, 네 모서리를 직접 끌어 주세요.'],
    ['Kéo 4 góc tròn vào đúng 4 góc tờ giấy', '동그라미 4개를 종이 네 모서리에 맞추세요'],
    ['Kéo 4 góc tròn vào đúng 4 góc tờ giấy nếu khung chưa khớp.', '틀이 안 맞으면 동그라미 4개를 종이 네 모서리에 맞추세요.'],
    ['Tự nhận viền', '테두리 자동 감지'], ['Cả ảnh', '사진 전체'], ['Lấy cả ảnh', '사진 전체 사용'], ['Áp dụng', '적용'], ['Hủy', '취소'],
    // ---- camera
    ['Đèn flash', '플래시'], ['Bật', '켜짐'], ['Tắt', '꺼짐'], ['Tự chụp', '자동 촬영'], ['Đổi', '전환'], ['Đổi camera', '카메라 전환'],
    ['Tự chụp khi giữ yên', '가만히 있으면 자동 촬영'], ['Tự chụp: BẬT — giữ yên máy là tự chụp', '자동 촬영: 켜짐 — 휴대폰을 가만히 들면 찍혀요'], ['Tự chụp: TẮT', '자동 촬영: 꺼짐'],
    ['Chụp', '촬영'], ['Thư viện', '앨범'], ['Chọn ảnh đã chụp trước', '찍어 둔 사진 고르기'], ['Xem các trang đã chụp', '찍은 페이지 보기'],
    ['Đang mở camera…', '카메라 여는 중…'], ['Đang chụp…', '촬영 중…'], ['Giữ yên máy…', '휴대폰을 가만히 들어 주세요…'], ['Giữ yên, đang tự chụp…', '가만히요, 자동 촬영 중…'],
    ['Tốt rồi, bấm nút chụp', '좋아요, 촬영 버튼을 누르세요'], ['Đưa cả tờ giấy vào khung hình', '종이 전체가 화면에 들어오게 하세요'], ['Đưa máy lại gần tờ giấy hơn', '종이에 더 가까이 대세요'],
    ['Không thấy rõ viền tờ giấy', '종이 테두리가 잘 안 보여요'], ['Tờ giấy quá nhỏ trong ảnh, hãy đưa máy lại gần', '사진 속 종이가 너무 작아요, 더 가까이 대세요'],
    ['Ảnh bị mờ/rung, hãy giữ yên máy và chụp lại', '사진이 흐리거나 흔들렸어요, 가만히 들고 다시 찍으세요'],
    ['Ảnh quá tối, hãy bật flash hoặc ra chỗ sáng', '사진이 너무 어두워요, 플래시를 켜거나 밝은 곳으로 가세요'],
    ['Bị lóa sáng, hãy nghiêng máy hoặc tắt flash', '빛 반사가 있어요, 휴대폰을 기울이거나 플래시를 끄세요'], ['Hơi tối, nên bật flash', '조금 어두워요, 플래시를 켜는 게 좋아요'],
    ['Ảnh rõ, đã tự khoanh vùng tờ giấy.', '선명해요, 종이 영역을 자동으로 잡았어요.'],
    ['Trang này có thể bị lỗi:', '이 페이지에 문제가 있을 수 있어요:'], ['Nên bấm', '추천:'], ['Chụp lại', '다시 찍기'], ['Chụp lại nhé.', '다시 찍어 주세요.'],
    ['Dùng trang này', '이 페이지 사용'], ['Đã lưu trang', '페이지 저장됨'], ['. Chụp trang tiếp theo.', '. 다음 페이지를 찍으세요.'], ['Chụp lại trang', '다시 찍을 페이지'],
    ['⟨x⟩ trang có thể bị lỗi, nên chụp lại', '⟨1⟩페이지에 문제가 있을 수 있어요, 다시 찍는 게 좋아요'],
    ['Camera chỉ chạy trên link https.', '카메라는 https 주소에서만 작동해요.'],
    ['Không mở được camera. Hãy cho phép quyền camera trong trình duyệt.', '카메라를 열 수 없어요. 브라우저에서 카메라 권한을 허용해 주세요.'],
    ['Máy hoặc trình duyệt này không cho web bật đèn flash. Hãy bật đèn pin của máy rồi chụp.', '이 기기나 브라우저는 웹에서 플래시를 켤 수 없어요. 휴대폰 손전등을 켜고 찍으세요.'],
    ['Đã thêm ⟨x⟩ ảnh', '사진 ⟨1⟩장 추가됨'], ['Ảnh ⟨x⟩/⟨x⟩', '사진 ⟨1⟩/⟨2⟩'],
    ['Cài Dun Scan lên màn hình chính', 'Dun Scan을 홈 화면에 추가'], ['Mở trang này bằng', '이 페이지를'], ['Bấm nút', '누르세요:'], ['(ô vuông có mũi tên ⬆).', '(위쪽 화살표 네모 ⬆).'],
    ['Chọn', '선택'], ['Thêm vào MH chính', '홈 화면에 추가'], ['Đã hiểu', '알겠어요'],
    // ---- sửa PDF, ký, sắp xếp
    ['Chọn công cụ trên thanh công cụ rồi thao tác trực tiếp trên trang.', '도구 막대에서 도구를 고른 뒤 페이지에서 바로 작업하세요.'],
    ['🖱 Chọn', '🖱 선택'], ['🅃 Sửa chữ có sẵn', '🅃 기존 글자 수정'], ['＋ Thêm chữ', '＋ 글자 추가'], ['✍ Vẽ tay', '✍ 손글씨'], ['🖍 Tô sáng', '🖍 형광펜'],
    ['Che xóa', '가리기'], ['Che trắng để xóa nội dung', '흰색으로 덮어 내용 지우기'], ['Chèn ảnh', '이미지 삽입'], ['🗑 Xóa mục đang chọn', '🗑 선택 항목 삭제'], ['↶ Hoàn tác', '↶ 실행 취소'],
    ['Bấm vào chữ có sẵn để sửa', '수정할 글자를 누르세요'], ['Bấm vào trang để thêm chữ', '글자를 넣을 곳을 누르세요'], ['Chọn, kéo để di chuyển, phím Delete để xóa', '선택하고 끌어서 이동, Delete 키로 삭제'],
    ['Nét vẽ', '선 굵기'], ['Màu mực', '펜 색'], ['1. Vẽ chữ ký', '1. 서명 그리기'], ['(bằng chuột hoặc ngón tay)', '(마우스나 손가락으로)'], ['Xóa, ký lại', '지우고 다시'],
    ['Hoặc tải ảnh chữ ký', '또는 서명 이미지 올리기'], ['2. Chọn trang rồi bấm vào chỗ muốn đặt chữ ký', '2. 페이지를 고르고 서명할 곳을 누르세요'],
    ['Hãy vẽ chữ ký trước.', '먼저 서명을 그려 주세요.'], ['Hãy bấm vào trang để chọn vị trí đặt chữ ký.', '페이지를 눌러 서명 위치를 정하세요.'],
    ['☑ Chọn tất cả', '☑ 전체 선택'], ['＋ Trang trắng', '＋ 빈 페이지'], ['Trang trắng', '빈 페이지'], ['🗑 Xóa trang đã chọn', '🗑 선택한 페이지 삭제'], ['⇪ Tách trang đã chọn ra file mới', '⇪ 선택한 페이지를 새 파일로'],
    ['Xoay tất cả', '전체 회전'], ['Lên', '위로'], ['Xuống', '아래로'], ['Bỏ file', '파일 빼기'], ['+ ⟨x⟩ file khác', '+ 다른 파일 ⟨1⟩개'], ['· đã chọn ⟨x⟩', '· ⟨1⟩개 선택됨'],
    ['Hãy tích chọn các trang muốn tách trước.', '먼저 나눌 페이지를 선택하세요.'], ['Không thể xóa hết tất cả các trang.', '모든 페이지를 삭제할 수는 없어요.'], ['Không còn trang nào để lưu.', '저장할 페이지가 없어요.'],
    ['kéo thả trang', '페이지 끌어 놓기'], ['chọn trang', '페이지 선택'], ['bỏ trang', '페이지 빼기'], ['chữ · ảnh', '글자 · 이미지'], ['chữ · ảnh · vẽ · che', '글자 · 이미지 · 그리기 · 가리기'], ['vẽ · gõ · ảnh', '그리기 · 입력 · 이미지'],
    ['mở được', '열기 가능'], ['mãi mãi', '영구'], ['[Trang trống]', '[빈 페이지]'], ['[Trang ⟨x⟩ không có chữ.]', '[⟨1⟩페이지에 글자가 없어요.]'], ['(trang không có chữ)', '(글자 없는 페이지)'], ['(không có chữ)', '(글자 없음)'],
    ['(không ai copy hay tìm lại được)', '(아무도 복사·검색할 수 없어요)'],
    ['Xem trước bên dưới. Bấm Bắt đầu để tạo PDF.', '아래에서 미리 보세요. 시작을 누르면 PDF를 만들어요.'],
    ['Đã mở. Xem trước bên dưới, chọn định dạng rồi bấm Bắt đầu.', '열었어요. 아래에서 미리 보고 형식을 고른 뒤 시작을 누르세요.'],
    // ---- tiến trình
    ['Đang OCR', 'OCR 중'], ['Đang nhận dạng chữ', '글자 인식 중'], ['Đang gộp ⟨x⟩', '합치는 중 ⟨1⟩'], ['Đang tạo PDF…', 'PDF 만드는 중…'], ['Đang tạo PDF ⟨x⟩…', 'PDF 만드는 중 ⟨1⟩…'],
    ['Đang chia cột cho Excel…', 'Excel 열 나누는 중…'], ['Đang chuẩn bị nội dung…', '내용 준비 중…'], ['Đang dịch đoạn ⟨x⟩/⟨x⟩…', '번역 중 ⟨1⟩/⟨2⟩…'], ['Đang dựng slide…', '슬라이드 만드는 중…'],
    ['Đang dựng trang xem trước…', '미리보기 만드는 중…'], ['Đang hiển thị trang ⟨x⟩/⟨x⟩', '페이지 표시 중 ⟨1⟩/⟨2⟩'], ['Đang khóa ⟨x⟩…', '잠그는 중 ⟨1⟩…'], ['Đang mở khóa ⟨x⟩…', '잠금 해제 중 ⟨1⟩…'],
    ['Đang kết nối Google…', 'Google 연결 중…'], ['Đang lưu…', '저장 중…'], ['Đang mở file HWP…', 'HWP 파일 여는 중…'], ['Đang nhúng font tiếng Hàn…', '한국어 글꼴 넣는 중…'], ['Đang nhúng font tiếng Việt…', '베트남어 글꼴 넣는 중…'],
    ['Đang nhận dạng trang ⟨x⟩/⟨x⟩… ⟨x⟩%', '페이지 인식 중 ⟨1⟩/⟨2⟩… ⟨3⟩%'], ['Đang tóm tắt phần ⟨x⟩/⟨x⟩…', '요약 중 ⟨1⟩/⟨2⟩…'], ['Đang tạo file ⟨x⟩/⟨x⟩', '파일 만드는 중 ⟨1⟩/⟨2⟩'],
    ['Đang tạo ảnh xem trước ⟨x⟩: ⟨x⟩/⟨x⟩', '미리보기 만드는 중 ⟨1⟩: ⟨2⟩/⟨3⟩'], ['Đang tải gói ngôn ngữ dịch (chỉ lần đầu)…', '번역 언어 팩 내려받는 중 (처음 한 번만)…'],
    ['Đang tải lên Google Drive và đổi sang ⟨x⟩…', 'Google Drive에 올려 ⟨1⟩(으)로 변환 중…'], ['Đang tải mô hình AI (chỉ lần đầu)…', 'AI 모델 내려받는 중 (처음 한 번만)…'],
    ['Đang tải mô hình nhận dạng chữ (lần đầu có thể mất 10 đến 30 giây)…', '글자 인식 모델 내려받는 중 (처음에는 10~30초 걸릴 수 있어요)…'], ['Đang xóa hẳn chữ dưới vùng che…', '가린 영역의 글자 삭제 중…'],
    ['Đang đọc trang ⟨x⟩/⟨x⟩', '페이지 읽는 중 ⟨1⟩/⟨2⟩'], ['Đang đọc ⟨x⟩: trang ⟨x⟩', '읽는 중 ⟨1⟩: ⟨2⟩페이지'], ['⟨x⟩: đang nén trang…', '⟨1⟩: 페이지 압축 중…'], ['⟨x⟩: đang nén ảnh…', '⟨1⟩: 이미지 압축 중…'],
    ['⟨x⟩ → ⟨x⟩ (giảm ⟨x⟩%)', '⟨1⟩ → ⟨2⟩ (⟨3⟩% 감소)'],
    ['Đã xóa ⟨x⟩ trang, còn ⟨x⟩ trang.', '⟨1⟩페이지 삭제, ⟨2⟩페이지 남음.'],
    ['File đã tối ưu sẵn, không nén thêm được ở mức này. Thử mức mạnh hơn.', '이미 최적화된 파일이라 이 단계로는 더 줄일 수 없어요. 더 강한 단계를 써 보세요.'],
    // ---- lỗi
    ['Cần ít nhất ⟨x⟩ file', '파일이 최소 ⟨1⟩개 필요해요'], ['Bỏ qua ⟨x⟩: công cụ này nhận ⟨x⟩.', '⟨1⟩ 건너뜀: 이 도구는 ⟨2⟩만 받아요.'],
    ['"⟨x⟩" có mật khẩu, chưa mở được.', '"⟨1⟩"에 비밀번호가 있어 열 수 없어요.'], ['"⟨x⟩" không có dữ liệu.', '"⟨1⟩"에 데이터가 없어요.'],
    ['Không đọc được "⟨x⟩". File có thể bị hỏng hoặc không phải PDF.', '"⟨1⟩"을(를) 읽을 수 없어요. 파일이 손상됐거나 PDF가 아니에요.'],
    ['Không đọc được "⟨x⟩". File .doc đời cũ (Word 97-2003) hãy mở bằng Word hoặc Google Docs rồi lưu lại thành .docx.', '"⟨1⟩"을(를) 읽을 수 없어요. 옛날 .doc 파일(Word 97-2003)은 Word나 Google Docs에서 열어 .docx로 다시 저장하세요.'],
    ['Không mở khóa được "⟨x⟩": mật khẩu chưa đúng (hoặc file bị hỏng).', '"⟨1⟩" 잠금 해제 실패: 비밀번호가 틀렸거나 파일이 손상됐어요.'],
    ['Trang "⟨x⟩" không có. File chỉ có ⟨x⟩ trang.', '"⟨1⟩" 페이지가 없어요. 파일은 ⟨2⟩페이지뿐이에요.'],
    ['Hãy nhập các trang cần lấy.', '추출할 페이지를 입력하세요.'], ['Hãy nhập các trang cần xóa.', '삭제할 페이지를 입력하세요.'], ['Hãy nhập mật khẩu.', '비밀번호를 입력하세요.'],
    ['Hãy nhập nội dung watermark.', '워터마크 내용을 입력하세요.'], ['Hai lần nhập mật khẩu không khớp.', '두 비밀번호가 서로 달라요.'], ['Sai mật khẩu.', '비밀번호가 틀렸어요.'],
    ['Chưa mở được file HWP.', 'HWP 파일을 아직 열지 못했어요.'], ['File HWPX bị hỏng.', 'HWPX 파일이 손상됐어요.'], ['Không tìm thấy nội dung trong file HWPX.', 'HWPX 파일에서 내용을 찾지 못했어요.'],
    ['Không đọc được file HWP này. Có thể file có mật khẩu, là HWP đời cũ (trước 2002), hoặc bị hỏng.', '이 HWP 파일을 읽을 수 없어요. 비밀번호가 있거나, 2002년 이전 HWP이거나, 손상된 파일일 수 있어요.'],
    ['Không đọc được file PowerPoint này. File .ppt đời cũ hãy lưu lại thành .pptx.', '이 PowerPoint 파일을 읽을 수 없어요. 옛날 .ppt 파일은 .pptx로 다시 저장하세요.'],
    ['Không tìm thấy slide nào.', '슬라이드를 찾지 못했어요.'], ['Chưa dựng được slide.', '슬라이드를 만들지 못했어요.'],
    ['Không tìm thấy chữ nào để dịch.', '번역할 글자를 찾지 못했어요.'], ['Không tìm thấy chữ nào để tóm tắt.', '요약할 글자를 찾지 못했어요.'], ['Ngôn ngữ nguồn và đích giống nhau.', '원문과 결과 언어가 같아요.'],
    ['Chrome trên máy này chưa hỗ trợ dịch từ "⟨x⟩" sang "⟨x⟩".', '이 기기의 Chrome은 "⟨1⟩" → "⟨2⟩" 번역을 아직 지원하지 않아요.'],
    ['Không tải được font tiếng Việt', '베트남어 글꼴을 불러오지 못했어요'], ['Không tải được font tiếng Hàn', '한국어 글꼴을 불러오지 못했어요'],
    ['Không đăng nhập được Google.', 'Google에 로그인하지 못했어요.'], ['Bạn đã đóng cửa sổ đăng nhập Google.', 'Google 로그인 창을 닫았어요.'],
    ['Trình duyệt đã chặn cửa sổ mới. Hãy cho phép pop-up cho trang này rồi thử lại.', '브라우저가 새 창을 막았어요. 이 사이트의 팝업을 허용하고 다시 시도하세요.'],
    ['Đã mở cửa sổ In. Chọn "Lưu thành PDF" (Save as PDF) để lưu.', '인쇄 창을 열었어요. "PDF로 저장"(Save as PDF)을 고르세요.'], ['Đã mở cửa sổ In. Chọn "Lưu thành PDF" (Save as PDF).', '인쇄 창을 열었어요. "PDF로 저장"(Save as PDF)을 고르세요.'],
    ['⟨x⟩ Đã mở trong ⟨x⟩ (lưu trong Google Drive của bạn).', '⟨1⟩ ⟨2⟩에서 열었어요 (내 Google Drive에 저장됨).'],
    ['Đã tải', '다운로드함:'], ['về máy và mở ⟨x⟩. Trong ⟨x⟩, bấm biểu tượng thư mục', '⟨1⟩을(를) 열었어요. ⟨2⟩에서 폴더 아이콘'], ['(Mở bộ chọn tệp)', '(파일 선택기 열기)'],
    ['Tải lên', '업로드'], ['→ chọn file vừa tải. Muốn đổi hẳn sang định dạng Google:', '→ 방금 받은 파일 선택. Google 형식으로 바꾸려면:'], ['Tệp → Lưu dưới dạng ⟨x⟩', '파일 → ⟨1⟩(으)로 저장'],
    ['lỗi không rõ', '알 수 없는 오류'], ['Mở lại', '다시 열기'],
    ['Có bản mới của Dun Scan', 'Dun Scan 새 버전이 있어요'], ['Cập nhật', '업데이트'],
    ['Đã lưu trên máy này', '이 기기에 저장됨'], ['Chỉ có trên trình duyệt này, không gửi đi đâu. Mở lại để xem, đổi bộ lọc, xuất định dạng khác.', '이 브라우저에만 저장되고 어디에도 보내지 않아요. 다시 열어서 보고, 필터를 바꾸고, 다른 형식으로 저장할 수 있어요.'],
    ['⟨x⟩ trang · ⟨x⟩', '⟨1⟩페이지 · ⟨2⟩'], ['Mở ⟨x⟩', '⟨1⟩ 열기'], ['Xóa khỏi Đã lưu', '저장 목록에서 삭제'],
    ['Xóa tài liệu này khỏi Đã lưu? Không khôi phục được.', '이 문서를 저장 목록에서 삭제할까요? 되돌릴 수 없어요.'],
    ['Đang mở trang ⟨x⟩/⟨x⟩…', '페이지 여는 중 ⟨1⟩/⟨2⟩…'],
    ['· chạm vào ảnh để xem to · giữ và kéo để đổi thứ tự', '· 사진을 누르면 크게 보기 · 길게 눌러 끌면 순서 변경'],
    ['Lọc', '필터'], ['Định dạng', '형식'], ['Tùy chọn', '설정'], ['Lưu thành', '저장 형식'], ['(chọn nhiều)', '(여러 개 선택)'], ['Word', 'Word'], ['Excel', 'Excel'],
    ['Gộp .zip', '.zip 묶기'], ['Xóa hết trang, làm lại', '모든 페이지 지우고 다시'], ['Công cụ scan', '스캔 도구'],
    ['0 đ', '0원'], ['Dịch & tóm tắt', '번역 & 요약'], ['Kẻ ô', '격자선'], ['Cao (180 dpi)', '높음 (180 dpi)'], ['Trang', '페이지'],
    ['Trang ⟨x⟩/⟨x⟩', '⟨1⟩/⟨2⟩페이지'], ['TRANG ⟨x⟩ / ⟨x⟩', '페이지 ⟨1⟩ / ⟨2⟩'],
    ['Chuyển sang tiếng Việt', 'Chuyển sang tiếng Việt'],
  ];
  // các câu ghép từ nhiều mảnh trong mã
  const KO_RE = [
    [/^Không tải được thư viện "(.+)"\. Kiểm tra kết nối mạng rồi thử lại\.$/, '"$1" 라이브러리를 불러오지 못했어요. 네트워크 연결을 확인하고 다시 시도하세요.'],
    [/^Khoảng trang không hợp lệ: "(.*)"\. Ví dụ đúng: 1-3, 5$/, '잘못된 페이지 범위: "$1". 예: 1-3, 5'],
    [/^Font dự phòng không hỗ trợ ký tự "(.*)"\. Hãy kiểm tra kết nối mạng để tải font tiếng Việt\.$/, '예비 글꼴이 "$1" 글자를 지원하지 않아요. 네트워크 연결을 확인해 베트남어 글꼴을 내려받으세요.'],
    [/^Không đọc được ảnh(?: "(.*)")?\.$/, (m, a) => a ? `"${a}" 이미지를 읽을 수 없어요.` : '이미지를 읽을 수 없어요.'],
    [/^Google từ chối: (.*)$/, 'Google 거부: $1'], [/^Google Drive báo lỗi (.*)$/, 'Google Drive 오류 $1'],
    [/^Không xử lý được file: (.*)$/, m => '파일을 처리하지 못했어요: ' + tr1(m.slice(m.indexOf(':') + 2))],
    [/^Không mở được ảnh này: (.*)$/, '이 사진을 열 수 없어요: $1'],
    [/^(.+) · Dun Scan$/, (m, a) => tr1(a) + ' · Dun Scan'],
    [/^(Đang OCR|Đang nhận dạng chữ) (.*?)… (\d+)%$/, (m, a, b, c) => `${a === 'Đang OCR' ? 'OCR 중' : '글자 인식 중'} ${b.replace(/^trang (\d+)$/, '$1페이지')}… ${c}%`],
  ];
  const SUBS = [['Ảnh (JPG, PNG, HEIC…)', '이미지 (JPG, PNG, HEIC…)'], [', chọn được nhiều file', ', 여러 파일 선택 가능']];

  const exact = new Map(), pats = [];
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const [vi, ko] of KO) {
    if (vi.includes('⟨x⟩')) pats.push([new RegExp('^' + vi.split('⟨x⟩').map(esc).join('(.+?)') + '$'), ko]);
    else exact.set(vi, ko);
  }
  function tr1(t) {
    const k = exact.get(t); if (k != null) return k;
    for (const [re, ko] of pats) { const m = t.match(re); if (m) return ko.replace(/⟨(\d)⟩/g, (_, n) => m[+n]); }
    for (const [re, rep] of KO_RE) if (re.test(t)) return t.replace(re, rep);
    let out = t; for (const [a, b] of SUBS) out = out.split(a).join(b);
    return out;
  }
  window.dunT = s => (LANG === 'ko' ? tr1(s) : s);

  if (LANG === 'ko') {
    const SKIP = 'SCRIPT,STYLE,TEXTAREA,CODE,PRE';
    const doText = n => {
      const v = n.nodeValue, t = v.trim(); if (!t || !/[A-Za-zÀ-ỹ]/.test(t)) return;
      const p = n.parentElement; if (!p || p.closest(SKIP) || p.isContentEditable || p.closest('.ed-layer, .files .name, .result .name, .rlist, .langbtn, #pnFmt')) return;
      const k = tr1(t); if (k !== t) n.nodeValue = v.replace(t, k);
    };
    const ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];
    const doEl = el => {
      for (const a of ATTRS) { const v = el.getAttribute?.(a); if (v) { const k = tr1(v.trim()); if (k !== v.trim()) el.setAttribute(a, k); } }
      if (el.tagName === 'META' && el.name === 'description') el.content = tr1(el.content);
    };
    const walk = root => {
      if (root.nodeType === 3) return doText(root);
      if (root.nodeType !== 1) return;
      doEl(root);
      const it = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
      let n; while ((n = it.nextNode())) n.nodeType === 3 ? doText(n) : doEl(n);
    };
    const start = () => {
      walk(document.documentElement);
      new MutationObserver(ms => {
        for (const m of ms) {
          if (m.type === 'characterData') doText(m.target);
          else if (m.type === 'attributes') doEl(m.target);
          else m.addedNodes.forEach(walk);
        }
      }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    const _alert = window.alert.bind(window); window.alert = m => _alert(tr1(String(m)));
    const _confirm = window.confirm.bind(window); window.confirm = m => _confirm(tr1(String(m)));
    // mặc định OCR/ngôn ngữ tài liệu: tiếng Hàn
    document.addEventListener('DOMContentLoaded', () => new MutationObserver(() => {
      document.querySelectorAll('select:not([data-ko])').forEach(s => { s.dataset.ko = 1; const o = [...s.options].find(o => o.value === 'kor+eng'); if (o) s.value = 'kor+eng'; });
    }).observe(document.body, { childList: true, subtree: true }));
  }

  // nút đổi ngôn ngữ
  document.addEventListener('DOMContentLoaded', () => {
    const bar = document.querySelector('.topbar .badge')?.parentElement; if (!bar) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn small langbtn';
    b.lang = LANG === 'ko' ? 'vi' : 'ko';
    b.textContent = LANG === 'ko' ? 'Tiếng Việt' : '한국어';
    b.setAttribute('aria-label', LANG === 'ko' ? 'Chuyển sang tiếng Việt' : '한국어로 보기');
    b.onclick = () => { localStorage.setItem('dun-lang', LANG === 'ko' ? 'vi' : 'ko'); location.reload(); };
    bar.insertBefore(b, document.querySelector('.topbar .badge'));
  });
})();
