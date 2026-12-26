/* Dun Scan · Công cụ nâng cao: Word/Excel/PowerPoint, khóa mật khẩu, dịch, tóm tắt, và các hàm dùng chung. */
'use strict';

const DOCX_PREVIEW_ESM = 'https://cdn.jsdelivr.net/npm/docx-preview@0.4.1/+esm';
const QPDF_WASM = 'https://cdn.jsdelivr.net/npm/@neslinesli93/qpdf-wasm@0.3.1/dist/qpdf.wasm';
Object.assign(LIBS, {
  xlsx: 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js',
  pptxgen: 'https://cdn.jsdelivr.net/npm/pptxgenjs@4.0.1/dist/pptxgen.bundle.js',
  qpdf: 'https://cdn.jsdelivr.net/npm/@neslinesli93/qpdf-wasm@0.3.1/dist/qpdf.js',
  heic2any: 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js',
  pptxPreview: 'https://cdn.jsdelivr.net/npm/pptx-preview@1.0.7/dist/pptx-preview.umd.js',
});
function replaceTool(def) {
  const i = TOOLS.findIndex(t => t.id === def.id);
  if (i >= 0) TOOLS[i] = def; else TOOLS.push(def);
}
const isPdfFile = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
const txtBlob = s => new Blob(['\ufeff' + s], { type: 'text/plain;charset=utf-8' });

/* =================================================================
   PDF CÓ LỚP CHỮ ẨN: ảnh trang + chữ vô hình để tìm kiếm, copy được
   ================================================================= */
async function textFonts(doc, sample) {
  const f = { vn: null, kr: null };
  try { f.vn = await vnFont(doc); } catch {}
  if (HANGUL.test(sample)) { try { f.kr = await krFont(doc); } catch {} }
  return f;
}
function fontFor(fonts, str) {
  const pick = HANGUL.test(str) ? fonts.kr : fonts.vn;
  if (!pick) return null;
  const ff = pick.embedder && pick.embedder.font;
  if (ff && ff.hasGlyphForCodePoint) { for (const ch of str) if (!ff.hasGlyphForCodePoint(ch.codePointAt(0))) return null; }
  return pick;
}
/* words: {str, x, y, w, h} theo pt, gốc trên-trái */
function addInvisibleText(page, words, fonts) {
  const H = page.getSize().height;
  for (const w of words) {
    const font = fontFor(fonts, w.str); if (!font) continue;
    const size = Math.max(1, w.h * 0.82);
    try {
      const natural = font.widthOfTextAtSize(w.str, size) || 1;
      page.pushOperators(PDFLib.pushGraphicsState(), PDFLib.setCharacterSqueeze(Math.max(10, Math.min(400, w.w / natural * 100))));
      page.drawText(w.str, { x: w.x, y: H - w.y - size * 0.95, size, font, opacity: 0 });
      page.pushOperators(PDFLib.popGraphicsState());
    } catch {}
  }
}
function collectWords(el, exclude = []) {
  const base = el.getBoundingClientRect(), words = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const s = n.nodeValue; if (!s || !s.trim() || !n.parentElement) continue;
    if (exclude.some(x => x.contains(n))) continue;
    const re = /\S+/g; let m;
    while ((m = re.exec(s))) {
      range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
      const r = range.getBoundingClientRect(); if (!r.width || !r.height) continue;
      words.push({ str: m[0], x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height });
    }
  }
  return words;
}
/* Tìm hàng pixel "êm" nhất (trắng hoặc đường kẻ) để cắt trang không cắt ngang chữ */
function quietRow(canvas, y0, y1, S) {
  const top = Math.max(0, Math.round((y1 - (y1 - y0) * 0.22) * S)), bot = Math.round(y1 * S);
  if (bot - top < 2) return y1;
  const W = canvas.width;
  let best = bot, bestScore = Infinity;
  const strip = canvas.getContext('2d').getImageData(0, top, W, bot - top).data;
  const rowScore = r => {
    let mn = 255, mx = 0, dark = 0;
    for (let x = 0; x < W; x++) { const i = (r * W + x) * 4, v = Math.min(strip[i], strip[i + 1], strip[i + 2]); if (v < mn) mn = v; if (v > mx) mx = v; if (v < 240) dark++; }
    return dark === 0 ? 0 : (mx - mn < 40 ? 1 : 2 + dark);
  };
  const scores = []; for (let r = 0; r < bot - top; r++) scores.push(rowScore(r));
  for (let r = bot - top - 1; r >= 0; r--) {
    // ưu tiên dải trắng dày ít nhất 3 hàng, cắt ở giữa dải
    const sc = scores[r] + (scores[r - 1] ?? 9) + (scores[r + 1] ?? 9);
    if (sc < bestScore) { bestScore = sc; best = top + r; if (sc === 0) break; }
  }
  return best / S;
}
/* els: các phần tử trang đang hiển thị trên màn hình */
async function domPagesToPdf(els, { progress = () => {}, pageHeight, pads, repeat } = {}) {
  await loadScript('html2canvas');
  const out = await PDFDocument.create(), S = 2;
  const fonts = await textFonts(out, els.map(e => e.textContent).join(' ').slice(0, 20000));
  for (const [i, el] of els.entries()) {
    progress(i / els.length);
    const Wpx = el.offsetWidth, Hpx = el.offsetHeight;
    const pageH = (pageHeight && pageHeight(el)) || Hpx;
    const pd = (pads && pads(el)) || { t: 0, b: 0 };
    // đầu trang, chân trang: lặp lại trên mọi trang khi phải chia trang
    const reps = Hpx > pageH * 1.02 && repeat ? repeat(el).filter(r => r.offsetHeight > 0) : [];
    const repInfo = [];
    for (const r of reps) {
      const rr = r.getBoundingClientRect(), b = el.getBoundingClientRect();
      repInfo.push({ footer: r.localName === 'footer', x: rr.left - b.left, y: rr.top - b.top, w: rr.width, h: rr.height, words: collectWords(r),
        canvas: await html2canvas(r, { scale: S, backgroundColor: null, useCORS: true, logging: false }) });
    }
    reps.forEach(r => { r.style.visibility = 'hidden'; });
    const words = collectWords(el, reps);
    const shadow = el.style.boxShadow; el.style.boxShadow = 'none';
    const canvas = await html2canvas(el, { scale: S, backgroundColor: '#fff', useCORS: true, logging: false });
    el.style.boxShadow = shadow;
    reps.forEach(r => { r.style.visibility = ''; });
    const slices = [];
    if (Hpx <= pageH * 1.02) slices.push({ s0: 0, s1: Hpx, dy: 0, head: false });
    else {
      const content = Math.max(50, pageH - pd.t - pd.b);
      let y = pd.t;
      while (y < Hpx - 4) {
        let y1 = Math.min(y + content, Hpx);
        if (y1 < Hpx) y1 = quietRow(canvas, y, y1, S);
        if (y1 <= y + 10) y1 = Math.min(y + content, Hpx);
        slices.push({ s0: y, s1: y1, dy: pd.t, head: slices.length === 0 });
        y = y1;
      }
    }
    for (const sl of slices) {
      const hPage = slices.length === 1 && !sl.dy ? Hpx : pageH;
      const pc = document.createElement('canvas'); pc.width = Math.round(Wpx * S); pc.height = Math.round(hPage * S);
      const g = pc.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, pc.width, pc.height);
      if (sl.head) g.drawImage(canvas, 0, 0, canvas.width, pd.t * S, 0, 0, pc.width, pd.t * S);
      const sh = (sl.s1 - sl.s0) * S;
      g.drawImage(canvas, 0, sl.s0 * S, canvas.width, sh, 0, sl.dy * S, pc.width, sh);
      const jpg = await out.embedJpg(await (await canvasToBlob(pc, 'image/jpeg', 0.92)).arrayBuffer());
      const page = out.addPage([Wpx * 0.75, hPage * 0.75]);
      page.drawImage(jpg, { x: 0, y: 0, width: Wpx * 0.75, height: hPage * 0.75 });
      const ws = words.filter(w => { const c = w.y + w.h / 2; return (c >= sl.s0 && c < sl.s1) || (sl.head && c < pd.t); })
        .map(w => { const inHead = sl.head && w.y + w.h / 2 < pd.t; const y = inHead ? w.y : w.y - sl.s0 + sl.dy; return { str: w.str, x: w.x * 0.75, y: y * 0.75, w: w.w * 0.75, h: w.h * 0.75 }; });
      for (const r of repInfo) {
        const ry = r.footer ? hPage - pd.b + Math.max(4, (pd.b - r.h) / 2) : r.y;
        r.png ||= await out.embedPng(await (await canvasToBlob(r.canvas, 'image/png')).arrayBuffer());
        page.drawImage(r.png, { x: r.x * 0.75, y: (hPage - ry - r.h) * 0.75, width: r.w * 0.75, height: r.h * 0.75 });
        r.words.forEach(w => ws.push({ str: w.str, x: (w.x + r.x) * 0.75, y: (w.y + ry) * 0.75, w: w.w * 0.75, h: w.h * 0.75 }));
      }
      addInvisibleText(page, ws, fonts);
    }
  }
  return pdfBlob(await out.save());
}

