/* Dun Scan: mọi xử lý chạy trong trình duyệt, không gửi file lên máy chủ. */
'use strict';

const { PDFDocument, degrees, rgb, StandardFonts } = PDFLib;
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';

/* ---------- Thư viện tải khi cần (để trang mở nhanh) ---------- */
const LIBS = {
  gis: 'https://accounts.google.com/gsi/client',
  mammoth: 'https://cdn.jsdelivr.net/npm/mammoth@1.6.0/mammoth.browser.min.js',
  html2pdf: 'https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js',
  html2canvas: 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js',
  tesseract: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
  docx: 'https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js',
  fontkit: 'https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js',
  sortable: 'https://cdn.jsdelivr.net/npm/sortablejs@1.15.2/Sortable.min.js',
};
const HWP_ESM = 'https://cdn.jsdelivr.net/npm/hwp.js@0.0.3/+esm';
const VN_FONT = 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/bevietnampro/BeVietnamPro-Regular.ttf';
const KR_FONT = 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/nanumgothic/NanumGothic-Regular.ttf';
const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/;

const _loaded = {};
function loadScript(key) {
  return (_loaded[key] ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = LIBS[key];
    s.onload = res;
    s.onerror = () => { delete _loaded[key]; rej(new Error('Không tải được thư viện "' + key + '". Kiểm tra kết nối mạng rồi thử lại.')); };
    document.head.appendChild(s);
  }));
}
let _fontBytes;
async function vnFont(pdfDoc) {
  await loadScript('fontkit');
  pdfDoc.registerFontkit(window.fontkit);
  _fontBytes ||= await fetch(VN_FONT).then(r => { if (!r.ok) throw new Error('Không tải được font tiếng Việt'); return r.arrayBuffer(); });
  return pdfDoc.embedFont(_fontBytes, { subset: false, features: { liga: false, clig: false, calt: false, dlig: false } });
}
let _krBytes;
async function krFont(pdfDoc) {
  await loadScript('fontkit');
  pdfDoc.registerFontkit(window.fontkit);
  _krBytes ||= await fetch(KR_FONT).then(r => { if (!r.ok) throw new Error('Không tải được font tiếng Hàn'); return r.arrayBuffer(); });
  return pdfDoc.embedFont(_krBytes, { subset: false });
}

/* ---------- Tiện ích ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const baseName = n => n.replace(/\.[^.]+$/, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function fmtSize(b) {
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
  return (b / 1048576).toFixed(2) + ' MB';
}
const pdfBlob = bytes => new Blob([bytes], { type: 'application/pdf' });
const canvasToBlob = (c, type = 'image/jpeg', q = 0.92) => new Promise(r => c.toBlob(r, type, q));
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

async function openPdfJs(file) {
  const buf = await file.arrayBuffer();
  try {
    return await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  } catch (e) {
    if (e && e.name === 'PasswordException') throw new Error(`"${file.name}" có mật khẩu, chưa mở được.`);
    throw new Error(`Không đọc được "${file.name}". File có thể bị hỏng hoặc không phải PDF.`);
  }
}
async function openPdfLib(file) {
  try { return await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true }); }
  catch { throw new Error(`Không đọc được "${file.name}". File có thể bị hỏng hoặc không phải PDF.`); }
}
async function renderPage(pdf, n, scale) {
  const page = await pdf.getPage(n);
  const vp = page.getViewport({ scale });
  const c = document.createElement('canvas');
  c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return c;
}
function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Không đọc được ảnh' + (src.name ? ' "' + src.name + '"' : '') + '.'));
    img.src = typeof src === 'string' ? src : URL.createObjectURL(src);
  });
}
function imageToCanvas(img, maxSide = 2600) {
  const s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
async function canvasesToPdf(canvases, { pageSize = 'a4', margin = 0, quality = 0.88 } = {}) {
  const pdf = await PDFDocument.create();
  for (const c of canvases) {
    const jpg = await pdf.embedJpg(await (await canvasToBlob(c, 'image/jpeg', quality)).arrayBuffer());
    if (pageSize === 'fit') {
      const w = jpg.width * 0.75, h = jpg.height * 0.75;
      pdf.addPage([w, h]).drawImage(jpg, { x: 0, y: 0, width: w, height: h });
    } else {
      let [W, H] = pageSize === 'letter' ? [612, 792] : [595.28, 841.89];
      if (jpg.width > jpg.height) [W, H] = [H, W];
      const s = Math.min((W - 2 * margin) / jpg.width, (H - 2 * margin) / jpg.height);
      const w = jpg.width * s, h = jpg.height * s;
      pdf.addPage([W, H]).drawImage(jpg, { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h });
    }
  }
  return pdfBlob(await pdf.save());
}
/* "1-3, 5" -> [[1,2,3],[5]] */
function parseRanges(str, total) {
  str = (str || '').trim();
  if (!str || /^(all|tất cả)$/i.test(str)) return [range(1, total)];
  return str.split(/[,;]/).map(s => s.trim()).filter(Boolean).map(part => {
    const m = part.match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    if (!m) throw new Error('Khoảng trang không hợp lệ: "' + part + '". Ví dụ đúng: 1-3, 5');
    let a = +m[1], b = m[2] ? +m[2] : a;
    if (a > b) [a, b] = [b, a];
    if (a < 1 || b > total) throw new Error(`Trang "${part}" không có. File chỉ có ${total} trang.`);
    return range(a, b);
  });
}
async function zipResults(items, zipName) {
  const zip = new JSZip();
  for (const it of items) zip.file(it.name, it.blob);
  return { blob: await zip.generateAsync({ type: 'blob' }), name: zipName };
}
/* Gom chữ pdf.js thành các dòng */
function textLines(tc) {
  const lines = []; let cur = null;
  for (const it of tc.items) {
    if (!('str' in it)) continue;
    const y = it.transform[5], h = Math.abs(it.transform[3]) || it.height || 10;
    if (!cur || Math.abs(y - cur.y) > h * 0.5) { cur = { y, h, gap: cur ? cur.y - y : 0, parts: [] }; lines.push(cur); }
    cur.parts.push(it.str);
    if (it.hasEOL) cur = null;
  }
  return lines.map(l => ({ text: l.parts.join('').replace(/\s+/g, ' ').trim(), size: l.h, gap: l.gap })).filter(l => l.text);
}