/* =================================================================
   OCR theo phiên (dùng lại một worker cho nhiều trang)
   ================================================================= */
async function ocrSession(lang, ctx, label = 'Đang nhận dạng chữ') {
  await loadScript('tesseract');
  ctx.progress(0, 'Đang tải mô hình nhận dạng chữ (lần đầu có thể mất 10 đến 30 giây)…');
  let cur = '';
  const worker = await Tesseract.createWorker(lang, 1, { logger: m => { if (m.status === 'recognizing text') ctx.progress(m.progress, `${label} ${cur}… ${Math.round(m.progress * 100)}%`); } });
  return {
    async text(canvas, tag = '') { cur = tag; const { data } = await worker.recognize(canvas); return data.text; },
    end: () => worker.terminate(),
  };
}

/* =================================================================
   PDF → WORD (giữ cỡ chữ, đậm, nghiêng, thụt lề, canh giữa; tự OCR trang scan)
   ================================================================= */
async function richPageLines(page) {
  const vp = page.getViewport({ scale: 1 });
  try { await page.getOperatorList(); } catch {}
  const tc = await page.getTextContent();
  const lines = []; let cur = null;
  for (const it of tc.items) {
    if (!('str' in it) || !it.str) continue;
    const tx = pdfjsLib.Util.transform(vp.transform, it.transform);
    const size = Math.hypot(tx[2], tx[3]) || 10, x = tx[4], y = tx[5];
    if (!cur || Math.abs(y - cur.y) > size * 0.5) { cur = { y, size, x0: x, x1: x, runs: [] }; lines.push(cur); }
    let fname = '';
    try { const fo = page.commonObjs.get(it.fontName); fname = (fo && (fo.name || fo.loadedName)) || ''; } catch {}
    const fam = (tc.styles[it.fontName] && tc.styles[it.fontName].fontFamily) || '';
    const run = { text: it.str, bold: /bold|black|heavy|semibold|demi/i.test(fname), italic: /italic|oblique/i.test(fname), size, serif: /serif/i.test(fam) && !/sans/i.test(fam) };
    const last = cur.runs[cur.runs.length - 1];
    if (last && last.bold === run.bold && last.italic === run.italic && Math.abs(last.size - run.size) < 0.5) last.text += it.str; else cur.runs.push(run);
    cur.x0 = Math.min(cur.x0, x); cur.x1 = Math.max(cur.x1, x + (it.width || 0));
    cur.size = Math.max(cur.size, size);
  }
  lines.sort((a, b) => a.y - b.y);
  const out = lines.filter(l => l.runs.some(r => r.text.trim()));
  out.forEach((l, i) => { l.gap = i ? l.y - out[i - 1].y : l.y; l.pageW = vp.width; l.pageH = vp.height; });
  return out;
}
async function richLinesToDocx(pages, title) {
  await loadScript('docx');
  const { Document, Packer, Paragraph, TextRun, AlignmentType } = window.docx;
  const sections = pages.map(p => {
    const lines = p.lines, W = p.w || 595, H = p.h || 842;
    const minX = lines.length ? Math.max(18, Math.min(...lines.map(l => l.x0))) : 56;
    const children = [];
    if (!lines.length) children.push(new Paragraph({ children: [new TextRun({ text: '[Trang trống]', italics: true, color: '999999' })] }));
    let prevBottom = lines.length ? Math.max(0, lines[0].y - lines[0].size) : 0;
    const topMargin = Math.max(20, Math.min(72, prevBottom));
    prevBottom = topMargin;
    for (const l of lines) {
      const lineTop = l.y - l.size;
      const before = Math.max(0, lineTop - prevBottom - l.size * 0.25);
      prevBottom = l.y + l.size * 0.25;
      const center = (l.x0 + l.x1) / 2, width = l.x1 - l.x0;
      const centered = Math.abs(center - W / 2) < W * 0.04 && width < W * 0.75 && l.x0 - minX > 20;
      const right = !centered && Math.abs(l.x1 - (W - minX)) < 6 && l.x0 - minX > W * 0.3;
      children.push(new Paragraph({
        alignment: centered ? AlignmentType.CENTER : right ? AlignmentType.RIGHT : AlignmentType.LEFT,
        indent: centered || right ? undefined : { left: Math.round(Math.max(0, l.x0 - minX) * 20) },
        spacing: { before: Math.round(Math.min(before, 200) * 20), after: 0, line: Math.round(l.size * 1.18 * 20), lineRule: 'exact' },
        children: l.runs.map(r => new TextRun({ text: r.text, bold: r.bold, italics: r.italic, size: Math.round(Math.min(Math.max(r.size, 5), 72) * 2), font: r.serif ? 'Times New Roman' : 'Arial' })),
      }));
    }
    return {
      properties: { page: { size: { width: Math.round(W * 20), height: Math.round(H * 20) }, margin: { top: Math.round(topMargin * 20), bottom: 360, left: Math.round(minX * 20), right: Math.round(minX * 20) } } },
      children,
    };
  });
  return Packer.toBlob(new Document({ title, sections: sections.length ? sections : [{ children: [new Paragraph('')] }] }));
}
async function imagesToDocx(canvases, sizes, title) {
  await loadScript('docx');
  const { Document, Packer, Paragraph, ImageRun } = window.docx;
  const sections = [];
  for (const [i, c] of canvases.entries()) {
    const [W, H] = sizes[i];
    const data = await (await canvasToBlob(c, 'image/jpeg', 0.9)).arrayBuffer();
    sections.push({
      properties: { page: { size: { width: Math.round(W * 20), height: Math.round(H * 20) }, margin: { top: 0, bottom: 0, left: 0, right: 0, header: 0, footer: 0 } } },
      children: [new Paragraph({ children: [new ImageRun({ data, type: 'jpg', transformation: { width: Math.floor(W * 96 / 72) - 1, height: Math.floor(H * 96 / 72) - 2 } })] })],
    });
  }
  return Packer.toBlob(new Document({ title, sections }));
}
replaceTool({
  id: 'pdf-to-word', group: 'convert', icon: '📄', name: 'PDF sang Word', hot: true,
  desc: 'Đổi PDF thành Word sửa được: giữ cỡ chữ, in đậm, nghiêng, canh lề. Tự OCR trang scan.', accept: PDF, multiple: true,
  ui: `<div class="opt"><span class="lbl">Kiểu chuyển</span><div class="seg">
      <label><input type="radio" name="mode" value="text" checked> Chữ sửa được <small>(giữ định dạng)</small></label>
      <label><input type="radio" name="mode" value="image"> Giống hệt bản gốc <small>(mỗi trang là một ảnh)</small></label>
      <label><input type="radio" name="mode" value="both"> Cả hai file</label></div></div>
    <div class="row"><div class="opt"><label><input type="checkbox" id="autoOcr" checked> Tự nhận dạng chữ (OCR) cho trang scan</label></div>
    <div class="opt"><label for="lang">Ngôn ngữ OCR</label><select id="lang"><option value="vie+eng">Việt + Anh</option><option value="kor+eng">Hàn + Anh</option><option value="eng">Anh</option><option value="vie+kor+eng">Việt + Hàn + Anh</option></select></div></div>`,
  async run(files, ctx) {
    const mode = ctx.opt('mode'), out = [];
    let ocr = null;
    try {
      for (const f of files) {
        const pdf = await openPdfJs(f), pages = [], canv = [], sizes = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          ctx.progress(i / pdf.numPages, `${f.name}: trang ${i}/${pdf.numPages}`);
          const page = await pdf.getPage(i), vp = page.getViewport({ scale: 1 });
          sizes.push([vp.width, vp.height]);
          if (mode !== 'text') canv.push(await renderPage(pdf, i, 2));
          if (mode === 'image') continue;
          let lines = await richPageLines(page);
          if (!lines.length && ctx.opt('autoOcr')) {
            ocr ||= await ocrSession(ctx.opt('lang'), ctx, 'Đang OCR');
            const txt = await ocr.text(await renderPage(pdf, i, 2.2), `trang ${i}`);
            lines = txt.split('\n').filter(s => s.trim()).map((s, k) => ({ runs: [{ text: s, size: 12 }], size: 12, x0: 56, x1: 300, y: 72 + k * 16, gap: 16 }));
          }
          pages.push({ lines, w: vp.width, h: vp.height });
        }
        const n = baseName(f.name);
        if (mode !== 'image') out.push({ blob: await richLinesToDocx(pages, n), name: n + '.docx', note: 'chữ sửa được' });
        if (mode !== 'text') out.push({ blob: await imagesToDocx(canv, sizes, n), name: n + (mode === 'both' ? '-giong-ban-goc' : '') + '.docx', note: 'giống hệt bản gốc' });
      }
    } finally { if (ocr) await ocr.end(); }
    return out;
  },
});

/* =================================================================
   WORD → PDF (dựng trang giống Word: đầu trang, chân trang, cột, ảnh, bảng)
   ================================================================= */
let _docxPrev;
async function renderDocx(file, holder) {
  const mod = await (_docxPrev ||= import(DOCX_PREVIEW_ESM));
  holder.innerHTML = '';
  const style = document.createElement('div'), body = document.createElement('div');
  holder.append(style, body);
  try {
    await mod.renderAsync(await file.arrayBuffer(), body, style, {
      className: 'docx', inWrapper: false, ignoreLastRenderedPageBreak: false, breakPages: true, experimental: true,
      renderHeaders: true, renderFooters: true, renderFootnotes: true, renderEndnotes: true, useBase64URL: true,
    });
  } catch (e) {
    console.error(e);
    throw new Error(`Không đọc được "${file.name}". File .doc đời cũ (Word 97-2003) hãy mở bằng Word hoặc Google Docs rồi lưu lại thành .docx.`);
  }
  const sections = [...body.querySelectorAll('section.docx')];
  sections.forEach(s => { s.style.marginLeft = s.style.marginRight = 'auto'; });
  return { style, body, sections };
}
const pxOf = v => parseFloat(v) || 0;
function sectionPageHeight(el) { const cs = getComputedStyle(el); return pxOf(cs.minHeight) || pxOf(cs.height) || el.offsetWidth * 1.414; }
function sectionPads(el) { const cs = getComputedStyle(el); return { t: pxOf(cs.paddingTop), b: pxOf(cs.paddingBottom) }; }
function printDomPages(win, styleHtml, pagesHtml, title) {
  printHtml(win, `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title>${styleHtml}
    <style>@page{size:auto;margin:0}html,body{margin:0;background:#fff}
    section.docx,.print-page{margin:0 auto!important;box-shadow:none!important;page-break-after:always;break-after:page}</style></head><body>${pagesHtml}</body></html>`);
}
replaceTool({
  id: 'word-to-pdf', group: 'convert', icon: '📝', name: 'Word sang PDF', hot: true,
  desc: 'Chuyển .docx thành PDF giữ bố cục: đầu trang, chân trang, bảng, ảnh, cột. Chữ trong PDF vẫn tìm kiếm, copy được.',
  accept: '.docx,.docm,.dotx', multiple: true,
  ui: `<div class="opt"><span class="lbl">Cách chuyển</span><div class="seg">
      <label><input type="radio" name="mode" value="file" checked> Tải PDF về ngay</label>
      <label><input type="radio" name="mode" value="print"> Qua hộp thoại In <small>(chữ vector, file nhỏ)</small></label></div></div>
    <div id="docPrev" class="doc-prev" hidden></div>`,
  async onFiles(files, ctx) {
    const box = $('#docPrev'); box.hidden = false;
    ctx.progress(0.3, 'Đang dựng trang xem trước…');
    try { ctx.state.doc = await renderDocx(files[files.length - 1], box); ctx.state.docFile = files[files.length - 1]; ctx.progress(1, 'Xem trước bên dưới. Bấm Bắt đầu để tạo PDF.'); }
    catch (e) { ctx.fail(e); }
  },
  async run(files, ctx) {
    const win = ctx.opt('mode') === 'print' ? window.open('', '_blank') : null;
    const box = $('#docPrev'), out = [];
    for (const [i, f] of files.entries()) {
      const doc = ctx.state.docFile === f ? ctx.state.doc : await renderDocx(f, box);
      ctx.state.doc = doc; ctx.state.docFile = f;
      if (win) { printDomPages(win, doc.style.innerHTML, doc.body.innerHTML, baseName(f.name)); return [{ note: 'Đã mở cửa sổ In. Chọn "Lưu thành PDF" (Save as PDF) để lưu.' }]; }
      const blob = await domPagesToPdf(doc.sections, {
        progress: p => ctx.progress((i + p) / files.length, `Đang tạo PDF ${f.name}…`), pageHeight: sectionPageHeight, pads: sectionPads,
        repeat: el => [...el.children].filter(c => c.localName === 'header' || c.localName === 'footer'),
      });
      out.push({ blob, name: baseName(f.name) + '.pdf' });
    }
    return out;
  },
});

/* =================================================================
   HWPX: dựng lại cả bảng và hình ảnh
   ================================================================= */