/* Ảnh preview: HTML in đẹp hoặc thành PDF qua html2pdf */
function docHtmlShell(inner, title = 'Tài liệu', pageMargin = '18mm') {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
  <style>*{box-sizing:border-box}@page{size:A4;margin:${pageMargin}}body{font-family:"Times New Roman","Noto Serif",serif;font-size:12pt;line-height:1.45;color:#000}
  img{max-width:100%}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:4px 6px;vertical-align:top}
  p{margin:0 0 6pt}h1,h2,h3{margin:12pt 0 6pt}</style></head><body>${inner}</body></html>`;
}
function printHtml(win, html) {
  if (!win) throw new Error('Trình duyệt đã chặn cửa sổ mới. Hãy cho phép pop-up cho trang này rồi thử lại.');
  win.document.open(); win.document.write(html); win.document.close();
  let done = false;
  const go = () => { if (done) return; done = true; win.focus(); win.print(); };
  win.onload = () => setTimeout(go, 300);
  setTimeout(go, 2000);
}
async function htmlToPdfBlob(innerHtml) {
  await loadScript('html2pdf');
  // Đưa HTML dạng chuỗi để html2pdf tự dựng khung (phần tử ẩn ngoài màn hình sẽ cho ra trang trắng)
  const html = `<div style="width:680px;background:#fff;color:#000;font:12pt/1.45 'Times New Roman',serif">
    <style>img{max-width:100%}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:4px 6px;vertical-align:top}p{margin:0 0 6pt}</style>${innerHtml}</div>`;
  {
    return await html2pdf().set({
      margin: [15, 15, 15, 15],
      image: { type: 'jpeg', quality: 0.95 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#fff' },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'], avoid: ['p', 'li', 'tr', 'img', 'h1', 'h2', 'h3', 'h4'] },
    }).from(html, 'string').outputPdf('blob');
  }
}
async function linesToDocx(pages, title) {
  await loadScript('docx');
  const { Document, Packer, Paragraph, TextRun, PageBreak } = window.docx;
  const children = [];
  pages.forEach((lines, i) => {
    if (!lines.length) children.push(new Paragraph({ children: [new TextRun({ text: `[Trang ${i + 1} không có chữ.]`, italics: true, color: '888888' })] }));
    lines.forEach(l => {
      if (l.gap > l.size * 2.2 && !l.color) children.push(new Paragraph({}));
      children.push(new Paragraph({ children: [new TextRun({ text: l.text, color: l.color, size: Math.round(Math.min(Math.max(l.size, 8), 32) * 2) })] }));
    });
    if (i < pages.length - 1) children.push(new Paragraph({ children: [new PageBreak()] }));
  });
  const doc = new Document({ title, sections: [{ children }] });
  return Packer.toBlob(doc);
}

/* =================================================================
   DANH SÁCH CÔNG CỤ
   Mỗi công cụ: id, name, icon, desc, group, accept, multiple, ui (HTML tùy chọn),
   setup(ctx), onFiles(files, ctx), run(files, ctx) -> [{blob, name, note}]
   ================================================================= */
const PDF = '.pdf,application/pdf';
const IMG = 'image/*,.heic,.heif';
const GROUPS = [
  ['convert', 'Chuyển đổi'],
  ['organize', 'Sắp xếp'],
  ['edit', 'Chỉnh sửa & ký'],
  ['security', 'Bảo mật'],
  ['ai', 'Dịch & tóm tắt (AI)'],
  ['optimize', 'Tối ưu'],
];

const TOOLS = [
/* ---------------- CHUYỂN ĐỔI ---------------- */
{
  id: 'hwp', group: 'convert', icon: '🇰🇷', name: 'Mở HWP / HWPX', hot: true, tag: 'Hàn Quốc',
  desc: 'Xem file 한글 (.hwp, .hwpx) không cần cài Hancom, đổi sang PDF, Word hoặc văn bản.',
  accept: '.hwp,.hwpx', multiple: false,
  ui: `<div class="opt"><span class="lbl">Xuất ra</span><div class="seg">
    <label><input type="radio" name="out" value="pdf" checked> PDF</label>
    <label><input type="radio" name="out" value="print"> PDF qua hộp thoại In <small>(chữ chọn được)</small></label>
    <label><input type="radio" name="out" value="docx"> Word (.docx)</label>
    <label><input type="radio" name="out" value="xlsx"> Excel (.xlsx)</label>
    <label><input type="radio" name="out" value="txt"> Văn bản (.txt)</label></div></div>
    <div id="hwpView" class="hwp-view" hidden></div>
    <p class="note">Hỗ trợ HWP 5.0 trở lên và HWPX. Bảng, hình phức tạp có thể hiển thị chưa giống hệt Hancom.</p>`,
  async onFiles(files, ctx) {
    const view = $('#hwpView'); view.innerHTML = ''; view.hidden = true; ctx.state.hwp = null;
    if (!files[0]) return;
    ctx.progress(0.2, 'Đang mở file HWP…');
    try {
      ctx.state.hwp = await openHwp(files[0], view);
      view.hidden = false; ctx.progress(1, 'Đã mở. Xem trước bên dưới, chọn định dạng rồi bấm Bắt đầu.');
    } catch (e) { ctx.fail(e); }
  },
  async run(files, ctx) {
    const h = ctx.state.hwp; if (!h) throw new Error('Chưa mở được file HWP.');
    const out = ctx.opt('out'), name = baseName(files[0].name);
    if (out === 'print') {
      const win = window.open('', '_blank');
      printHtml(win, docHtmlShell(h.printHtml(), name, h.pageMargin ?? '18mm'));
      return [{ note: 'Đã mở cửa sổ In. Chọn "Lưu thành PDF" (Save as PDF).' }];
    }
    if (out === 'xlsx') {
      await loadScript('xlsx');
      const sheets = [{ name: 'Văn bản', rows: h.text.split('\n').filter(t => t.trim()).map(t => [t.trim()]) }];
      $$('table', $('#hwpView')).filter(t => !t.parentElement.closest('table')).forEach((t, i) => {
        const ws = XLSX.utils.table_to_sheet(t, { raw: false });
        for (const k in ws) if (k[0] !== '!' && typeof ws[k].v === 'string') ws[k].v = ws[k].w = ws[k].v.replace(/\s+/g, ' ').trim();
        sheets.push({ name: `Bảng ${i + 1}`, ws });
      });
      return [{ blob: sheetsToXlsx(sheets), name: name + '.xlsx', note: sheets.length > 1 ? `${sheets.length - 1} bảng, mỗi bảng một trang tính` : 'chỉ có văn bản' }];
    }
    if (out === 'txt') return [{ blob: new Blob(['\ufeff' + h.text], { type: 'text/plain;charset=utf-8' }), name: name + '.txt' }];
    if (out === 'docx') {
      const pages = h.pagesText.map(t => t.split('\n').filter(s => s.trim()).map(text => ({ text, size: 11, gap: 0 })));
      return [{ blob: await linesToDocx(pages, name), name: name + '.docx' }];
    }
    return [{ blob: await h.toPdf(p => ctx.progress(p, 'Đang tạo PDF…')), name: name + '.pdf' }];
  },
},
{
  id: 'ocr', group: 'convert', icon: '🔎', name: 'OCR nhận dạng chữ', hot: true,
  desc: 'Biến ảnh/PDF scan thành PDF tìm kiếm được và văn bản. Có tiếng Việt, Hàn, Anh.', accept: PDF + ',' + IMG, multiple: true, reorder: true,
  ui: `<div class="opt"><label for="lang">Ngôn ngữ trong tài liệu</label><select id="lang">
    <option value="vie+eng">Tiếng Việt + Anh</option><option value="kor+eng">Tiếng Hàn + Anh</option>
    <option value="eng">Tiếng Anh</option><option value="vie+kor+eng">Việt + Hàn + Anh</option>
    <option value="jpn+eng">Tiếng Nhật + Anh</option><option value="chi_sim+eng">Tiếng Trung + Anh</option></select></div>
    <p class="note">Lần đầu sẽ tải dữ liệu ngôn ngữ (khoảng 5 đến 15 MB). Trình duyệt lưu lại nên lần sau nhanh hơn.</p>`,
  async run(files, ctx) {
    const canvases = [];
    for (const f of files) {
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
        const pdf = await openPdfJs(f);
        for (let i = 1; i <= pdf.numPages; i++) { ctx.progress(0, `Đang đọc ${f.name}: trang ${i}`); canvases.push(await renderPage(pdf, i, 2)); }
      } else canvases.push(imageToCanvas(await loadAnyImage(f), 3000));
    }
    const r = await ocrCanvases(canvases, ctx.opt('lang'), ctx);
    ctx.showText(r.text);
    const n = baseName(files[0].name);
    return [{ blob: r.pdf, name: n + '-ocr.pdf', note: 'PDF có lớp chữ ẩn: tìm kiếm, copy được' }, { blob: r.txt, name: n + '.txt' }];
  },
},
{
  id: 'img-to-pdf', group: 'convert', icon: '🖼️', name: 'Ảnh sang PDF',
  desc: 'Ghép ảnh JPG, PNG, WEBP thành một file PDF.', accept: IMG, multiple: true, reorder: true,
  ui: `<div class="opt"><span class="lbl">Khổ giấy</span><div class="seg">
    <label><input type="radio" name="page" value="a4" checked> A4 (tự xoay ngang/dọc)</label><label><input type="radio" name="page" value="fit"> Đúng kích thước ảnh</label></div></div>
    <div class="opt"><span class="lbl">Lề</span><div class="seg">
    <label><input type="radio" name="margin" value="0" checked> Không lề</label><label><input type="radio" name="margin" value="20"> Lề nhỏ</label><label><input type="radio" name="margin" value="40"> Lề lớn</label></div></div>`,
  async run(files, ctx) {
    const cs = [];
    for (const [i, f] of files.entries()) { ctx.progress(i / files.length, `Ảnh ${i + 1}/${files.length}`); cs.push(imageToCanvas(await loadAnyImage(f))); }
    return [{ blob: await canvasesToPdf(cs, { pageSize: ctx.opt('page'), margin: +ctx.opt('margin') }), name: files.length > 1 ? 'anh-gop.pdf' : baseName(files[0].name) + '.pdf' }];
  },
},
{
  id: 'pdf-to-img', group: 'convert', icon: '🌄', name: 'PDF sang ảnh',
  desc: 'Xuất mỗi trang PDF thành ảnh JPG hoặc PNG.', accept: PDF, multiple: false,
  ui: `<div class="row"><div class="opt"><label for="fmt">Định dạng</label><select id="fmt"><option value="jpg">JPG</option><option value="png">PNG</option></select></div>
    <div class="opt"><label for="dpi">Chất lượng</label><select id="dpi"><option value="1.5">Vừa (108 dpi)</option><option value="2.5" selected>Cao (180 dpi)</option><option value="4">Rất cao (288 dpi)</option></select></div>
    <div class="opt"><label for="pages">Trang <small>(trống = tất cả)</small></label><input type="text" id="pages" placeholder="vd: 1-3, 5"></div></div>`,
  async run(files, ctx) {
    const pdf = await openPdfJs(files[0]); const fmt = ctx.opt('fmt');
    const list = parseRanges(ctx.opt('pages'), pdf.numPages).flat(); const out = [];
    for (const [k, i] of list.entries()) {
      ctx.progress(k / list.length, `Trang ${i}/${pdf.numPages}`);
      const c = await renderPage(pdf, i, +ctx.opt('dpi'));
      out.push({ blob: await canvasToBlob(c, fmt === 'png' ? 'image/png' : 'image/jpeg', 0.92), name: `${baseName(files[0].name)}-trang-${i}.${fmt}` });
    }
    return out.length > 1 ? [await zipResults(out, baseName(files[0].name) + '-anh.zip'), ...(out.length <= 10 ? out : [])] : out;
  },
},

/* ---------------- SẮP XẾP ---------------- */
{
  id: 'organize', group: 'organize', icon: '🗂️', name: 'Sắp xếp trang', hot: true,
  desc: 'Kéo thả đổi thứ tự, xoay, xóa, chèn trang trắng, ghép nhiều PDF. Xem trước từng trang.', accept: PDF, multiple: true,
  ui: `<div id="orgBar" class="toolbar" hidden>
      <button class="btn small" data-a="rotAll">${ICON('rotate')}Xoay tất cả</button>
      <button class="btn small" data-a="blank">＋ Trang trắng</button>
      <button class="btn small" data-a="selAll">☑ Chọn tất cả</button>
      <button class="btn small" data-a="delSel">🗑 Xóa trang đã chọn</button>
      <button class="btn small" data-a="extract">⇪ Tách trang đã chọn ra file mới</button>
      <span class="note" id="orgCount"></span></div>
    <div id="orgGrid" class="org-grid"></div>`,
  runLabel: 'Lưu PDF',
  setup(ctx) { ctx.state.pages = []; ctx.state.docs = []; organizeBar(ctx); },
  async onFiles(files, ctx) { await organizeLoad(files, ctx); },
  async run(files, ctx) { return [{ blob: await organizeSave(ctx, ctx.state.pages), name: baseName(files[0].name) + '-da-sap-xep.pdf' }]; },
},
{
  id: 'merge', group: 'organize', icon: '🔗', name: 'Gộp PDF', hot: true,
  desc: 'Ghép nhiều file PDF thành một. Kéo lên xuống để đổi thứ tự.', accept: PDF, multiple: true, reorder: true, minFiles: 2,
  async run(files, ctx) {
    const out = await PDFDocument.create();
    for (const [i, f] of files.entries()) {
      ctx.progress(i / files.length, `Đang gộp ${f.name}`);
      const src = await openPdfLib(f);
      (await out.copyPages(src, src.getPageIndices())).forEach(p => out.addPage(p));
    }
    return [{ blob: pdfBlob(await out.save()), name: 'da-gop.pdf' }];
  },
},
{
  id: 'split', group: 'organize', icon: '✂️', name: 'Tách PDF',
  desc: 'Tách thành từng trang hoặc theo khoảng trang.', accept: PDF,
  ui: `<div class="opt"><span class="lbl">Cách tách</span><div class="seg">
    <label><input type="radio" name="mode" value="each" checked> Mỗi trang một file</label>
    <label><input type="radio" name="mode" value="ranges"> Theo khoảng</label></div></div>
    <div class="opt"><label for="ranges">Khoảng trang <small>(mỗi khoảng thành một file, vd: 1-3, 4-6, 7)</small></label><input type="text" id="ranges" placeholder="1-3, 4-6, 7"></div>`,
  async run(files, ctx) {
    const src = await openPdfLib(files[0]); const total = src.getPageCount();
    const groups = ctx.opt('mode') === 'each' ? range(1, total).map(i => [i]) : parseRanges(ctx.opt('ranges'), total);
    const out = [];
    for (const [k, g] of groups.entries()) {
      ctx.progress(k / groups.length, `Đang tạo file ${k + 1}/${groups.length}`);
      const d = await PDFDocument.create();
      (await d.copyPages(src, g.map(i => i - 1))).forEach(p => d.addPage(p));
      const label = g.length > 1 ? `${g[0]}-${g[g.length - 1]}` : g[0];
      out.push({ blob: pdfBlob(await d.save()), name: `${baseName(files[0].name)}-trang-${label}.pdf` });
    }
    return out.length > 1 ? [await zipResults(out, baseName(files[0].name) + '-da-tach.zip'), ...(out.length <= 10 ? out : [])] : out;
  },
},
{
  id: 'extract', group: 'organize', icon: '📑', name: 'Trích xuất trang',
  desc: 'Lấy một số trang ra thành file PDF mới.', accept: PDF,
  ui: `<div class="opt"><label for="pages">Các trang cần lấy</label><input type="text" id="pages" placeholder="vd: 1, 3-5, 9"></div>`,
  async run(files, ctx) {
    const src = await openPdfLib(files[0]);
    if (!ctx.opt('pages').trim()) throw new Error('Hãy nhập các trang cần lấy.');
    const list = parseRanges(ctx.opt('pages'), src.getPageCount()).flat();
    const d = await PDFDocument.create();
    (await d.copyPages(src, list.map(i => i - 1))).forEach(p => d.addPage(p));
    return [{ blob: pdfBlob(await d.save()), name: baseName(files[0].name) + '-trich.pdf' }];
  },
},
{
  id: 'delete', group: 'organize', icon: '🗑️', name: 'Xóa trang',
  desc: 'Bỏ những trang không cần khỏi PDF.', accept: PDF,
  ui: `<div class="opt"><label for="pages">Các trang cần xóa</label><input type="text" id="pages" placeholder="vd: 2, 5-7"></div>`,
  async run(files, ctx) {
    const d = await openPdfLib(files[0]); const total = d.getPageCount();
    if (!ctx.opt('pages').trim()) throw new Error('Hãy nhập các trang cần xóa.');
    const del = [...new Set(parseRanges(ctx.opt('pages'), total).flat())].sort((a, b) => b - a);
    if (del.length >= total) throw new Error('Không thể xóa hết tất cả các trang.');
    del.forEach(i => d.removePage(i - 1));
    return [{ blob: pdfBlob(await d.save()), name: baseName(files[0].name) + '-da-xoa.pdf', note: `Đã xóa ${del.length} trang, còn ${total - del.length} trang.` }];
  },
},
{
  id: 'rotate', group: 'organize', icon: '🔄', name: 'Xoay PDF',
  desc: 'Xoay tất cả hoặc một số trang.', accept: PDF, multiple: true,
  ui: `<div class="opt"><span class="lbl">Góc xoay</span><div class="seg">
    <label><input type="radio" name="angle" value="90" checked> 90° phải</label><label><input type="radio" name="angle" value="180"> 180°</label><label><input type="radio" name="angle" value="270"> 90° trái</label></div></div>
    <div class="opt"><label for="pages">Trang <small>(trống = tất cả)</small></label><input type="text" id="pages" placeholder="vd: 1, 3-4"></div>`,
  async run(files, ctx) {
    const out = [];
    for (const f of files) {
      const d = await openPdfLib(f); const pages = d.getPages();
      parseRanges(ctx.opt('pages'), pages.length).flat().forEach(i => {
        const p = pages[i - 1]; p.setRotation(degrees((p.getRotation().angle + +ctx.opt('angle')) % 360));
      });
      out.push({ blob: pdfBlob(await d.save()), name: baseName(f.name) + '-da-xoay.pdf' });
    }
    return out;
  },
},

/* ---------------- CHỈNH SỬA ---------------- */
{
  id: 'edit', group: 'edit', icon: '✏️', name: 'Chỉnh sửa PDF', hot: true,
  desc: 'Sửa chữ có sẵn, thêm chữ, vẽ, tô sáng, che xóa, chèn ảnh, ghi chú.', accept: PDF, multiple: false,
  ui: `<div id="edBar" class="toolbar ed-bar" hidden>
      <div class="seg tools">
        <label title="Chọn, kéo để di chuyển, phím Delete để xóa"><input type="radio" name="edtool" value="select" checked> 🖱 Chọn</label>
        <label title="Bấm vào chữ có sẵn để sửa"><input type="radio" name="edtool" value="edittext"> 🅃 Sửa chữ có sẵn</label>
        <label title="Bấm vào trang để thêm chữ"><input type="radio" name="edtool" value="text"> ＋ Thêm chữ</label>
        <label><input type="radio" name="edtool" value="draw"> ✍ Vẽ tay</label>
        <label><input type="radio" name="edtool" value="highlight"> 🖍 Tô sáng</label>
        <label><input type="radio" name="edtool" value="rect"> ▭ Khung</label>
        <label title="Che trắng để xóa nội dung"><input type="radio" name="edtool" value="whiteout"> Che xóa</label>
        <label><input type="radio" name="edtool" value="image"> Chèn ảnh</label>
      </div>
      <div class="row ed-props">
        <label>Màu <input type="color" id="edColor" value="#d32f2f"></label>
        <label>Cỡ chữ <input type="number" id="edSize" value="14" min="6" max="96"></label>
        <label>Nét vẽ <input type="number" id="edWidth" value="2" min="1" max="20"></label>
        <button class="btn small" id="edUndo">↶ Hoàn tác</button>
        <button class="btn small" id="edDel">🗑 Xóa mục đang chọn</button>
      </div>
      <input type="file" id="edImg" accept="image/*" hidden>
    </div>
    <div class="opt" style="margin-top:10px"><label><input type="checkbox" id="edRedact" checked> Xóa hẳn chữ gốc nằm dưới vùng "Che xóa" và "Sửa chữ có sẵn" <small>(không ai copy hay tìm lại được)</small></label></div>
    <div id="edPages" class="ed-pages"></div>`,
  runLabel: 'Lưu PDF',
  setup(ctx) { editorSetup(ctx); },
  async onFiles(files, ctx) { await editorLoad(files[0], ctx); },
  async run(files, ctx) { return [{ blob: await editorSave(files[0], ctx), name: baseName(files[0].name) + '-da-sua.pdf' }]; },
},
{
  id: 'sign', group: 'edit', icon: '🖋️', name: 'Ký tên PDF', hot: true,
  desc: 'Vẽ chữ ký rồi đặt vào vị trí bất kỳ trên trang.', accept: PDF, multiple: false,
  ui: `<div class="opt"><span class="lbl">1. Vẽ chữ ký <small>(bằng chuột hoặc ngón tay)</small></span>
      <canvas id="sigPad" class="sigpad" width="900" height="300"></canvas>
      <div class="row" style="margin-top:8px"><label>Màu mực <select id="sigColor"><option value="#0b2a8a">Xanh</option><option value="#111111">Đen</option><option value="#b71c1c">Đỏ</option></select></label>
      <button class="btn small" id="sigClear" type="button">Xóa, ký lại</button>
      <label class="btn small" style="text-align:center">Hoặc tải ảnh chữ ký <input type="file" id="sigUpload" accept="image/*" hidden></label></div></div>
    <div class="opt"><span class="lbl">2. Chọn trang rồi bấm vào chỗ muốn đặt chữ ký</span>
      <div class="row"><label>Trang <select id="sigPage"></select></label>
      <label>Kích thước <input type="range" id="sigW" min="8" max="60" value="25"></label></div>
      <div id="sigPrev" class="sig-preview" hidden><canvas id="sigPageCanvas"></canvas><img id="sigGhost" alt="" hidden></div></div>`,
  setup(ctx) { signSetup(ctx); },
  async onFiles(files, ctx) { await signLoad(files[0], ctx); },
  async run(files, ctx) { return [{ blob: await signSave(files[0], ctx), name: baseName(files[0].name) + '-da-ky.pdf' }]; },
},
{
  id: 'watermark', group: 'edit', icon: '💧', name: 'Đóng dấu watermark',
  desc: 'Chèn chữ mờ (vd: BẢN MẬT) lên mọi trang.', accept: PDF, multiple: true,
  ui: `<div class="opt"><label for="wmText">Nội dung</label><input type="text" id="wmText" value="BẢN SAO"></div>
    <div class="row"><div class="opt"><label for="wmOpacity">Độ mờ</label><input type="range" id="wmOpacity" min="5" max="60" value="18"></div>
    <div class="opt"><label for="wmSize">Kích thước</label><select id="wmSize"><option value="0.45">Nhỏ</option><option value="0.65" selected>Vừa</option><option value="0.85">Lớn</option></select></div>
    <div class="opt"><label for="wmAngle">Hướng</label><select id="wmAngle"><option value="45">Chéo</option><option value="0">Ngang</option></select></div>
    <div class="opt"><label for="wmColor">Màu</label><input type="color" id="wmColor" value="#c62828"></div></div>`,
  async run(files, ctx) {
    const text = ctx.opt('wmText').trim(); if (!text) throw new Error('Hãy nhập nội dung watermark.');
    await document.fonts.load('800 40px "Be Vietnam Pro"').catch(() => {});
    const c = document.createElement('canvas'), g = c.getContext('2d'), fs = 160;
    g.font = `800 ${fs}px "Be Vietnam Pro", sans-serif`;
    c.width = Math.ceil(g.measureText(text).width) + 40; c.height = Math.ceil(fs * 1.4);
    g.font = `800 ${fs}px "Be Vietnam Pro", sans-serif`; g.fillStyle = ctx.opt('wmColor'); g.textBaseline = 'middle';
    g.fillText(text, 20, c.height / 2);
    const pngBytes = await (await canvasToBlob(c, 'image/png')).arrayBuffer();
    const out = [];
    for (const f of files) {
      const d = await openPdfLib(f); const png = await d.embedPng(pngBytes);
      const th = +ctx.opt('wmAngle') * Math.PI / 180;
      for (const p of d.getPages()) {
        const { width: W, height: H } = p.getSize();
        const w = (th ? Math.hypot(W, H) : W) * +ctx.opt('wmSize'), h = w * c.height / c.width;
        const cx = W / 2, cy = H / 2, cos = Math.cos(th), sin = Math.sin(th);
        p.drawImage(png, { x: cx - (w * cos - h * sin) / 2, y: cy - (w * sin + h * cos) / 2, width: w, height: h, rotate: degrees(+ctx.opt('wmAngle')), opacity: ctx.opt('wmOpacity') / 100 });
      }
      out.push({ blob: pdfBlob(await d.save()), name: baseName(f.name) + '-watermark.pdf' });
    }
    return out;
  },
},
{
  id: 'page-numbers', group: 'edit', icon: '🔢', name: 'Đánh số trang',
  desc: 'Thêm số trang vào đầu hoặc cuối mỗi trang.', accept: PDF, multiple: true,
  ui: `<div class="row"><div class="opt"><label for="pnPos">Vị trí</label><select id="pnPos">
    <option value="bc">Dưới, giữa</option><option value="br">Dưới, phải</option><option value="bl">Dưới, trái</option><option value="tc">Trên, giữa</option><option value="tr">Trên, phải</option></select></div>
    <div class="opt"><label for="pnFmt">Kiểu</label><select id="pnFmt"><option value="{n}">1</option><option value="{n} / {t}">1 / 10</option><option value="Trang {n}">Trang 1</option><option value="Trang {n} / {t}">Trang 1 / 10</option><option value="{n} 페이지">1 페이지</option><option value="{n} / {t} 페이지">1 / 10 페이지</option><option value="Page {n}">Page 1</option><option value="- {n} -">- 1 -</option></select></div>
    <div class="opt"><label for="pnStart">Bắt đầu từ số</label><input type="number" id="pnStart" value="1" min="0"></div>
    <div class="opt"><label for="pnSize">Cỡ chữ</label><input type="number" id="pnSize" value="11" min="6" max="40"></div></div>`,
  async run(files, ctx) {
    const out = [];
    for (const f of files) {
      const d = await openPdfLib(f);
      const font = /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF]/.test(ctx.opt('pnFmt')) ? await krFont(d) : await d.embedFont(StandardFonts.Helvetica);
      const pages = d.getPages(), size = +ctx.opt('pnSize'), start = +ctx.opt('pnStart'), pos = ctx.opt('pnPos');
      pages.forEach((p, i) => {
        const t = ctx.opt('pnFmt').replaceAll('{n}', i + start).replaceAll('{t}', pages.length + start - 1);
        const { width: W, height: H } = p.getSize(), tw = font.widthOfTextAtSize(t, size), m = 28;
        const x = pos[1] === 'c' ? (W - tw) / 2 : pos[1] === 'r' ? W - m - tw : m;
        const y = pos[0] === 'b' ? m - size / 2 : H - m;
        p.drawText(t, { x, y, size, font, color: rgb(0.2, 0.2, 0.2) });
      });
      out.push({ blob: pdfBlob(await d.save()), name: baseName(f.name) + '-so-trang.pdf' });
    }
    return out;
  },
},

/* ---------------- TỐI ƯU ---------------- */
];

/* =================================================================
   OCR
   ================================================================= */
async function ocrCanvases(canvases, lang, ctx, { paper = 'a4' } = {}) {
  await loadScript('tesseract');
  ctx.progress(0, 'Đang tải mô hình nhận dạng chữ (lần đầu có thể mất 10 đến 30 giây)…');
  let idx = 0;
  const worker = await Tesseract.createWorker(lang, 1, {
    logger: m => { if (m.status === 'recognizing text') ctx.progress((idx + m.progress) / canvases.length, `Đang nhận dạng trang ${idx + 1}/${canvases.length}… ${Math.round(m.progress * 100)}%`); },
  });
  const texts = [], merged = await PDFDocument.create();
  try {
    for (idx = 0; idx < canvases.length; idx++) {
      const { data } = await worker.recognize(canvases[idx], {}, { text: true, pdf: true });
      texts.push(data.text.trim());
      const one = await PDFDocument.load(new Uint8Array(data.pdf));
      (await merged.copyPages(one, one.getPageIndices())).forEach(p => {
        // Tesseract tạo trang theo kích thước ảnh: thu về khổ giấy thật
        const { width, height } = p.getSize();
        const target = paper === 'fit' ? null : paper === 'letter' ? [612, 792] : [595.28, 841.89];
        const f = target ? Math.min(target[width > height ? 1 : 0] / width, target[width > height ? 0 : 1] / height) : 72 / 150;
        p.scale(f, f);
        merged.addPage(p);
      });
    }
  } finally { await worker.terminate(); }
  const text = texts.map((t, i) => canvases.length > 1 ? `--- Trang ${i + 1} ---\n${t}` : t).join('\n\n');
  return { text, pagesText: texts, pdf: pdfBlob(await merged.save()), txt: new Blob(['\ufeff' + text], { type: 'text/plain;charset=utf-8' }) };
}

/* =================================================================
   HWP / HWPX
   ================================================================= */
let _hwpMod;
async function openHwp(file, view) {
  const buf = new Uint8Array(await file.arrayBuffer());
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b; // HWPX là file zip
  if (isZip) return openHwpx(buf, view);
  _hwpMod ||= import(HWP_ESM);
  const { Viewer } = await _hwpMod;
  const holder = document.createElement('div');
  holder.className = 'hwp-holder'; view.appendChild(holder);
  let viewer;
  try { viewer = new Viewer(holder, buf, { type: 'array' }); }
  catch (e) { console.error(e); throw new Error('Không đọc được file HWP này. Có thể file có mật khẩu, là HWP đời cũ (trước 2002), hoặc bị hỏng.'); }
  const pages = viewer.pages;
  const pagesText = pages.map(p => p.innerText.replace(/\n{3,}/g, '\n\n').trim());
  return {
    pagesText, text: pagesText.join('\n\n'),
    pageMargin: '0',
    printHtml: () => pages.map(p => { const c = p.cloneNode(true); c.style.boxShadow = 'none'; c.style.margin = '0'; return c.outerHTML; }).join(''),
    toPdf: progress => domPagesToPdf(pages, { progress }),
  };
}
function nearestP(node) { let n = node.parentNode; while (n && n.localName !== 'p') n = n.parentNode; return n; }
/* =================================================================
   SẮP XẾP TRANG
   ================================================================= */
async function organizeLoad(files, ctx) {
  const st = ctx.state, grid = $('#orgGrid');
  for (const f of files.slice(st.docs.length)) {
    const docIdx = st.docs.length;
    const pdf = await openPdfJs(f);
    st.docs.push({ file: f, pdf });
    for (let i = 1; i <= pdf.numPages; i++) {
      ctx.progress(i / pdf.numPages, `Đang tạo ảnh xem trước ${f.name}: ${i}/${pdf.numPages}`);
      const pg = { id: Math.random().toString(36).slice(2), doc: docIdx, index: i - 1, rot: 0, sel: false };
      pg.thumb = await renderPage(pdf, i, 0.35);
      st.pages.push(pg);
      grid.appendChild(orgCard(pg, ctx));
    }
  }
  ctx.progress(1, '');
  $('#orgBar').hidden = !st.pages.length;
  orgRefresh(ctx);
  await loadScript('sortable');
  if (!st.sortable) st.sortable = Sortable.create(grid, {
    animation: 160, ghostClass: 'org-ghost',
    onEnd: () => { const order = $$('.org-card', grid).map(e => e.dataset.id); st.pages.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); orgRefresh(ctx); },
  });
}
function orgCard(pg, ctx) {
  const el = document.createElement('div');
  el.className = 'org-card'; el.dataset.id = pg.id;
  el.innerHTML = `<div class="org-thumb"></div>
    <div class="org-ctl"><label title="Chọn"><input type="checkbox"></label><span class="org-num"></span>
    <button type="button" title="Xoay" aria-label="Xoay" data-a="rot">${ICON('rotate')}</button><button type="button" title="Xóa trang" aria-label="Xóa trang" data-a="del">${ICON('x')}</button></div>`;
  const th = $('.org-thumb', el);
  if (pg.thumb) th.appendChild(pg.thumb); else th.innerHTML = '<div class="blank">Trang trắng</div>';
  $('input', el).onchange = e => { pg.sel = e.target.checked; el.classList.toggle('sel', pg.sel); orgRefresh(ctx); };
  $('[data-a=rot]', el).onclick = () => { pg.rot = (pg.rot + 90) % 360; th.style.transform = `rotate(${pg.rot}deg)`; };
  $('[data-a=del]', el).onclick = () => { ctx.state.pages = ctx.state.pages.filter(p => p !== pg); el.remove(); orgRefresh(ctx); };
  return el;
}
function orgRefresh(ctx) {
  const st = ctx.state;
  $$('.org-card').forEach(el => { const i = st.pages.findIndex(p => p.id === el.dataset.id); $('.org-num', el).textContent = i + 1; });
  const sel = st.pages.filter(p => p.sel).length;
  $('#orgCount').textContent = `${st.pages.length} trang` + (sel ? ` · đã chọn ${sel}` : '');
  ctx.setReady(st.pages.length > 0);
}
function organizeBar(ctx) {
  $('#orgBar').addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    const st = ctx.state;
    if (a === 'rotAll') st.pages.forEach(p => { p.rot = (p.rot + 90) % 360; $(`.org-card[data-id="${p.id}"] .org-thumb`).style.transform = `rotate(${p.rot}deg)`; });
    if (a === 'selAll') { const all = !st.pages.every(p => p.sel); st.pages.forEach(p => { p.sel = all; const el = $(`.org-card[data-id="${p.id}"]`); $('input', el).checked = all; el.classList.toggle('sel', all); }); }
    if (a === 'blank') { const pg = { id: Math.random().toString(36).slice(2), blank: true, rot: 0, sel: false }; st.pages.push(pg); $('#orgGrid').appendChild(orgCard(pg, ctx)); }
    if (a === 'delSel') { st.pages.filter(p => p.sel).forEach(p => $(`.org-card[data-id="${p.id}"]`).remove()); st.pages = st.pages.filter(p => !p.sel); }
    if (a === 'extract') {
      const sel = st.pages.filter(p => p.sel);
      if (!sel.length) return ctx.fail(new Error('Hãy tích chọn các trang muốn tách trước.'));
      ctx.showResults([{ blob: await organizeSave(ctx, sel), name: 'trang-da-chon.pdf' }]);
    }
    orgRefresh(ctx);
  });
}
async function organizeSave(ctx, pages) {
  if (!pages.length) throw new Error('Không còn trang nào để lưu.');
  const st = ctx.state, out = await PDFDocument.create(), libDocs = {};
  for (const [k, pg] of pages.entries()) {
    ctx.progress(k / pages.length, 'Đang lưu…');
    let page;
    if (pg.blank) {
      const prev = out.getPageCount() ? out.getPage(out.getPageCount() - 1).getSize() : { width: 595.28, height: 841.89 };
      page = out.addPage([prev.width, prev.height]);
    } else {
      libDocs[pg.doc] ||= await openPdfLib(st.docs[pg.doc].file);
      [page] = await out.copyPages(libDocs[pg.doc], [pg.index]);
      out.addPage(page);
    }
    page.setRotation(degrees((page.getRotation().angle + pg.rot) % 360));
  }
  return pdfBlob(await out.save());
}

/* =================================================================
   TRÌNH SỬA PDF
   Đối tượng lưu theo đơn vị point của PDF, gốc tọa độ góc trên-trái.
   ================================================================= */
function editorSetup(ctx) {
  const st = ctx.state;
  Object.assign(st, { objs: [], pagesInfo: [], selected: null, history: [] });
  const tool = () => ctx.opt('edtool');
  $$('input[name=edtool]').forEach(r => r.addEventListener('change', () => {
    $('#edPages').dataset.tool = tool(); edSelect(ctx, null);
  }));
  $('#edUndo').onclick = () => { const last = st.history.pop(); if (last) { st.objs = st.objs.filter(o => o !== last); edRenderAll(ctx); } };
  $('#edDel').onclick = () => edDelete(ctx);
  $('#edColor').oninput = () => { const o = st.selected; if (o && o.type !== 'whiteout' && o.type !== 'image') { o.color = $('#edColor').value; edRenderPage(ctx, o.page); } };
  $('#edSize').oninput = () => { const o = st.selected; if (o?.type === 'text') { o.size = +$('#edSize').value || 14; edRenderPage(ctx, o.page); } };
  const onKey = e => {
    if ((e.key === 'Delete' || e.key === 'Backspace') && st.selected && !e.target.isContentEditable && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); edDelete(ctx); }
    if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !e.target.isContentEditable) { e.preventDefault(); $('#edUndo').click(); }
  };
  document.addEventListener('keydown', onKey);
  ctx.cleanup(() => document.removeEventListener('keydown', onKey));
  $('#edImg').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f || !st.pendingImg) return;
    const img = await loadImage(f); const c = imageToCanvas(img, 1600);
    const { page, x, y } = st.pendingImg, W = st.pagesInfo[page].w;
    const w = W * 0.3, h = w * c.height / c.width;
    edAdd(ctx, { type: 'image', page, x: x - w / 2, y: y - h / 2, w, h, src: c.toDataURL('image/png') });
    st.pendingImg = null;
  };
}
function edAdd(ctx, o) { ctx.state.objs.push(o); ctx.state.history.push(o); edRenderPage(ctx, o.page); edSelect(ctx, o); return o; }
function edDelete(ctx) { const st = ctx.state, o = st.selected; if (!o) return; st.objs = st.objs.filter(x => x !== o); st.selected = null; edRenderPage(ctx, o.page); }
function edSelect(ctx, o) {
  ctx.state.selected = o;
  $$('.ed-obj.sel').forEach(e => e.classList.remove('sel'));
  if (o?.el) o.el.classList.add('sel');
  if (o?.type === 'text') $('#edSize').value = o.size;
}
async function editorLoad(file, ctx) {
  const st = ctx.state, box = $('#edPages');
  box.innerHTML = ''; st.objs = []; st.history = []; st.pagesInfo = [];
  const pdf = await openPdfJs(file);
  $('#edBar').hidden = false; box.dataset.tool = ctx.opt('edtool');
  for (let i = 1; i <= pdf.numPages; i++) {
    ctx.progress(i / pdf.numPages, `Đang hiển thị trang ${i}/${pdf.numPages}`);
    const page = await pdf.getPage(i), vp1 = page.getViewport({ scale: 1 });
    const canvas = await renderPage(pdf, i, 2);
    const wrap = document.createElement('div');
    wrap.className = 'ed-page'; wrap.style.aspectRatio = `${vp1.width} / ${vp1.height}`;
    wrap.innerHTML = `<div class="ed-num">Trang ${i}</div>`;
    wrap.appendChild(canvas);
    const layer = document.createElement('div'); layer.className = 'ed-layer'; wrap.appendChild(layer);
    box.appendChild(wrap);
    const info = { w: vp1.width, h: vp1.height, layer, wrap, rotation: page.rotate, texts: [] };
    st.pagesInfo.push(info);
    // chữ có sẵn để "Sửa chữ có sẵn"
    const tc = await page.getTextContent();
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const tx = pdfjsLib.Util.transform(vp1.transform, it.transform);
      const size = Math.hypot(tx[2], tx[3]);
      info.texts.push({ str: it.str, x: tx[4], base: tx[5], size, w: it.width * (vp1.width / page.view[2]) || size * it.str.length * 0.5 });
    }
    edBindPage(ctx, i - 1);
    edRenderPage(ctx, i - 1);
  }
  ctx.progress(1, 'Chọn công cụ trên thanh công cụ rồi thao tác trực tiếp trên trang.');
  ctx.setReady(true);
}
function edPt(ctx, pi, e) {
  const info = ctx.state.pagesInfo[pi], r = info.layer.getBoundingClientRect();
  return { x: (e.clientX - r.left) * info.w / r.width, y: (e.clientY - r.top) * info.h / r.height, k: r.width / info.w };
}
function edBindPage(ctx, pi) {
  const st = ctx.state, info = st.pagesInfo[pi], layer = info.layer;
  let drag = null;
  layer.addEventListener('pointerdown', e => {
    const tool = ctx.opt('edtool'), p = edPt(ctx, pi, e);
    const color = $('#edColor').value, width = +$('#edWidth').value || 2;
    const hitObj = e.target.closest('.ed-obj');
    if (tool === 'select' || (hitObj && tool !== 'draw')) {
      if (!hitObj) { edSelect(ctx, null); return; }
      const o = st.objs.find(x => x.el === hitObj); edSelect(ctx, o);
      if (o.type === 'text' && e.target.isContentEditable && tool !== 'select') return;
      if (o.type === 'text' && document.activeElement === o.el) return;
      drag = { mode: 'move', o, sx: p.x, sy: p.y, ox: o.x, oy: o.y, pts: o.points?.map(q => [...q]) };
    } else if (tool === 'text') {
      e.preventDefault();
      const size = +$('#edSize').value || 14;
      const o = edAdd(ctx, { type: 'text', page: pi, x: p.x, y: p.y - size * 0.6, text: '', size, color });
      setTimeout(() => o.el.focus(), 0); return;
    } else if (tool === 'edittext') {
      const t = info.texts.find(t => p.x >= t.x - 1 && p.x <= t.x + t.w + 1 && p.y >= t.base - t.size && p.y <= t.base + t.size * 0.3);
      if (!t) return;
      e.preventDefault();
      const pad = t.size * 0.15;
      st.objs.push({ type: 'whiteout', page: pi, x: t.x - pad, y: t.base - t.size - pad / 2, w: t.w + pad * 2, h: t.size * 1.3 + pad });
      const o = edAdd(ctx, { type: 'text', page: pi, x: t.x, y: t.base - t.size * 0.97, text: t.str, size: Math.round(t.size * 10) / 10, color: '#000000' });
      t.used = true; info.texts = info.texts.filter(x => x !== t);
      setTimeout(() => { o.el.focus(); document.getSelection().selectAllChildren(o.el); }, 0); return;
    } else if (tool === 'image') {
      st.pendingImg = { page: pi, x: p.x, y: p.y }; $('#edImg').click(); return;
    } else if (tool === 'draw') {
      e.preventDefault();
      const o = edAdd(ctx, { type: 'draw', page: pi, points: [[p.x, p.y]], color, width });
      drag = { mode: 'draw', o };
    } else {
      e.preventDefault();
      const o = edAdd(ctx, { type: tool, page: pi, x: p.x, y: p.y, w: 0, h: 0, color: tool === 'highlight' ? '#ffeb3b' : color, width });
      drag = { mode: 'box', o, sx: p.x, sy: p.y };
    }
    layer.setPointerCapture(e.pointerId);
  });
  layer.addEventListener('pointermove', e => {
    if (!drag) return;
    const p = edPt(ctx, pi, e), o = drag.o;
    if (drag.mode === 'draw') o.points.push([p.x, p.y]);
    else if (drag.mode === 'box') { o.x = Math.min(p.x, drag.sx); o.y = Math.min(p.y, drag.sy); o.w = Math.abs(p.x - drag.sx); o.h = Math.abs(p.y - drag.sy); }
    else if (drag.mode === 'move') {
      const dx = p.x - drag.sx, dy = p.y - drag.sy;
      if (o.type === 'draw') o.points = drag.pts.map(([x, y]) => [x + dx, y + dy]);
      else { o.x = drag.ox + dx; o.y = drag.oy + dy; }
    }
    edRenderPage(ctx, pi, o);
  });
  const end = () => {
    if (drag?.mode === 'box' && drag.o.w < 3 && drag.o.h < 3) { st.objs = st.objs.filter(x => x !== drag.o); edRenderPage(ctx, pi); }
    drag = null;
  };
  layer.addEventListener('pointerup', end);
  layer.addEventListener('pointercancel', end);
}
/* Vẽ lại lớp đối tượng của một trang. keep: đối tượng đang kéo (chỉ cập nhật vị trí) */
function edRenderPage(ctx, pi, keep) {
  const st = ctx.state, info = st.pagesInfo[pi]; if (!info) return;
  const layer = info.layer, W = info.w, H = info.h;
  const pct = (v, total) => (v / total * 100) + '%';
  if (keep && keep.el && keep.type === 'draw') { keep.el.firstChild.setAttribute('d', edPath(keep.points)); return; }
  if (keep && keep.el) {
    const el = keep.el; el.style.left = pct(keep.x, W); el.style.top = pct(keep.y, H);
    if (keep.w !== undefined) { el.style.width = pct(keep.w, W); el.style.height = pct(keep.h, H); }
    return;
  }
  const focusedObj = st.objs.find(o => o.el && o.el === document.activeElement);
  layer.innerHTML = '';
  const k = () => layer.getBoundingClientRect().width / W || 1;
  for (const o of st.objs.filter(o => o.page === pi)) {
    let el;
    if (o.type === 'draw') {
      el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.setAttribute('class', 'ed-obj ed-svg');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', edPath(o.points)); path.setAttribute('stroke', o.color); path.setAttribute('stroke-width', o.width);
      path.setAttribute('fill', 'none'); path.setAttribute('stroke-linecap', 'round'); path.setAttribute('stroke-linejoin', 'round');
      el.appendChild(path);
    } else if (o.type === 'text') {
      el = document.createElement('div'); el.className = 'ed-obj ed-text'; el.contentEditable = 'true'; el.spellcheck = false;
      el.innerText = o.text; el.style.color = o.color;
      el.style.fontSize = `calc(${o.size} * var(--k) * 1px)`;
      el.addEventListener('input', () => { o.text = el.innerText.replace(/\n$/, ''); });
      el.addEventListener('blur', () => { if (!o.text.trim()) { st.objs = st.objs.filter(x => x !== o); el.remove(); } });
    } else if (o.type === 'image') {
      el = document.createElement('img'); el.className = 'ed-obj ed-img'; el.src = o.src; el.draggable = false;
    } else {
      el = document.createElement('div'); el.className = 'ed-obj ed-box ed-' + o.type;
      if (o.type === 'highlight') el.style.background = o.color;
      if (o.type === 'rect') el.style.border = `calc(${o.width} * var(--k) * 1px) solid ${o.color}`;
    }
    if (o.type !== 'draw') {
      el.style.left = pct(o.x, W); el.style.top = pct(o.y, H);
      if (o.w !== undefined) { el.style.width = pct(o.w, W); el.style.height = pct(o.h, H); }
    }
    o.el = el; if (st.selected === o) el.classList.add('sel');
    layer.appendChild(el);
  }
  layer.style.setProperty('--k', k());
  if (focusedObj && focusedObj.page === pi) focusedObj.el.focus();
}
function edRenderAll(ctx) { ctx.state.pagesInfo.forEach((_, i) => edRenderPage(ctx, i)); }
function edPath(pts) { return pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' '); }
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); }
async function editorSave(file, ctx) {
  const st = ctx.state;
  document.activeElement?.blur?.();
  const objs = st.objs.filter(o => o.type !== 'text' || o.text.trim());
  const d = await openPdfLib(file);
  let font = null;
  if (objs.some(o => o.type === 'text')) {
    ctx.progress(0.2, 'Đang nhúng font tiếng Việt…');
    try { font = await vnFont(d); } catch { font = await d.embedFont(StandardFonts.Helvetica); }
  }
  let kfont = null;
  if (objs.some(o => o.type === 'text' && HANGUL.test(o.text))) {
    ctx.progress(0.4, 'Đang nhúng font tiếng Hàn…');
    kfont = await krFont(d);
  }
  const pages = d.getPages(), imgCache = {};
  for (const o of objs) {
    const page = pages[o.page], info = st.pagesInfo[o.page];
    const { width: Wp, height: Hp } = page.getSize();
    // tọa độ: trang đã xoay thì quy đổi về hệ tọa độ gốc của PDF
    const rot = ((page.getRotation().angle % 360) + 360) % 360;
    const map = (x, y) => {
      if (rot === 90) return { x: y, y: x };
      if (rot === 180) return { x: Wp - x, y: y };
      if (rot === 270) return { x: Wp - y, y: Hp - x };
      return { x, y: Hp - y };
    };
    const rotOpt = rot ? { rotate: degrees(rot) } : {};
    if (o.type === 'whiteout' || o.type === 'highlight' || o.type === 'rect') {
      const c = map(o.x, o.y + o.h);
      const opts = { x: c.x, y: c.y, width: o.w, height: o.h, ...rotOpt };
      if (o.type === 'whiteout') page.drawRectangle({ ...opts, color: rgb(1, 1, 1) });
      if (o.type === 'highlight') page.drawRectangle({ ...opts, color: hexRgb(o.color), opacity: 0.4 });
      if (o.type === 'rect') page.drawRectangle({ ...opts, borderColor: hexRgb(o.color), borderWidth: o.width });
    } else if (o.type === 'draw') {
      for (let i = 1; i < o.points.length; i++) {
        const a = map(...o.points[i - 1]), b = map(...o.points[i]);
        page.drawLine({ start: a, end: b, thickness: o.width, color: hexRgb(o.color), lineCap: 1 });
      }
    } else if (o.type === 'image') {
      imgCache[o.src] ||= await d.embedPng(await (await fetch(o.src)).arrayBuffer());
      const c = map(o.x, o.y + o.h);
      page.drawImage(imgCache[o.src], { x: c.x, y: c.y, width: o.w, height: o.h, ...rotOpt });
    } else if (o.type === 'text') {
      o.text.split('\n').forEach((line, i) => {
        const c = map(o.x, o.y + o.size * 0.97 + i * o.size * 1.2);
        try { page.drawText(line, { x: c.x, y: c.y, size: o.size, font: kfont && HANGUL.test(line) ? kfont : font, color: hexRgb(o.color), ...rotOpt }); }
        catch { throw new Error('Font dự phòng không hỗ trợ ký tự "' + line + '". Hãy kiểm tra kết nối mạng để tải font tiếng Việt.'); }
      });
    }
    void info;
  }
  let bytes = await d.save();
  // Xóa thật: trang có vùng che được dựng lại thành ảnh, giữ chữ ẩn của phần còn lại
  const redact = {};
  objs.filter(o => o.type === 'whiteout').forEach(o => { (redact[o.page] ||= []).push({ x: o.x, y: o.y, w: o.w, h: o.h }); });
  if ($('#edRedact')?.checked && Object.keys(redact).length) {
    ctx.progress(0.7, 'Đang xóa hẳn chữ dưới vùng che…');
    bytes = await rasterizePages(bytes, new Set(Object.keys(redact).map(Number)), { scale: 2.5, quality: 0.9, dropBoxes: redact });
  }
  return pdfBlob(bytes);
}

/* =================================================================
   KÝ TÊN
   ================================================================= */
function signSetup(ctx) {
  const st = ctx.state, pad = $('#sigPad'), g = pad.getContext('2d');
  st.hasInk = false; st.pos = null;
  let drawing = false, last = null;
  const pt = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]; };
  pad.onpointerdown = e => { drawing = true; last = pt(e); pad.setPointerCapture(e.pointerId); };
  pad.onpointermove = e => {
    if (!drawing) return;
    const p = pt(e);
    g.strokeStyle = $('#sigColor').value; g.lineWidth = 5; g.lineCap = g.lineJoin = 'round';
    g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); last = p;
    st.hasInk = true;
  };
  pad.onpointerup = pad.onpointercancel = () => { if (drawing) { drawing = false; signGhost(ctx); } };
  $('#sigClear').onclick = () => { g.clearRect(0, 0, pad.width, pad.height); st.hasInk = false; signGhost(ctx); };
  $('#sigUpload').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const img = await loadImage(f); g.clearRect(0, 0, pad.width, pad.height);
    const s = Math.min(pad.width / img.naturalWidth, pad.height / img.naturalHeight);
    g.drawImage(img, (pad.width - img.naturalWidth * s) / 2, (pad.height - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
    st.hasInk = true; signGhost(ctx);
  };
  $('#sigW').oninput = () => signGhost(ctx);
  $('#sigPage').onchange = () => signRenderPage(ctx);
  $('#sigPrev').onclick = e => {
    const r = $('#sigPageCanvas').getBoundingClientRect();
    st.pos = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    signGhost(ctx);
  };
}
function sigTrimmed() {
  const pad = $('#sigPad'), d = pad.getContext('2d').getImageData(0, 0, pad.width, pad.height).data;
  let x0 = pad.width, y0 = pad.height, x1 = 0, y1 = 0;
  for (let y = 0; y < pad.height; y++) for (let x = 0; x < pad.width; x++) if (d[(y * pad.width + x) * 4 + 3] > 10) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 <= x0) return null;
  const c = document.createElement('canvas'); c.width = x1 - x0 + 8; c.height = y1 - y0 + 8;
  c.getContext('2d').drawImage(pad, x0 - 4, y0 - 4, c.width, c.height, 0, 0, c.width, c.height);
  return c;
}
function signGhost(ctx) {
  const st = ctx.state, ghost = $('#sigGhost'), c = st.hasInk ? sigTrimmed() : null;
  st.sig = c;
  ctx.setReady(!!(c && st.pos && st.pdf));
  if (!c || !st.pos) { ghost.hidden = true; return; }
  ghost.src = c.toDataURL('image/png'); ghost.hidden = false;
  ghost.style.left = st.pos.x * 100 + '%'; ghost.style.top = st.pos.y * 100 + '%';
  ghost.style.width = $('#sigW').value + '%';
}
async function signLoad(file, ctx) {
  const st = ctx.state; st.pdf = await openPdfJs(file); st.pos = null;
  $('#sigPage').innerHTML = range(1, st.pdf.numPages).map(i => `<option value="${i}">${i}</option>`).join('');
  $('#sigPage').value = st.pdf.numPages; // thường ký ở trang cuối
  await signRenderPage(ctx);
  $('#sigPrev').hidden = false;
}
async function signRenderPage(ctx) {
  const st = ctx.state, c = await renderPage(st.pdf, +$('#sigPage').value, 1.5);
  const old = $('#sigPageCanvas'); c.id = 'sigPageCanvas'; old.replaceWith(c);
  st.pos = null; signGhost(ctx);
}
async function signSave(file, ctx) {
  const st = ctx.state;
  if (!st.sig) throw new Error('Hãy vẽ chữ ký trước.');
  if (!st.pos) throw new Error('Hãy bấm vào trang để chọn vị trí đặt chữ ký.');
  const d = await openPdfLib(file), page = d.getPage(+$('#sigPage').value - 1);
  const png = await d.embedPng(await (await canvasToBlob(st.sig, 'image/png')).arrayBuffer());
  let { width: W, height: H } = page.getSize();
  const rot = page.getRotation().angle % 360;
  const vw = rot % 180 ? H : W, vh = rot % 180 ? W : H;           // kích thước như đang nhìn
  const w = vw * $('#sigW').value / 100, h = w * st.sig.height / st.sig.width;
  const vx = st.pos.x * vw - w / 2, vy = st.pos.y * vh + h / 2;      // góc dưới-trái, tọa độ nhìn (gốc trên-trái)
  let x = vx, y = vh - vy;
  if (rot === 90) { x = vy; y = vx; }
  else if (rot === 180) { x = W - vx; y = vy; }
  else if (rot === 270) { x = W - vy; y = H - vx; }
  page.drawImage(png, { x, y, width: w, height: h, rotate: degrees(rot) });
  return pdfBlob(await d.save());
}

/* =================================================================
   KHUNG ỨNG DỤNG
   ================================================================= */
const app = { tool: null, files: [], state: {}, cleanups: [] };

/* Định dạng vào → ra của từng công cụ, in bằng chữ số đơn cách */
const FMT = {
  'scan': 'camera → .pdf .docx .xlsx .jpg', 'word-to-pdf': '.docx → .pdf', 'pdf-to-word': '.pdf → .docx', 'hwp': '.hwp .hwpx → .pdf .docx .xlsx',
  'excel-to-pdf': '.xlsx → .pdf', 'pdf-to-excel': '.pdf → .xlsx', 'ppt-to-pdf': '.pptx → .pdf', 'pdf-to-ppt': '.pdf → .pptx',
  'ocr': 'VI · KO · EN · JA · ZH', 'img-to-pdf': '.jpg .heic → .pdf', 'pdf-to-img': '.pdf → .jpg .png',
  'organize': 'kéo thả trang', 'merge': 'n × .pdf → 1', 'split': '1 → n × .pdf', 'extract': 'chọn trang', 'delete': 'bỏ trang', 'rotate': '90° · 180°',
  'edit': 'chữ · ảnh · vẽ · che', 'sign': 'vẽ · gõ · ảnh', 'watermark': 'chữ · ảnh', 'page-numbers': '1, 2, 3…',
  'protect': 'mật khẩu', 'unlock': 'mật khẩu', 'translate': 'AI trên máy', 'summarize': 'AI trên máy', 'compress': '−40% … −85%',
};
const NAV = [['scan', 'Scan', '#scan'], ['convert', 'Chuyển đổi'], ['edit', 'Sửa PDF'], ['organize', 'Sắp xếp'], ['security', 'Bảo mật']];
let homeTab = 'all';

function setTab(g) {
  homeTab = g;
  $$('#toolTabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.g === g));
  $$('#toolGrid .tcell').forEach(c => { c.hidden = g !== 'all' && c.dataset.g !== g; });
  $$('#topnav a').forEach(a => { const on = a.dataset.g === g && g !== 'all'; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); });
}

function renderHome() {
  $('#toolCount').textContent = `${TOOLS.length} công cụ · đều miễn phí`;
  $('#toolTabs').innerHTML = [['all', 'Tất cả'], ...GROUPS].map(([g, title]) =>
    `<button type="button" role="tab" data-g="${g}" aria-selected="${g === homeTab}">${title.replace(' (AI)', '')}</button>`).join('');
  $('#toolGrid').innerHTML = TOOLS.map(t => `
    <a class="tcell${t.id === 'scan' ? ' lead' : ''}" href="#${t.id}" data-g="${t.group}">
      ${TOOL_BADGES(t.id)}<b>${esc(t.name)}</b><span class="tdesc">${esc(t.desc)}</span><span class="tfmt num">${esc(FMT[t.id] || '')}</span>
    </a>`).join('');
  $('#topnav').innerHTML = NAV.map(([g, label, href]) => `<a href="${href || '#'}" data-g="${g}">${label}</a>`).join('');
  $('#toolTabs').onclick = e => { const b = e.target.closest('button'); if (b) setTab(b.dataset.g); };
  $('#topnav').onclick = e => {
    const a = e.target.closest('a'); if (!a || a.getAttribute('href') !== '#') return;
    e.preventDefault(); if (location.hash) { history.pushState(null, '', location.pathname + location.search); openTool(''); }
    setTab(a.dataset.g); $('#toolTabs').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  setTab(homeTab); renderReceipt(); hydrateIcons();
}

/* ---------- Hóa đơn xuất file (lưu trong phiên này) ---------- */
function receiptLog() { try { return JSON.parse(sessionStorage.getItem('dun-receipt') || '[]'); } catch { return []; } }
function receiptAdd(items) {
  const log = receiptLog();
  for (const it of items) if (it.blob) log.unshift({ n: it.name, s: it.blob.size, p: it.pages || 0, t: Date.now() });
  try { sessionStorage.setItem('dun-receipt', JSON.stringify(log.slice(0, 30))); } catch {}
  renderReceipt();
}
function renderReceipt() {
  const body = $('#receiptBody'); if (!body) return;
  const d = new Date(), z = n => String(n).padStart(2, '0');
  $('#receiptDate').textContent = `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()}`;
  const log = receiptLog();
  if (!log.length) {
    body.innerHTML = `<ul class="rlist blank" aria-label="Chưa có file nào">${'<li class="rline"><span></span></li>'.repeat(3)}</ul>
      <div class="rline total"><span>Tổng</span><span class="num">0 file · 0 B</span></div>
      <div class="rline"><span>Đã gửi lên máy chủ</span><span class="num">0 B</span></div>
      <p class="receipt-empty">Mỗi file bạn xuất sẽ được in vào đây.</p>`;
    return;
  }
  const total = log.reduce((a, r) => a + r.s, 0);
  const fresh = Date.now() - 4000;
  body.innerHTML = `<ul class="rlist">${log.slice(0, 8).map((r, i) => `<li class="rline${r.t > fresh ? ' print' : ''}" style="--i:${i}"><span class="rname">${esc(r.n)}</span><span class="num">${r.p ? r.p + ' tr · ' : ''}${fmtSize(r.s)}</span></li>`).join('')}</ul>
    ${log.length > 8 ? `<p class="receipt-more num">+ ${log.length - 8} file khác</p>` : ''}
    <div class="rline total"><span>Tổng</span><span class="num">${log.length} file · ${fmtSize(total)}</span></div>
    <div class="rline"><span>Đã gửi lên máy chủ</span><span class="num">0 B</span></div>`;
}

/* Gắn biểu tượng SVG vào các chỗ đánh dấu data-ico */
function hydrateIcons(root = document) {
  root.querySelectorAll('.ico-slot[data-ico]:not(.has-ico)').forEach(el => { el.insertAdjacentHTML('afterbegin', ICON(el.dataset.ico)); el.classList.add('has-ico'); });
}

function makeCtx() {
  return {
    state: app.state,
    opt(id) {
      const radio = $(`#options input[name="${id}"]:checked`); if (radio) return radio.value;
      const el = $('#' + id); if (!el) return '';
      return el.type === 'checkbox' ? el.checked : el.value;
    },
    progress(p, text) {
      $('#progressWrap').hidden = false;
      const pct = Math.round(Math.min(Math.max(p, 0), 1) * 100);
      $('#progressBar').style.width = pct + '%'; $('#progressPct').textContent = pct + '%';
      $('#progressWrap').classList.toggle('done', pct >= 100);
      if (text !== undefined) $('#progressText').textContent = text;
    },
    showText(text) { app.extraText = text; },
    addFiles,
    setReady(ok) { app.readyOverride = ok; updateRunBtn(); },
    fail: showError,
    showResults,
    cleanup(fn) { app.cleanups.push(fn); },
  };
}