async function openHwpx(buf, view) {
  let zip;
  try { zip = await JSZip.loadAsync(buf); } catch { throw new Error('File HWPX bị hỏng.'); }
  const secs = Object.keys(zip.files).filter(n => /^Contents\/section\d+\.xml$/i.test(n)).sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]);
  if (!secs.length) throw new Error('Không tìm thấy nội dung trong file HWPX.');
  // ảnh: id trong content.hpf → file trong BinData
  const bin = {};
  const hpf = zip.file(/content\.hpf$/i)[0];
  if (hpf) {
    const x = new DOMParser().parseFromString(await hpf.async('string'), 'application/xml');
    for (const it of x.getElementsByTagNameNS('*', 'item')) {
      const href = it.getAttribute('href'), id = it.getAttribute('id');
      const f = href && (zip.file(href) || zip.file(href.replace(/^\.\//, '')));
      if (f && /^image\//.test(it.getAttribute('media-type') || '')) bin[id] = 'data:' + it.getAttribute('media-type') + ';base64,' + await f.async('base64');
    }
  }
  const hwpunit = v => (+v || 0) / 7200 * 96; // HWPUNIT → px
  const render = node => {
    let html = '';
    for (const ch of node.children) {
      const tag = ch.localName;
      if (tag === 'p') {
        let inner = '';
        for (const run of ch.children) {
          if (run.localName !== 'run') continue;
          for (const r of run.children) {
            if (r.localName === 't') inner += esc(r.textContent);
            else if (r.localName === 'tbl') inner += renderTable(r);
            else if (r.localName === 'pic') {
              const img = r.getElementsByTagNameNS('*', 'img')[0], ref = img && img.getAttribute('binaryItemIDRef');
              const sz = r.getElementsByTagNameNS('*', 'curSz')[0] || r.getElementsByTagNameNS('*', 'sz')[0];
              const w = sz ? hwpunit(sz.getAttribute('width')) : 0;
              if (ref && bin[ref]) inner += `<img src="${bin[ref]}" style="${w ? `width:${Math.min(w, 700)}px;` : ''}max-width:100%">`;
            }
          }
        }
        html += `<p>${inner || '&nbsp;'}</p>`;
      } else if (tag === 'tbl') html += renderTable(ch);
      else if (ch.children.length) html += render(ch);
    }
    return html;
  };
  const renderTable = tbl => {
    let h = '<table>';
    for (const tr of tbl.children) {
      if (tr.localName !== 'tr') continue;
      h += '<tr>';
      for (const tc of tr.children) {
        if (tc.localName !== 'tc') continue;
        const span = tc.getElementsByTagNameNS('*', 'cellSpan')[0];
        const cs = span ? +span.getAttribute('colSpan') || 1 : 1, rs = span ? +span.getAttribute('rowSpan') || 1 : 1;
        const sub = [...tc.children].find(c => c.localName === 'subList') || tc;
        h += `<td${cs > 1 ? ` colspan="${cs}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''}>${render(sub)}</td>`;
      }
      h += '</tr>';
    }
    return h + '</table>';
  };
  const pagesText = [], parts = [];
  for (const s of secs) {
    const xml = new DOMParser().parseFromString(await zip.file(s).async('string'), 'application/xml');
    parts.push(render(xml.documentElement));
    pagesText.push([...xml.getElementsByTagNameNS('*', 'p')].map(p => [...p.getElementsByTagNameNS('*', 't')].filter(t => nearestP(t) === p).map(t => t.textContent).join('')).join('\n'));
  }
  view.innerHTML = parts.map(p => `<div class="hwpx-page">${p}</div>`).join('');
  const pages = $$('.hwpx-page', view);
  return {
    pagesText, text: pagesText.join('\n\n'), pageMargin: '0',
    printHtml: () => pages.map(p => `<div class="print-page hwpx-page">${p.innerHTML}</div>`).join('') + `<style>${HWPX_CSS}</style>`,
    toPdf: progress => domPagesToPdf(pages, { progress, pageHeight: el => el.offsetWidth * 1.4142, pads: () => ({ t: 72, b: 72 }) }),
  };
}
const HWPX_CSS = `.hwpx-page{width:794px;min-height:1123px;padding:72px 76px;box-sizing:border-box;background:#fff;font:15px/1.6 "Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif;color:#000}
.hwpx-page p{margin:0 0 4px}.hwpx-page table{border-collapse:collapse;width:100%;margin:4px 0}.hwpx-page td{border:1px solid #333;padding:4px 6px;vertical-align:middle}`;

/* =================================================================
   NÉN PDF: nén lại ảnh bên trong, vẫn giữ chữ
   ================================================================= */
async function recompressImages(doc, { maxDim, quality }, progress) {
  const { PDFName, PDFRawStream, PDFArray, PDFNumber } = PDFLib;
  const N = k => PDFName.of(k);
  const objs = doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream && o.dict.get(N('Subtype')) === N('Image'));
  let done = 0, changed = 0;
  for (const [ref, obj] of objs) {
    progress(++done / objs.length);
    try {
      const dict = obj.dict;
      let filter = dict.get(N('Filter'));
      if (filter instanceof PDFArray) filter = filter.size() === 1 ? filter.get(0) : null;
      const w = dict.lookup(N('Width'), PDFNumber).asNumber(), h = dict.lookup(N('Height'), PDFNumber).asNumber();
      if (w * h < 120 * 120 || dict.get(N('ImageMask')) || dict.get(N('Decode')) || dict.get(N('Mask'))) continue;
      const cs = dict.get(N('ColorSpace')), bpc = dict.get(N('BitsPerComponent'));
      let bmp;
      if (filter === N('DCTDecode')) {
        if (cs === N('DeviceCMYK')) continue;
        bmp = await createImageBitmap(new Blob([obj.contents], { type: 'image/jpeg' }));
      } else if (filter === N('FlateDecode') && !dict.get(N('DecodeParms')) && bpc && bpc.asNumber() === 8 && (cs === N('DeviceRGB') || cs === N('DeviceGray'))) {
        const raw = PDFLib.decodePDFRawStream(obj).decode(), comps = cs === N('DeviceRGB') ? 3 : 1;
        if (raw.length < w * h * comps) continue;
        const id = new ImageData(w, h), p = id.data;
        for (let i = 0, j = 0; i < w * h; i++, j += comps) { p[i * 4] = raw[j]; p[i * 4 + 1] = raw[j + (comps === 3 ? 1 : 0)]; p[i * 4 + 2] = raw[j + (comps === 3 ? 2 : 0)]; p[i * 4 + 3] = 255; }
        bmp = await createImageBitmap(id);
      } else continue;
      const s = Math.min(1, maxDim / Math.max(w, h)), nw = Math.max(1, Math.round(w * s)), nh = Math.max(1, Math.round(h * s));
      const c = document.createElement('canvas'); c.width = nw; c.height = nh;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, nw, nh); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, nw, nh);
      const bytes = new Uint8Array(await (await canvasToBlob(c, 'image/jpeg', quality)).arrayBuffer());
      if (bytes.length >= obj.contents.length * 0.92) continue;
      const stream = doc.context.stream(bytes, { Type: 'XObject', Subtype: 'Image', Width: nw, Height: nh, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode' });
      const smask = dict.get(N('SMask')); if (smask) stream.dict.set(N('SMask'), smask);
      const interp = dict.get(N('Interpolate')); if (interp) stream.dict.set(N('Interpolate'), interp);
      doc.context.assign(ref, stream);
      changed++;
    } catch (e) { console.warn('Bỏ qua 1 ảnh khi nén:', e); }
  }
  return changed;
}
async function pdfWords(page) {
  const vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent(), words = [];
  for (const it of tc.items) {
    if (!it.str || !it.str.trim()) continue;
    const tx = pdfjsLib.Util.transform(vp.transform, it.transform), size = Math.hypot(tx[2], tx[3]) || 10;
    words.push({ str: it.str, x: tx[4], y: tx[5] - size * 0.85, w: it.width || size * it.str.length * 0.5, h: size * 1.05 });
  }
  return words;
}
/* Biến một số trang thành ảnh (vẫn thêm lại chữ ẩn, trừ phần bị che) */
async function rasterizePages(bytes, indices, { scale = 2, quality = 0.85, dropBoxes = {}, progress = () => {} } = {}) {
  const src = await pdfjsLib.getDocument({ data: new Uint8Array(bytes).slice() }).promise; // pdf.js chiếm bộ nhớ đệm, nên đưa bản sao
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  let fonts = null;
  for (const [k, idx] of [...indices].sort((a, b) => a - b).entries()) {
    progress(k / indices.size);
    const page = await src.getPage(idx + 1), vp = page.getViewport({ scale: 1 });
    const c = await renderPage(src, idx + 1, scale);
    let words = await pdfWords(page);
    const boxes = dropBoxes[idx] || [];
    words = words.filter(w => !boxes.some(b => w.x < b.x + b.w && w.x + w.w > b.x && w.y < b.y + b.h && w.y + w.h > b.y));
    doc.removePage(idx);
    const np = doc.insertPage(idx, [vp.width, vp.height]);
    const jpg = await doc.embedJpg(await (await canvasToBlob(c, 'image/jpeg', quality)).arrayBuffer());
    np.drawImage(jpg, { x: 0, y: 0, width: vp.width, height: vp.height });
    if (words.length) { fonts ||= await textFonts(doc, words.map(w => w.str).join(' ')); addInvisibleText(np, words, fonts); }
  }
  return doc.save({ useObjectStreams: true });
}
replaceTool({
  id: 'compress', group: 'optimize', icon: '🗜️', name: 'Nén PDF', hot: true,
  desc: 'Giảm dung lượng PDF để gửi email, nộp hồ sơ. Chữ vẫn tìm kiếm, copy được ở mọi mức.', accept: PDF, multiple: true,
  ui: `<div class="opt"><span class="lbl">Mức nén</span><div class="seg">
      <label><input type="radio" name="level" value="light"> Nhẹ <small>(gần như không đổi chất lượng)</small></label>
      <label><input type="radio" name="level" value="medium" checked> Vừa <small>(khuyên dùng)</small></label>
      <label><input type="radio" name="level" value="strong"> Mạnh <small>(nhỏ nhất)</small></label></div></div>`,
  async run(files, ctx) {
    const out = [], level = ctx.opt('level');
    for (const f of files) {
      const bytes = await f.arrayBuffer();
      let result;
      if (level === 'strong') {
        // thử hai cách, giữ bản nhỏ hơn: nén mạnh ảnh bên trong, hoặc dựng lại cả trang thành ảnh (vẫn giữ chữ ẩn)
        const d = await openPdfLib(f), n = d.getPageCount();
        await recompressImages(d, { maxDim: 1100, quality: 0.45 }, p => ctx.progress(p * 0.5, `${f.name}: đang nén ảnh…`));
        const a = await d.save({ useObjectStreams: true });
        const r = await rasterizePages(bytes, new Set(range(0, n - 1)), { scale: 1.2, quality: 0.5, progress: p => ctx.progress(0.5 + p * 0.5, `${f.name}: đang nén trang…`) });
        result = r.length < a.length ? r : a;
      } else {
        const d = await openPdfLib(f);
        const cfg = level === 'light' ? { maxDim: 2600, quality: 0.82 } : { maxDim: 1600, quality: 0.62 };
        await recompressImages(d, cfg, p => ctx.progress(p, `${f.name}: đang nén ảnh…`));
        result = await d.save({ useObjectStreams: true });
      }
      const blob = pdfBlob(result), saved = 1 - blob.size / f.size;
      if (saved <= 0.01) out.push({ blob: f, name: f.name, note: 'File đã tối ưu sẵn, không nén thêm được ở mức này. Thử mức mạnh hơn.' });
      else out.push({ blob, name: baseName(f.name) + '-da-nen.pdf', note: `${fmtSize(f.size)} → ${fmtSize(blob.size)} (giảm ${Math.round(saved * 100)}%)` });
    }
    return out;
  },
});

/* =================================================================
   EXCEL ↔ PDF
   ================================================================= */
replaceTool({
  id: 'excel-to-pdf', group: 'convert', icon: '📊', name: 'Excel sang PDF',
  desc: 'Chuyển bảng tính .xlsx, .xls, .csv thành PDF, mỗi trang tính một phần.', accept: '.xlsx,.xls,.xlsm,.csv,.ods', multiple: true,
  ui: `<div class="row"><div class="opt"><label for="sheets">Trang tính</label><select id="sheets"><option value="all">Tất cả trang tính</option><option value="first">Chỉ trang đầu</option></select></div>
    <div class="opt"><label><input type="checkbox" id="grid" checked> Kẻ ô</label></div></div>
    <div id="xlsPrev" class="doc-prev" hidden></div>`,
  async run(files, ctx) {
    await loadScript('xlsx');
    const box = $('#xlsPrev'), out = [];
    for (const f of files) {
      const wb = XLSX.read(await f.arrayBuffer(), { cellStyles: true, cellDates: true });
      const names = ctx.opt('sheets') === 'first' ? [wb.SheetNames[0]] : wb.SheetNames;
      box.hidden = false;
      box.innerHTML = names.map(n => `<div class="sheet-page${ctx.opt('grid') ? ' grid' : ''}"><div class="sheet-name">${esc(n)}</div>${XLSX.utils.sheet_to_html(wb.Sheets[n], { header: '', footer: '' })}</div>`).join('');
      const pages = $$('.sheet-page', box).filter(p => p.querySelector('td'));
      if (!pages.length) throw new Error(`"${f.name}" không có dữ liệu.`);
      pages.forEach(p => { const t = p.querySelector('table'); p.style.width = Math.max(794, t.offsetWidth + 80) + 'px'; });
      const blob = await domPagesToPdf(pages, {
        progress: p => ctx.progress(p, `Đang tạo PDF ${f.name}…`),
        pageHeight: el => el.offsetWidth > 900 ? el.offsetWidth * 0.7071 : el.offsetWidth * 1.4142, pads: () => ({ t: 40, b: 40 }),
      });
      out.push({ blob, name: baseName(f.name) + '.pdf' });
    }
    return out;
  },
});
function pageToRows(rawWords, pageW) {
  const rows = [];
  for (const w of [...rawWords].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const r = rows.find(r => Math.abs(r.y - w.y) < Math.min(r.h, w.h) * 0.45);
    if (r) r.items.push(w); else rows.push({ y: w.y, h: w.h, items: [w] });
  }
  // ghép các chữ đứng sát nhau (cách nhau một dấu cách) thành một ô
  for (const r of rows) {
    const segs = [];
    for (const w of r.items.sort((a, b) => a.x - b.x)) {
      const last = segs[segs.length - 1];
      if (last && w.x - (last.x + last.w) < Math.max(w.h, last.h) * 1.1) { last.str += ' ' + w.str; last.w = w.x + w.w - last.x; }
      else segs.push({ ...w });
    }
    r.items = segs;
  }
  const words = rows.flatMap(r => r.items);
  // cột: gom các điểm bắt đầu theo trục x
  const xs = words.map(w => w.x).sort((a, b) => a - b), cols = [];
  for (const x of xs) { const c = cols[cols.length - 1]; if (c && x - c.max < Math.max(6, pageW * 0.012)) { c.max = x; c.n++; } else cols.push({ min: x, max: x, n: 1 }); }
  const strong = cols.filter(c => c.n >= Math.max(2, rows.length * 0.15));
  const edges = (strong.length ? strong : cols).map(c => c.min);
  return rows.map(r => {
    const cells = [];
    for (const w of r.items.sort((a, b) => a.x - b.x)) {
      let ci = 0; for (let k = 0; k < edges.length; k++) if (w.x >= edges[k] - 3) ci = k;
      cells[ci] = cells[ci] ? cells[ci] + ' ' + w.str : w.str;
    }
    return Array.from({ length: Math.max(cells.length, 1) }, (_, i) => {
      const v = (cells[i] || '').trim();
      if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(v)) return +v.replace(/,/g, '');
      if (/^-?\d+(\.\d+)?$/.test(v)) return +v;
      return v;
    });
  });
}
/* Dùng chung: PDF (có lớp chữ) → các trang dạng hàng/cột, và tạo file .xlsx */
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
async function pdfToRowPages(blob) {
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise, pages = [];
  for (let i = 1; i <= pdf.numPages; i++) { const pg = await pdf.getPage(i); pages.push(pageToRows(await pdfWords(pg), pg.getViewport({ scale: 1 }).width)); }
  return pages;
}
function sheetsToXlsx(sheets) { // sheets: [{name, rows} | {name, ws}]
  const wb = XLSX.utils.book_new(), used = new Set();
  for (const sh of sheets) {
    let n = (sh.name || 'Trang').replace(/[\\/?*[\]:]/g, ' ').slice(0, 28), k = n, i = 2;
    while (used.has(k)) k = `${n} ${i++}`;
    used.add(k);
    XLSX.utils.book_append_sheet(wb, sh.ws || XLSX.utils.aoa_to_sheet(sh.rows.length ? sh.rows : [['(không có chữ)']]), k);
  }
  return new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: XLSX_MIME });
}
replaceTool({
  id: 'pdf-to-excel', group: 'convert', icon: '📈', name: 'PDF sang Excel',
  desc: 'Lấy bảng trong PDF ra file Excel (.xlsx), tự chia cột. Trang scan được OCR.', accept: PDF, multiple: true,
  ui: `<div class="opt"><span class="lbl">Sắp xếp</span><div class="seg">
    <label><input type="radio" name="layout" value="sheet" checked> Mỗi trang PDF một trang tính</label>
    <label><input type="radio" name="layout" value="one"> Gộp tất cả vào một trang tính</label></div></div>`,
  async run(files, ctx) {
    await loadScript('xlsx');
    const out = [];
    for (const f of files) {
      const pdf = await openPdfJs(f), wb = XLSX.utils.book_new(), all = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        ctx.progress(i / pdf.numPages, `${f.name}: trang ${i}/${pdf.numPages}`);
        const page = await pdf.getPage(i), rows = pageToRows(await pdfWords(page), page.getViewport({ scale: 1 }).width);
        if (ctx.opt('layout') === 'one') { all.push(...rows, []); continue; }
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows.length ? rows : [['(trang không có chữ)']]), `Trang ${i}`);
      }
      if (ctx.opt('layout') === 'one') XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(all), 'Dữ liệu');
      out.push({ blob: new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name: baseName(f.name) + '.xlsx' });
    }
    return out;
  },
});

/* =================================================================
   POWERPOINT ↔ PDF
   ================================================================= */
replaceTool({
  id: 'ppt-to-pdf', group: 'convert', icon: '📽️', name: 'PowerPoint sang PDF',
  desc: 'Chuyển bài trình chiếu .pptx thành PDF, mỗi slide một trang.', accept: '.pptx', multiple: false,
  ui: `<div id="pptPrev" class="doc-prev ppt-prev" hidden></div>`,
  async onFiles(files, ctx) {
    const box = $('#pptPrev'); box.hidden = false; box.innerHTML = '';
    ctx.progress(0.3, 'Đang dựng slide…');
    try {
      await loadScript('pptxPreview');
      const mod = window.pptxPreview;
      const holder = document.createElement('div'); box.appendChild(holder);
      const viewer = mod.init(holder, { width: 960, height: 540, mode: 'list' });
      const buf = await files[0].arrayBuffer();
      await viewer.preview(buf.slice(0));
      await sleep(400);
      if (!holder.querySelector('.pptx-preview-slide-wrapper')) await pptxTextFallback(buf, holder);
      ctx.state.viewer = viewer; ctx.state.holder = holder;
      ctx.progress(1, 'Xem trước bên dưới. Bấm Bắt đầu để tạo PDF.');
    } catch (e) { console.error(e); ctx.fail(new Error('Không đọc được file PowerPoint này. File .ppt đời cũ hãy lưu lại thành .pptx.')); }
  },
  async run(files, ctx) {
    const holder = ctx.state.holder; if (!holder) throw new Error('Chưa dựng được slide.');
    let slides = $$('.pptx-preview-slide-wrapper', holder);
    if (!slides.length) slides = [...holder.querySelectorAll('[class*="slide-wrapper"],[class*="slide-item"]')];
    if (!slides.length) throw new Error('Không tìm thấy slide nào.');
    return [{ blob: await domPagesToPdf(slides, { progress: p => ctx.progress(p, 'Đang tạo PDF…') }), name: baseName(files[0].name) + '.pdf' }];
  },
});
/* Dự phòng khi thư viện không dựng được: lấy chữ từng slide, dựng slide đơn giản */
async function pptxTextFallback(buf, holder) {
  const zip = await JSZip.loadAsync(buf);
  const names = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => +a.match(/(\d+)\.xml/)[1] - +b.match(/(\d+)\.xml/)[1]);
  if (!names.length) throw new Error('no slides');
  holder.innerHTML = '';
  for (const n of names) {
    const xml = new DOMParser().parseFromString(await zip.file(n).async('string'), 'application/xml');
    const paras = [...xml.getElementsByTagNameNS('*', 'p')].map(p => [...p.getElementsByTagNameNS('*', 't')].map(t => t.textContent).join('')).filter(Boolean);
    const el = document.createElement('div');
    el.className = 'pptx-preview-slide-wrapper ppt-fallback';
    el.innerHTML = paras.map((t, i) => `<p class="${i ? '' : 'ttl'}">${esc(t)}</p>`).join('');
    holder.appendChild(el);
  }
}
replaceTool({
  id: 'pdf-to-ppt', group: 'convert', icon: '🎞️', name: 'PDF sang PowerPoint',
  desc: 'Mỗi trang PDF thành một slide .pptx sắc nét, chữ của trang được chép vào phần ghi chú.', accept: PDF, multiple: false,
  async run(files, ctx) {
    await loadScript('pptxgen');
    const pdf = await openPdfJs(files[0]), pres = new PptxGenJS();
    const vp0 = (await pdf.getPage(1)).getViewport({ scale: 1 });
    pres.defineLayout({ name: 'PDF', width: vp0.width / 72, height: vp0.height / 72 }); pres.layout = 'PDF';
    for (let i = 1; i <= pdf.numPages; i++) {
      ctx.progress(i / pdf.numPages, `Trang ${i}/${pdf.numPages}`);
      const page = await pdf.getPage(i), c = await renderPage(pdf, i, 2.5);
      const slide = pres.addSlide();
      slide.addImage({ data: c.toDataURL('image/jpeg', 0.9), x: 0, y: 0, w: vp0.width / 72, h: vp0.height / 72 });
      const t = (await page.getTextContent()).items.map(it => it.str).join(' ').trim();
      if (t) slide.addNotes(t);
    }
    return [{ blob: await pres.write({ outputType: 'blob' }), name: baseName(files[0].name) + '.pptx' }];
  },
});