function openTool(id) {
  app.cleanups.forEach(fn => { try { fn(); } catch {} }); app.cleanups = [];
  const t = TOOLS.find(x => x.id === id);
  if (!t) { $('#home').hidden = false; $('#tool').hidden = true; document.title = 'Dun Scan · Scan và công cụ PDF miễn phí, không giới hạn'; return; }
  app.tool = t; app.files = []; app.state = {}; app.readyOverride = undefined; app.busy = false;
  $('#home').hidden = true; $('#tool').hidden = false;
  $('#toolIcon').textContent = FMT[t.id] || ''; $('#toolFlow') && ($('#toolFlow').innerHTML = TOOL_BADGES(t.id)); $('#tool').dataset.tool = t.id; $('#toolName').textContent = t.name; $('#toolDesc').textContent = t.desc;
  document.title = t.name + ' · Dun Scan';
  $$('#topnav a').forEach(a => { const on = a.dataset.g === (t.id === 'scan' ? 'scan' : t.id === 'edit' ? 'edit' : t.group); a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  $('#homeDock')?.classList.remove('show');
  const input = $('#fileInput');
  input.value = ''; input.accept = t.accept; input.multiple = !!t.multiple;
  $('#acceptHint').textContent = acceptLabel(t.accept) + (t.multiple ? ', chọn được nhiều file' : '');
  $('#extraTop').innerHTML = ''; $('#options').innerHTML = t.ui || '';
  $('#runBtn').textContent = t.runLabel || 'Bắt đầu';
  $('#tool').classList.toggle('wide', ['edit', 'organize', 'scan'].includes(t.id));
  resetOutput(); renderFiles();
  t.setup?.(makeCtx());
  window.scrollTo(0, 0);
}
function acceptLabel(a) {
  const map = { '.pdf': 'PDF', 'image/*': 'Ảnh (JPG, PNG, HEIC…)', '.docx': 'Word .docx', '.hwp': 'HWP', '.hwpx': 'HWPX', '.xlsx': 'Excel', '.xls': 'Excel', '.csv': 'CSV', '.pptx': 'PowerPoint .pptx', '.txt': 'TXT' };
  return [...new Set(a.split(',').map(x => map[x]).filter(Boolean))].join(', ');
}
function resetOutput() {
  $('#progressWrap').hidden = true; $('#progressBar').style.width = '0';
  $('#error').hidden = true; $('#results').hidden = true; $('#results').innerHTML = '';
  app.extraText = null;
}
function fileOk(f, accept) {
  return accept.split(',').some(a => {
    a = a.trim();
    if (a.endsWith('/*')) return f.type.startsWith(a.slice(0, -1));
    if (a.startsWith('.')) return f.name.toLowerCase().endsWith(a);
    return f.type === a;
  });
}
async function addFiles(list) {
  const t = app.tool; if (!t) return;
  let files = [...list];
  const bad = files.filter(f => !fileOk(f, t.accept));
  files = files.filter(f => fileOk(f, t.accept));
  if (bad.length) showError(new Error(`Bỏ qua ${bad.map(f => '"' + f.name + '"').join(', ')}: công cụ này nhận ${acceptLabel(t.accept)}.`));
  else $('#error').hidden = true;
  if (!files.length) return;
  app.files = t.multiple ? app.files.concat(files) : [files[0]];
  $('#results').hidden = true;
  renderFiles();
  if (t.onFiles) {
    try { app.busy = true; updateRunBtn(); await t.onFiles(app.files, makeCtx()); }
    catch (e) { showError(e); }
    finally { app.busy = false; updateRunBtn(); }
  }
}
function renderFiles() {
  const t = app.tool, ul = $('#fileList');
  ul.innerHTML = ''; ul.hidden = !!t.customList;
  app.files.forEach((f, i) => {
    const li = document.createElement('li');
    const isImg = f.type.startsWith('image/');
    li.innerHTML = `${isImg ? `<img class="thumb" alt="">` : `<span class="fi num">${esc(((f.name.match(/\.(\w{1,5})$/) || [])[1] || 'file').toLowerCase())}</span>`}
      <span class="name" title="${esc(f.name)}">${esc(f.name)}</span><span class="size">${fmtSize(f.size)}</span>
      ${t.reorder && app.files.length > 1 ? `<button type="button" data-a="up" title="Lên" aria-label="Lên">${ICON('up')}</button><button type="button" data-a="down" title="Xuống" aria-label="Xuống">${ICON('down')}</button>` : ''}
      ${t.onFiles ? '' : `<button type="button" data-a="rm" title="Bỏ file" aria-label="Bỏ file">${ICON('x')}</button>`}`;
    if (isImg) { const im = $('img', li); im.src = URL.createObjectURL(f); im.onload = () => URL.revokeObjectURL(im.src); }
    li.addEventListener('click', e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'rm') app.files.splice(i, 1);
      if (a === 'up' && i > 0) [app.files[i - 1], app.files[i]] = [app.files[i], app.files[i - 1]];
      if (a === 'down' && i < app.files.length - 1) [app.files[i + 1], app.files[i]] = [app.files[i], app.files[i + 1]];
      renderFiles();
    });
    ul.appendChild(li);
  });
  $('#drop').classList.toggle('compact', app.files.length > 0);
  updateRunBtn();
}
function updateRunBtn() {
  const t = app.tool; if (!t) return;
  let ok = app.files.length >= (t.minFiles ?? 1);
  if (app.readyOverride !== undefined) ok = ok && app.readyOverride;
  $('#runBtn').disabled = !ok || app.busy;
  $('#runBtn').title = app.files.length < (t.minFiles ?? 1) ? `Cần ít nhất ${t.minFiles ?? 1} file` : '';
}
function showError(e) {
  console.error(e);
  const el = $('#error'); el.hidden = false;
  el.innerHTML = ICON('alert') + '<span>' + esc(e?.message || 'Có lỗi xảy ra. Hãy thử lại.') + '</span>';
}
/* ---------- Mở kết quả bằng Google Docs / Sheets / Slides ---------- */
const GOOGLE_APPS = {
  docx: { label: 'Google Docs', app: 'document', mime: 'application/vnd.google-apps.document' },
  xlsx: { label: 'Google Sheets', app: 'spreadsheets', mime: 'application/vnd.google-apps.spreadsheet' },
  pptx: { label: 'Google Slides', app: 'presentation', mime: 'application/vnd.google-apps.presentation' },
};
let _gToken = null;
function googleToken(clientId) {
  if (_gToken && _gToken.exp > Date.now()) return Promise.resolve(_gToken.v);
  return new Promise((ok, fail) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId, scope: 'https://www.googleapis.com/auth/drive.file',
      callback: r => r.error ? fail(new Error('Google từ chối: ' + r.error)) : (_gToken = { v: r.access_token, exp: Date.now() + (r.expires_in - 60) * 1000 }, ok(r.access_token)),
      error_callback: e => fail(new Error(e.type === 'popup_closed' ? 'Bạn đã đóng cửa sổ đăng nhập Google.' : 'Không đăng nhập được Google.')),
    });
    client.requestAccessToken();
  });
}
async function openInGoogle(it, g, row, url) {
  const cid = (window.DUN_CONFIG || {}).googleClientId;
  const tip = row.nextElementSibling?.classList.contains('gtip') ? row.nextElementSibling : row.insertAdjacentElement('afterend', Object.assign(document.createElement('div'), { className: 'note gtip' }));
  if (!cid) {
    // Chưa cấu hình Google: tải file về rồi mở Google để người dùng tải lên
    const a = Object.assign(document.createElement('a'), { href: url, download: it.name }); a.click();
    window.open(`https://docs.google.com/${g.app}/u/0/`, '_blank', 'noopener');
    tip.innerHTML = `Đã tải <b>${esc(it.name)}</b> về máy và mở ${g.label}. Trong ${g.label}, bấm biểu tượng thư mục <b>(Mở bộ chọn tệp)</b> → <b>Tải lên</b> → chọn file vừa tải. Muốn đổi hẳn sang định dạng Google: <b>Tệp → Lưu dưới dạng ${g.label}</b>.`;
    return;
  }
  const win = window.open('', '_blank'); // mở ngay khi bấm để trình duyệt không chặn
  try {
    tip.textContent = 'Đang kết nối Google…';
    if (!window.google?.accounts?.oauth2) await loadScript('gis');
    const token = await googleToken(cid);
    tip.textContent = `Đang tải lên Google Drive và đổi sang ${g.label}…`;
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify({ name: it.name.replace(/\.\w+$/, ''), mimeType: g.mime })], { type: 'application/json' }));
    form.append('file', it.blob);
    const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: form });
    if (!res.ok) throw new Error('Google Drive báo lỗi ' + res.status);
    const { webViewLink } = await res.json();
    if (win) win.location = webViewLink; else window.open(webViewLink, '_blank');
    tip.innerHTML = `${ICON('check')} Đã mở trong ${g.label} (lưu trong Google Drive của bạn). <a href="${esc(webViewLink)}" target="_blank" rel="noopener">Mở lại</a>`;
  } catch (e) { win?.close(); tip.innerHTML = ICON('alert') + ' ' + esc(e.message); }
}
/* Đếm số trang của file PDF kết quả để in vào hóa đơn */
async function countPages(files, box) {
  const rows = $$('.result', box);
  await Promise.all(files.map(async (it, i) => {
    if (!/\.pdf$/i.test(it.name) || !window.PDFLib) return;
    try {
      const doc = await PDFLib.PDFDocument.load(await it.blob.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false });
      it.pages = doc.getPageCount();
      const s = rows[i] && $('.pgs', rows[i]); if (s) s.textContent = it.pages + ' trang · ';
    } catch {}
  }));
}