/* =================================================================
   BẢO MẬT: khóa và mở khóa mật khẩu (qpdf, chạy trong trình duyệt)
   ================================================================= */
let _qpdfFactory;
async function qpdfRun(bytes, args) {
  await loadScript('qpdf');
  _qpdfFactory ||= window.Module;
  const errs = [];
  const q = await _qpdfFactory({ locateFile: () => QPDF_WASM, noInitialRun: true, print: () => {}, printErr: m => errs.push(m) });
  q.FS.writeFile('/in.pdf', new Uint8Array(bytes));
  let code = 0;
  try { code = q.callMain([...args.map(a => a === '{in}' ? '/in.pdf' : a === '{out}' ? '/out.pdf' : a)]); }
  catch (e) { code = e && typeof e.status === 'number' ? e.status : 2; }
  let out = null;
  try { out = q.FS.readFile('/out.pdf'); } catch {}
  if (!out || (code !== 0 && code !== 3)) {
    const msg = errs.join(' ');
    if (/password/i.test(msg)) throw new Error('Sai mật khẩu.');
    throw new Error('Không xử lý được file: ' + (msg || 'lỗi không rõ'));
  }
  return out;
}
replaceTool({
  id: 'protect', group: 'security', icon: '🔒', name: 'Khóa PDF bằng mật khẩu',
  desc: 'Đặt mật khẩu mở file (mã hóa AES-256), có thể cấm in, cấm copy, cấm sửa.', accept: PDF, multiple: true,
  ui: `<div class="row"><div class="opt"><label for="pw1">Mật khẩu</label><input type="password" id="pw1" autocomplete="new-password"></div>
    <div class="opt"><label for="pw2">Nhập lại mật khẩu</label><input type="password" id="pw2" autocomplete="new-password"></div></div>
    <div class="opt"><span class="lbl">Quyền khi mở bằng mật khẩu trên</span><div class="seg">
      <label><input type="checkbox" id="noPrint"> Cấm in</label><label><input type="checkbox" id="noCopy"> Cấm copy chữ</label><label><input type="checkbox" id="noModify"> Cấm sửa</label></div></div>
    <p class="note">Hãy nhớ mật khẩu. Nếu quên thì không ai mở lại được file.</p>`,
  async run(files, ctx) {
    const pw = $('#pw1').value;
    if (!pw) throw new Error('Hãy nhập mật khẩu.');
    if (pw !== $('#pw2').value) throw new Error('Hai lần nhập mật khẩu không khớp.');
    const owner = pw + '#' + Math.random().toString(36).slice(2, 10);
    const perms = [];
    if ($('#noPrint').checked) perms.push('--print=none');
    if ($('#noCopy').checked) perms.push('--extract=n');
    if ($('#noModify').checked) perms.push('--modify=none');
    const out = [];
    for (const [i, f] of files.entries()) {
      ctx.progress(i / files.length, `Đang khóa ${f.name}…`);
      const bytes = await qpdfRun(await f.arrayBuffer(), ['--encrypt', pw, owner, '256', ...perms, '--', '{in}', '{out}']);
      out.push({ blob: pdfBlob(bytes), name: baseName(f.name) + '-da-khoa.pdf' });
    }
    return out;
  },
});
replaceTool({
  id: 'unlock', group: 'security', icon: '🔓', name: 'Mở khóa PDF',
  desc: 'Gỡ mật khẩu và các hạn chế in, copy khỏi PDF của bạn (cần biết mật khẩu mở file nếu có).', accept: PDF, multiple: true,
  ui: `<div class="opt"><label for="pw">Mật khẩu hiện tại <small>(để trống nếu file chỉ bị cấm in/copy)</small></label><input type="password" id="pw" autocomplete="off"></div>`,
  async run(files, ctx) {
    const out = [];
    for (const [i, f] of files.entries()) {
      ctx.progress(i / files.length, `Đang mở khóa ${f.name}…`);
      let bytes;
      try { bytes = await qpdfRun(await f.arrayBuffer(), ['--password=' + $('#pw').value, '--decrypt', '{in}', '{out}']); }
      catch { throw new Error(`Không mở khóa được "${f.name}": mật khẩu chưa đúng (hoặc file bị hỏng).`); }
      out.push({ blob: pdfBlob(bytes), name: baseName(f.name) + '-da-mo-khoa.pdf' });
    }
    return out;
  },
});

/* =================================================================
   DỊCH & TÓM TẮT: dùng AI có sẵn trong Chrome, chạy trên máy, miễn phí
   ================================================================= */
async function extractDocText(f, ctx, lang) {
  if (isPdfFile(f)) {
    const pdf = await openPdfJs(f), pages = [];
    let ocr = null;
    try {
      for (let i = 1; i <= pdf.numPages; i++) {
        ctx.progress(i / pdf.numPages, `Đang đọc trang ${i}/${pdf.numPages}`);
        const page = await pdf.getPage(i);
        let lines = textLines(await page.getTextContent()).map(l => l.text);
        if (!lines.length) { ocr ||= await ocrSession(lang, ctx, 'Đang OCR'); lines = (await ocr.text(await renderPage(pdf, i, 2.2), `trang ${i}`)).split('\n'); }
        pages.push(lines.filter(s => s.trim()));
      }
    } finally { if (ocr) await ocr.end(); }
    return pages;
  }
  if (/\.docx$/i.test(f.name)) { await loadScript('mammoth'); return [(await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() })).value.split('\n').filter(s => s.trim())]; }
  if (/^image\//.test(f.type)) { const o = await ocrSession(lang, ctx); try { return [(await o.text(imageToCanvas(await loadAnyImage(f), 3000))).split('\n').filter(s => s.trim())]; } finally { await o.end(); } }
  return [(await f.text()).split('\n').filter(s => s.trim())];
}
/* gộp dòng thành đoạn văn để dịch/tóm tắt tự nhiên hơn */
function toParagraphs(lines) {
  const paras = []; let cur = '';
  for (const l of lines) {
    cur = cur ? cur + ' ' + l.trim() : l.trim();
    if (/[.!?:;。]$|[다요]\.?$/.test(l.trim()) || l.trim().length < 40) { paras.push(cur); cur = ''; }
  }
  if (cur) paras.push(cur);
  return paras;
}
const AI_HELP = 'Tính năng này dùng AI có sẵn trong Google Chrome (bản 138 trở lên, trên máy tính Windows, Mac hoặc Linux, còn trống khoảng 22 GB ổ đĩa), chạy ngay trên máy bạn nên miễn phí và không giới hạn. Trình duyệt hoặc máy bạn đang dùng chưa hỗ trợ. Hãy mở Dun Scan bằng Chrome mới nhất trên máy tính.';
async function makeTranslator(source, target, ctx) {
  if (!('Translator' in self)) throw new Error(AI_HELP);
  const avail = await withTimeout(Translator.availability({ sourceLanguage: source, targetLanguage: target }).catch(() => null), 10000);
  if (!avail) throw new Error(AI_HELP);
  if (avail === 'unavailable') throw new Error(`Chrome trên máy này chưa hỗ trợ dịch từ "${source}" sang "${target}".`);
  return Translator.create({ sourceLanguage: source, targetLanguage: target, monitor(m) { m.addEventListener('downloadprogress', e => ctx.progress(e.loaded, 'Đang tải gói ngôn ngữ dịch (chỉ lần đầu)…')); } });
}
const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
/* đoán ngôn ngữ theo chữ viết, dùng khi trình duyệt không nhận diện được */
function guessLang(t) {
  const n = re => (t.match(re) || []).length;
  const ko = n(/[\uac00-\ud7af]/g), ja = n(/[\u3040-\u30ff]/g), zh = n(/[\u4e00-\u9fff]/g), th = n(/[\u0e00-\u0e7f]/g);
  const vi = n(/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/gi);
  const best = [['ko', ko], ['ja', ja * 2], ['zh', zh], ['th', th], ['vi', vi * 3]].sort((a, b) => b[1] - a[1])[0];
  return best[1] > 3 ? best[0] : 'en';
}
async function detectLang(text) {
  const sample = text.slice(0, 2000);
  if ('LanguageDetector' in self) {
    try {
      const r = await withTimeout((async () => { const d = await LanguageDetector.create(); return d.detect(sample); })(), 4000);
      if (r && r[0] && r[0].confidence > 0.5 && r[0].detectedLanguage !== 'und') return r[0].detectedLanguage;
    } catch {}
  }
  return guessLang(sample);
}
const LANG_OPTS = `<option value="vi">Tiếng Việt</option><option value="ko">Tiếng Hàn</option><option value="en">Tiếng Anh</option><option value="ja">Tiếng Nhật</option><option value="zh">Tiếng Trung</option><option value="fr">Tiếng Pháp</option><option value="de">Tiếng Đức</option><option value="es">Tiếng Tây Ban Nha</option><option value="th">Tiếng Thái</option>`;
const OCR_OF = { vi: 'vie+eng', ko: 'kor+eng', en: 'eng', ja: 'jpn+eng', zh: 'chi_sim+eng', fr: 'fra+eng', de: 'deu+eng', es: 'spa+eng', th: 'tha+eng' };
replaceTool({
  id: 'translate', group: 'ai', icon: '🌐', name: 'Dịch tài liệu',
  desc: 'Dịch PDF, Word, ảnh giữa tiếng Việt, Hàn, Anh, Nhật, Trung… Ra Word song ngữ và văn bản.', accept: PDF + ',.docx,.txt,image/*', multiple: false,
  ui: `<div class="row"><div class="opt"><label for="src">Dịch từ</label><select id="src"><option value="auto">Tự nhận ngôn ngữ</option>${LANG_OPTS}</select></div>
    <div class="opt"><label for="dst">Sang</label><select id="dst">${LANG_OPTS}</select></div></div>
    <div class="opt"><label><input type="checkbox" id="bilingual" checked> Word song ngữ (bản gốc và bản dịch xen kẽ)</label></div>
    <p class="note">Dùng AI dịch có sẵn trong Google Chrome, chạy trên máy bạn: miễn phí, không giới hạn, không gửi tài liệu đi đâu.</p>`,
  async run(files, ctx) {
    if (!('Translator' in self)) throw new Error(AI_HELP);
    const f = files[0], srcSel = ctx.opt('src'), dst = ctx.opt('dst');
    const pages = await extractDocText(f, ctx, OCR_OF[srcSel] || 'vie+kor+eng');
    const paras = pages.map(toParagraphs);
    const flat = paras.flat();
    if (!flat.length) throw new Error('Không tìm thấy chữ nào để dịch.');
    const src = srcSel === 'auto' ? (await detectLang(flat.join(' '))) || 'en' : srcSel;
    if (src === dst) throw new Error('Ngôn ngữ nguồn và đích giống nhau.');
    const tr = await makeTranslator(src, dst, ctx);
    const outPages = [];
    let k = 0;
    for (const ps of paras) {
      const t = [];
      for (const p of ps) { ctx.progress(++k / flat.length, `Đang dịch đoạn ${k}/${flat.length}…`); t.push(await tr.translate(p)); }
      outPages.push(t);
    }
    const text = outPages.map(p => p.join('\n\n')).join('\n\n');
    ctx.showText(text);
    const docPages = outPages.map((p, i) => p.flatMap((t, j) => ctx.opt('bilingual')
      ? [{ text: paras[i][j], size: 10, gap: 20, color: '777777' }, { text: t, size: 12, gap: 0 }]
      : [{ text: t, size: 12, gap: 0 }]));
    const n = baseName(f.name) + '-' + dst;
    return [{ blob: await linesToDocx(docPages, n), name: n + '.docx' }, { blob: txtBlob(text), name: n + '.txt' }];
  },
});
replaceTool({
  id: 'summarize', group: 'ai', icon: '🧠', name: 'Tóm tắt tài liệu',
  desc: 'Tóm tắt ý chính của PDF, Word, ảnh tài liệu dài, trả lời bằng tiếng Việt, Hàn hoặc Anh.', accept: PDF + ',.docx,.txt,image/*', multiple: false,
  ui: `<div class="row"><div class="opt"><label for="kind">Kiểu tóm tắt</label><select id="kind"><option value="key-points">Gạch đầu dòng ý chính</option><option value="tldr">Một đoạn ngắn</option><option value="headline">Một câu tiêu đề</option></select></div>
    <div class="opt"><label for="len">Độ dài</label><select id="len"><option value="short">Ngắn</option><option value="medium" selected>Vừa</option><option value="long">Dài</option></select></div>
    <div class="opt"><label for="dst">Ngôn ngữ kết quả</label><select id="dst"><option value="vi">Tiếng Việt</option><option value="ko">Tiếng Hàn</option><option value="en">Tiếng Anh</option></select></div></div>
    <p class="note">Dùng AI có sẵn trong Google Chrome, chạy trên máy bạn: miễn phí, không giới hạn, không gửi tài liệu đi đâu.</p>`,
  async run(files, ctx) {
    if (!('Summarizer' in self)) throw new Error(AI_HELP);
    const f = files[0], dst = ctx.opt('dst');
    const flat = (await extractDocText(f, ctx, 'vie+kor+eng')).map(toParagraphs).flat();
    if (!flat.length) throw new Error('Không tìm thấy chữ nào để tóm tắt.');
    const full = flat.join('\n');
    const srcLang = (await detectLang(full)) || 'en';
    // Summarizer của Chrome viết kết quả bằng tiếng Anh, sau đó dịch sang ngôn ngữ bạn chọn
    let input = full;
    if (srcLang !== 'en') {
      const tr = await makeTranslator(srcLang, 'en', ctx); const parts = [];
      for (const [i, p] of flat.entries()) { ctx.progress(i / flat.length, 'Đang chuẩn bị nội dung…'); parts.push(await tr.translate(p)); }
      input = parts.join('\n');
    }
    const sAvail = await withTimeout(Summarizer.availability().catch(() => null), 10000);
    if (!sAvail || sAvail === 'unavailable') throw new Error(AI_HELP);
    const sum = await Summarizer.create({ type: ctx.opt('kind'), length: ctx.opt('len'), format: 'plain-text', outputLanguage: 'en',
      monitor(m) { m.addEventListener('downloadprogress', e => ctx.progress(e.loaded, 'Đang tải mô hình AI (chỉ lần đầu)…')); } });
    const quota = sum.inputQuota || 4000, chunkSize = Math.max(1500, Math.floor(quota * 2.5));
    const chunks = []; for (let i = 0; i < input.length; i += chunkSize) chunks.push(input.slice(i, i + chunkSize));
    let pieces = [];
    for (const [i, c] of chunks.entries()) { ctx.progress(i / chunks.length, `Đang tóm tắt phần ${i + 1}/${chunks.length}…`); pieces.push(await sum.summarize(c)); }
    let result = pieces.length > 1 ? await sum.summarize(pieces.join('\n')) : pieces[0];
    if (dst !== 'en') { const tr = await makeTranslator('en', dst, ctx); result = (await Promise.all(result.split('\n').map(l => l.trim() ? tr.translate(l) : l))).join('\n'); }
    ctx.showText(result);
    return [{ blob: txtBlob(result), name: baseName(f.name) + '-tom-tat.txt' }];
  },
});