function showResults(items) {
  const box = $('#results'); box.hidden = false; box.innerHTML = '';
  const files = items.filter(it => it.blob);
  if (files.length) {
    const head = document.createElement('div'); head.className = 'done';
    head.innerHTML = `${ICON('check')}<span>Xong. ${files.length} file sẵn sàng, xử lý ngay trên máy bạn.</span>`;
    box.appendChild(head);
  }
  // Lưu thẳng vào thư viện Ảnh (iPhone/Android): mở bảng chia sẻ với tất cả ảnh
  const photos = window.DUN_PHOTOS?.length ? window.DUN_PHOTOS
    : files.filter(it => /\.(jpe?g|png)$/i.test(it.name)).map(it => new File([it.blob], it.name, { type: it.blob.type || 'image/jpeg' }));
  window.DUN_PHOTOS = null;
  if (photos.length && navigator.canShare?.({ files: photos })) {
    const pb = document.createElement('button'); pb.type = 'button'; pb.className = 'btn primary big photosbtn';
    pb.innerHTML = `${ICON('image')}<span>Lưu vào thư viện Ảnh <small>${photos.length} ảnh</small></span>`;
    pb.onclick = async () => {
      try { await navigator.share({ files: photos }); pb.innerHTML = `${ICON('check')}<span>Đã mở bảng lưu ảnh <small>chọn "Lưu hình ảnh"</small></span>`; }
      catch (e) { if (e.name !== 'AbortError') pb.innerHTML = `${ICON('alert')}<span>Không mở được. Hãy dùng nút Tải về</span>`; }
    };
    box.appendChild(pb);
  }
  for (const it of items) {
    const row = document.createElement('div');
    if (!it.blob) { row.className = 'note'; row.textContent = it.note; box.appendChild(row); continue; }
    row.className = 'result';
    const url = URL.createObjectURL(it.blob);
    row.innerHTML = `<span class="name">${esc(it.name)}<span class="size num"><span class="pgs"></span>${fmtSize(it.blob.size)}${it.note ? ' · ' + esc(it.note) : ''}</span></span>
      <a class="btn small" href="${url}" target="_blank" rel="noopener">${ICON('eye')}Xem</a>
      <a class="btn primary small" href="${url}" download="${esc(it.name)}">${ICON('download')}Tải về</a>`;
    const g = GOOGLE_APPS[(it.name.match(/\.(\w+)$/) || [])[1]?.toLowerCase()];
    if (g) {
      const gb = document.createElement('button'); gb.type = 'button'; gb.className = 'btn small gbtn'; gb.innerHTML = ICON('external') + g.label;
      gb.onclick = () => openInGoogle(it, g, row, url);
      row.insertBefore(gb, row.children[1]);
    }
    box.appendChild(row);
  }
  if (files.length) {
    const tot = document.createElement('div'); tot.className = 'rfoot';
    tot.innerHTML = `<div class="rline total"><span>Tổng</span><span class="num">${files.length} file · ${fmtSize(files.reduce((a, it) => a + it.blob.size, 0))}</span></div>
      <div class="rline"><span>Đã gửi lên máy chủ</span><span class="num">0 B</span></div>`;
    box.appendChild(tot);
    countPages(files, box).then(() => receiptAdd(files));
  }
  if (app.extraText != null) {
    const ta = document.createElement('textarea'); ta.value = app.extraText; ta.readOnly = true;
    const cp = document.createElement('button'); cp.className = 'btn small'; cp.innerHTML = ICON('copy') + 'Copy văn bản';
    cp.onclick = () => { navigator.clipboard.writeText(ta.value); cp.innerHTML = ICON('check') + 'Đã copy'; };
    box.append(ta, cp);
  }
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function run() {
  const t = app.tool; if (!t || app.busy) return;
  $('#error').hidden = true; $('#results').hidden = true; app.extraText = null;
  app.busy = true; updateRunBtn(); $('#fileList').classList.add('scanning');
  const ctx = makeCtx();
  try {
    const p = t.run(app.files, ctx);   // gọi đồng bộ để window.open (hộp thoại In) không bị chặn
    ctx.progress(0, 'Đang xử lý…');
    const items = await p;
    ctx.progress(1, 'Hoàn tất.');
    showResults(items);
  } catch (e) { showError(e); $('#progressWrap').hidden = true; }
  finally { app.busy = false; updateRunBtn(); $('#fileList').classList.remove('scanning'); }
}

/* ---------- Gắn sự kiện ---------- */
function init() {
  renderHome();
  const drop = $('#drop'), input = $('#fileInput');
  input.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => addFiles(e.dataTransfer.files));
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => e.preventDefault());
  $('#runBtn').addEventListener('click', run);
  $('#resetBtn').addEventListener('click', () => openTool(app.tool.id));
  window.addEventListener('hashchange', () => openTool(location.hash.slice(1)));
  document.addEventListener('click', e => {
    if (!e.target.closest('[data-open-camera]')) return;
    e.preventDefault();
    if (location.hash !== '#scan') location.hash = '#scan';
    setTimeout(() => $('#camOpen')?.click(), 60);
  });
  hydrateIcons();
  window.addEventListener('resize', () => { if (app.tool?.id === 'edit') edRenderAll(makeCtx()); });
  const dock = $('#homeDock'), cta = $('.hero-cta');
  if (dock && cta && 'IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => {
      const show = !en.isIntersecting && !$('#home').hidden;
      dock.classList.toggle('show', show); dock.setAttribute('aria-hidden', String(!show));
      $$('[tabindex]', dock).forEach(b => { b.tabIndex = show ? 0 : -1; });
    }).observe(cta);
  }
  openTool(location.hash.slice(1));
}
window.App = { app, TOOLS, addFiles, openTool };
window.addEventListener('DOMContentLoaded', init);

/* ---------- Có bản mới: mỗi lần mở lại app (iPhone giữ app chạy ngầm, không tự tải lại) ---------- */
(function updateCheck() {
  let shown = false;
  const check = async () => {
    if (shown || document.hidden || !window.DUN_VERSION) return;
    try {
      const html = await (await fetch('./?check=' + Date.now(), { cache: 'no-store' })).text();
      const v = (html.match(/DUN_VERSION = '([^']+)'/) || [])[1];
      if (!v || v === window.DUN_VERSION) return;
      shown = true;
      const bar = document.createElement('div'); bar.className = 'update-bar'; bar.setAttribute('role', 'status');
      bar.innerHTML = '<span>Có bản mới của Dun Scan</span><button type="button">Cập nhật</button>';
      bar.querySelector('button').onclick = () => location.reload();
      document.body.appendChild(bar);
    } catch {}
  };
  document.addEventListener('visibilitychange', check);
  window.addEventListener('pageshow', check);
  setTimeout(check, 4000);
})();
