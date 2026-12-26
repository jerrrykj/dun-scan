/* Dun Scan · Máy scan tài liệu: tự cắt viền, nắn thẳng, làm nét, xuất nhiều định dạng. Không giới hạn số trang. */
'use strict';

/* ---------- Toán học: nắn phối cảnh (homography) ---------- */
function solveLinear(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c] || 1e-12;
    for (let k = c; k <= n; k++) M[c][k] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map(r => r[n]);
}
/* H biến điểm p (ảnh đích) thành q (ảnh gốc) */
function homography(p, q) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = p[i], [X, Y] = q[i];
    A.push([x, y, 1, 0, 0, 0, -x * X, -y * X]); b.push(X);
    A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]); b.push(Y);
  }
  return solveLinear(A, b);
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/* quad: 4 góc theo pixel [TL, TR, BR, BL] */
function warpQuad(src, quad, maxSide = 3300) {
  let W = Math.max(dist(quad[0], quad[1]), dist(quad[3], quad[2]));
  let H = Math.max(dist(quad[0], quad[3]), dist(quad[1], quad[2]));
  const s = Math.min(1, maxSide / Math.max(W, H));
  W = Math.max(1, Math.round(W * s)); H = Math.max(1, Math.round(H * s));
  const h = homography([[0, 0], [W, 0], [W, H], [0, H]], quad);
  const sw = src.width, sh = src.height;
  const sd = src.getContext('2d').getImageData(0, 0, sw, sh).data;
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const octx = out.getContext('2d'), od = octx.createImageData(W, H), o = od.data;
  for (let v = 0; v < H; v++) {
    for (let u = 0; u < W; u++) {
      const den = h[6] * u + h[7] * v + 1;
      let x = (h[0] * u + h[1] * v + h[2]) / den, y = (h[3] * u + h[4] * v + h[5]) / den;
      if (x < 0) x = 0; if (y < 0) y = 0; if (x > sw - 1.001) x = sw - 1.001; if (y > sh - 1.001) y = sh - 1.001;
      const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
      const oi = (v * W + u) * 4;
      for (let c = 0; c < 3; c++) {
        o[oi + c] = (sd[i00 + c] * (1 - fx) + sd[i10 + c] * fx) * (1 - fy) + (sd[i01 + c] * (1 - fx) + sd[i11 + c] * fx) * fy;
      }
      o[oi + 3] = 255;
    }
  }
  octx.putImageData(od, 0, 0);
  return out;
}
function rotateCanvas(c, deg) {
  deg = ((deg % 360) + 360) % 360; if (!deg) return c;
  const o = document.createElement('canvas');
  o.width = deg % 180 ? c.height : c.width; o.height = deg % 180 ? c.width : c.height;
  const g = o.getContext('2d');
  g.translate(o.width / 2, o.height / 2); g.rotate(deg * Math.PI / 180); g.drawImage(c, -c.width / 2, -c.height / 2);
  return o;
}
function scaleCanvas(c, maxSide) {
  const s = Math.min(1, maxSide / Math.max(c.width, c.height)); if (s === 1) return c;
  const o = document.createElement('canvas'); o.width = Math.round(c.width * s); o.height = Math.round(c.height * s);
  const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height);
  return o;
}

/* ---------- Tự nhận viền tờ giấy ---------- */
function detectDocument(src) {
  const s = 360 / Math.max(src.width, src.height);
  const w = Math.max(8, Math.round(src.width * s)), h = Math.max(8, Math.round(src.height * s));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.filter = 'blur(2px)'; g.drawImage(src, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, N = w * h, gray = new Uint8Array(N), hist = new Uint32Array(256);
  for (let i = 0; i < N; i++) { const v = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000 | 0; gray[i] = v; hist[v]++; }
  // ngưỡng Otsu
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, t = 128;
  for (let i = 0; i < 256; i++) {
    wB += hist[i]; if (!wB) continue; const wF = N - wB; if (!wF) break;
    sumB += i * hist[i]; const mB = sumB / wB, mF = (sum - sumB) / wF, between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; t = i; }
  }
  const tryMask = bright => {
    const mask = new Uint8Array(N); for (let i = 0; i < N; i++) mask[i] = bright ? gray[i] > t : gray[i] <= t;
    // vùng liên thông lớn nhất
    const lab = new Int32Array(N).fill(-1), stack = new Int32Array(N);
    let bestLab = -1, bestSize = 0, cur = 0;
    for (let i = 0; i < N; i++) {
      if (!mask[i] || lab[i] !== -1) continue;
      let sp = 0, size = 0; stack[sp++] = i; lab[i] = cur;
      while (sp) {
        const k = stack[--sp]; size++;
        const x = k % w, y = (k / w) | 0;
        if (x > 0 && mask[k - 1] && lab[k - 1] === -1) { lab[k - 1] = cur; stack[sp++] = k - 1; }
        if (x < w - 1 && mask[k + 1] && lab[k + 1] === -1) { lab[k + 1] = cur; stack[sp++] = k + 1; }
        if (y > 0 && mask[k - w] && lab[k - w] === -1) { lab[k - w] = cur; stack[sp++] = k - w; }
        if (y < h - 1 && mask[k + w] && lab[k + w] === -1) { lab[k + w] = cur; stack[sp++] = k + w; }
      }
      if (size > bestSize) { bestSize = size; bestLab = cur; }
      cur++;
    }
    if (bestSize < N * 0.12 || bestSize > N * 0.96) return null;
    let tl = [0, 0, Infinity], tr = [0, 0, -Infinity], br = [0, 0, -Infinity], bl = [0, 0, Infinity];
    for (let i = 0; i < N; i++) {
      if (lab[i] !== bestLab) continue;
      const x = i % w, y = (i / w) | 0;
      if (x + y < tl[2]) tl = [x, y, x + y];
      if (x + y > br[2]) br = [x, y, x + y];
      if (x - y > tr[2]) tr = [x, y, x - y];
      if (x - y < bl[2]) bl = [x, y, x - y];
    }
    const q = [tl, tr, br, bl].map(p => [(p[0] + 0.5) / w, (p[1] + 0.5) / h]);
    const area = Math.abs(polyArea(q));
    if (area < 0.12 || area > 0.97) return null;
    return { q, size: bestSize };
  };
  const a = tryMask(true), b = tryMask(false);
  const r = a && b ? (a.size >= b.size ? a : b) : a || b;
  return r ? r.q : null;
}
function polyArea(q) { let s = 0; for (let i = 0; i < q.length; i++) { const [x1, y1] = q[i], [x2, y2] = q[(i + 1) % q.length]; s += x1 * y2 - x2 * y1; } return s / 2; }
const FULL_QUAD = () => [[0, 0], [1, 0], [1, 1], [0, 1]];
const isFull = q => !q || q.every((p, i) => Math.abs(p[0] - FULL_QUAD()[i][0]) < 0.002 && Math.abs(p[1] - FULL_QUAD()[i][1]) < 0.002);

/* ---------- Làm nét kiểu máy scan: xóa bóng, nền trắng, chữ đậm ---------- */
function enhanceScan(c, mode) {
  if (mode === 'color') return c;
  const w = c.width, h = c.height, g = c.getContext('2d');
  const img = g.getImageData(0, 0, w, h), p = img.data;
  if (mode === 'gray') {
    for (let i = 0; i < p.length; i += 4) { const v = p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114; p[i] = p[i + 1] = p[i + 2] = v; }
    g.putImageData(img, 0, 0); return c;
  }
  // ước lượng nền giấy (ánh sáng) bằng ảnh thu nhỏ + lọc max để bỏ chữ
  const bw = Math.max(8, Math.round(w / 28)), bh = Math.max(8, Math.round(h / 28));
  const sm = document.createElement('canvas'); sm.width = bw; sm.height = bh;
  const sg = sm.getContext('2d'); sg.imageSmoothingQuality = 'high'; sg.drawImage(c, 0, 0, bw, bh);
  let sd = sg.getImageData(0, 0, bw, bh);
  for (let it = 0; it < 2; it++) {
    const src = new Uint8ClampedArray(sd.data), dd = sd.data;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) for (let ch = 0; ch < 3; ch++) {
      let m = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = Math.min(bw - 1, Math.max(0, x + dx)), yy = Math.min(bh - 1, Math.max(0, y + dy));
        m = Math.max(m, src[(yy * bw + xx) * 4 + ch]);
      }
      dd[(y * bw + x) * 4 + ch] = m;
    }
  }
  sg.putImageData(sd, 0, 0);
  const bgc = document.createElement('canvas'); bgc.width = w; bgc.height = h;
  const bg2 = bgc.getContext('2d'); bg2.imageSmoothingQuality = 'high'; bg2.filter = 'blur(6px)'; bg2.drawImage(sm, 0, 0, w, h);
  const bg = bg2.getImageData(0, 0, w, h).data;
  for (let i = 0; i < p.length; i += 4) {
    if (mode === 'magic') {
      for (let ch = 0; ch < 3; ch++) {
        let v = p[i + ch] / Math.max(bg[i + ch], 1) * 255;
        v = (v - 25) * 255 / (235 - 25);
        p[i + ch] = v;
      }
      continue;
    }
    const L = p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114;
    const B = bg[i] * 0.299 + bg[i + 1] * 0.587 + bg[i + 2] * 0.114;
    let v = L / Math.max(B, 1) * 255;
    if (mode === 'bw') v = v > 185 ? 255 : 0;
    else { v = (v - 70) * 255 / (232 - 70); v = 255 * Math.pow(Math.min(Math.max(v, 0), 255) / 255, 1.25); }
    p[i] = p[i + 1] = p[i + 2] = v;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/* ---------- Ảnh: hỗ trợ cả HEIC của iPhone ---------- */
async function loadAnyImage(file) {
  try { return await loadImage(file); }
  catch (e) {
    if (!/\.(heic|heif)$/i.test(file.name) && !/heic|heif/i.test(file.type)) throw e;
    await loadScript('heic2any');
    const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
    return loadImage(Array.isArray(out) ? out[0] : out);
  }
}

/* ---------- Công cụ Scan ---------- */
const SCAN_QUALITY = { high: { max: 3300, q: 0.9 }, mid: { max: 2400, q: 0.82 }, low: { max: 1700, q: 0.7 } };

function scanProcess(pg, mode, maxSide) {
  let c = pg.base;
  if (!isFull(pg.quad)) c = warpQuad(pg.base, pg.quad.map(([x, y]) => [x * pg.base.width, y * pg.base.height]), maxSide);
  else c = scaleCanvas(c, maxSide);
  if (c === pg.base) { const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); c = k; }
  c = rotateCanvas(c, pg.rot);
  return enhanceScan(c, mode || 'color');
}
function scanThumb(pg, ctx) {
  const small = { base: pg.small, quad: pg.quad, rot: pg.rot };
  const c = scanProcess(small, ctx.opt('filter'), 520);
  const box = $('.scan-thumb', pg.el); box.innerHTML = ''; box.appendChild(c);
}
/* ---------- Kiểm tra trang chụp có lỗi không ---------- */
function scanIssues(base, quad) {
  const issues = [];
  if (!quad) issues.push({ k: 'edge', t: 'Không thấy rõ viền tờ giấy' });
  else if (Math.abs(polyArea(quad)) < 0.22) issues.push({ k: 'small', t: 'Tờ giấy quá nhỏ trong ảnh, hãy đưa máy lại gần' });
  // lấy phần tờ giấy đã nắn, thu nhỏ để đo
  const small = scaleCanvas(base, 1100);
  const c = quad ? warpQuad(small, quad.map(([x, y]) => [x * small.width, y * small.height]), 900) : scaleCanvas(small, 900);
  const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h); let sum = 0, sat = 0;
  for (let i = 0; i < w * h; i++) {
    const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2], v = r * 0.299 + gg * 0.587 + b * 0.114;
    g[i] = v; sum += v; if (r > 251 && gg > 251 && b > 251) sat++;
  }
  const mean = sum / (w * h);
  // độ nét: phương sai Laplacian
  let n = 0, m = 0, m2 = 0;
  for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) {
    const i = y * w + x, L = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w];
    n++; const dl = L - m; m += dl / n; m2 += dl * (L - m);
  }
  const sharp = m2 / Math.max(1, n);
  if (mean < 75) issues.push({ k: 'dark', t: 'Ảnh quá tối, hãy bật flash hoặc ra chỗ sáng' });
  if (sharp < SCAN_BLUR_LIMIT) issues.push({ k: 'blur', t: 'Ảnh bị mờ/rung, hãy giữ yên máy và chụp lại' });
  if (sat / (w * h) > 0.12 && mean > 150) issues.push({ k: 'glare', t: 'Bị lóa sáng, hãy nghiêng máy hoặc tắt flash' });
  return { issues, sharp: Math.round(sharp), mean: Math.round(mean) };
}
const SCAN_BLUR_LIMIT = 28;

function scanRefresh(ctx) {
  const pages = ctx.state.pages;
  $$('.scan-card').forEach(el => { const i = pages.findIndex(p => p.id === el.dataset.id); $('.org-num', el).textContent = i + 1; });
  const bad = pages.filter(p => p.issues?.length).length;
  $('#scanInfo').innerHTML = pages.length ? `<b>${pages.length} trang</b> · kéo thả để đổi thứ tự · bấm biểu tượng để cắt, chụp lại, xoay` + (bad ? ` · <span class="warn-txt">${bad} trang có thể bị lỗi, nên chụp lại</span>` : '') : '';
  $('#scanGrid').hidden = !pages.length;
  $('#scanSaveBar') && ($('#scanSaveBar').hidden = !pages.length);
  ctx.setReady(pages.length > 0);
}
function scanCard(pg, ctx) {
  const el = document.createElement('div');
  el.className = 'org-card scan-card'; el.dataset.id = pg.id;
  el.innerHTML = `<div class="scan-thumb org-thumb"></div><div class="scan-warn" hidden></div>
    <div class="org-ctl"><button type="button" title="Chỉnh vùng cắt" aria-label="Chỉnh vùng cắt" data-a="crop">${ICON('crop')}</button><button type="button" title="Chụp lại trang này" aria-label="Chụp lại trang này" data-a="retake">${ICON('camera')}</button><span class="org-num"></span>
    <button type="button" title="Xoay" aria-label="Xoay" data-a="rot">${ICON('rotate')}</button><button type="button" title="Xóa trang" aria-label="Xóa trang" data-a="del">${ICON('x')}</button></div>`;
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'rot') { pg.rot = (pg.rot + 90) % 360; scanThumb(pg, ctx); }
    if (a === 'del') { ctx.state.pages = ctx.state.pages.filter(p => p !== pg); el.remove(); scanRefresh(ctx); }
    if (a === 'crop') openCropper(pg, ctx);
    if (a === 'retake') openScanner(ctx, { replace: pg });
  });
  pg.el = el;
  return el;
}
function scanMarkCard(pg) {
  const w = $('.scan-warn', pg.el), bad = pg.issues?.length;
  pg.el.classList.toggle('bad', !!bad); w.hidden = !bad;
  w.innerHTML = bad ? ICON('alert') + '<span>' + esc(pg.issues.map(i => i.t).join(' · ')) + '</span>' : '';
}
/* Thêm một trang (hoặc thay trang cũ khi chụp lại) */
function scanAddPage(ctx, base, quad, { replace, issues } = {}) {
  const st = ctx.state;
  if (issues === undefined) issues = scanIssues(base, quad).issues;
  if (replace && st.pages.includes(replace)) {
    Object.assign(replace, { base, small: scaleCanvas(base, 900), quad, rot: 0, issues });
    scanThumb(replace, ctx); scanMarkCard(replace); scanRefresh(ctx); return replace;
  }
  const pg = { id: Math.random().toString(36).slice(2), base, small: scaleCanvas(base, 900), rot: 0, quad, issues };
  st.pages.push(pg); $('#scanGrid').appendChild(scanCard(pg, ctx)); scanThumb(pg, ctx); scanMarkCard(pg);
  scanRefresh(ctx); scanSortable(ctx);
  return pg;
}
async function scanSortable(ctx) {
  const st = ctx.state, grid = $('#scanGrid');
  await loadScript('sortable');
  if (!st.sortable) st.sortable = Sortable.create(grid, {
    animation: 160, ghostClass: 'org-ghost', filter: 'button', preventOnFilter: false, delay: 180, delayOnTouchOnly: true,
    onEnd: () => { const order = $$('.scan-card', grid).map(e => e.dataset.id); st.pages.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); scanRefresh(ctx); },
  });
}

/* ---------- Khung kéo 4 góc để khoanh vùng tờ giấy (dùng chung) ---------- */
function makeCropEditor(stage, base, quad) {
  stage.innerHTML = '<canvas></canvas><svg><polygon class="crop-poly"></polygon></svg><div class="crop-loupe" hidden><canvas></canvas></div>';
  const [cv, lcv] = $$('canvas', stage), svg = $('svg', stage), poly = $('polygon', stage), loupe = $('.crop-loupe', stage);
  const src = scaleCanvas(base, 1400);
  cv.width = src.width; cv.height = src.height; cv.getContext('2d').drawImage(src, 0, 0);
  svg.setAttribute('viewBox', `0 0 ${cv.width} ${cv.height}`);
  lcv.width = lcv.height = 120;
  let q = (quad || FULL_QUAD()).map(p => [...p]);
  const handles = q.map(() => { const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('class', 'crop-h'); svg.appendChild(c); return c; });
  const unit = () => cv.width / Math.max(1, svg.getBoundingClientRect().width); // 1px màn hình = ? px ảnh
  const draw = () => {
    const r = 13 * unit();
    poly.setAttribute('points', q.map(([x, y]) => `${x * cv.width},${y * cv.height}`).join(' '));
    poly.style.strokeWidth = 2.5 * unit();
    handles.forEach((h, i) => { h.setAttribute('r', r); h.style.strokeWidth = 3 * unit(); h.setAttribute('cx', q[i][0] * cv.width); h.setAttribute('cy', q[i][1] * cv.height); });
  };
  const showLoupe = (p, e) => {
    const b = stage.getBoundingClientRect(), g = lcv.getContext('2d'), z = 60 * unit() / 2.2;
    g.fillStyle = '#000'; g.fillRect(0, 0, 120, 120);
    g.drawImage(cv, p[0] * cv.width - z, p[1] * cv.height - z, z * 2, z * 2, 0, 0, 120, 120);
    g.strokeStyle = '#22c55e'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(60, 48); g.lineTo(60, 72); g.moveTo(48, 60); g.lineTo(72, 60); g.stroke();
    loupe.hidden = false;
    const left = e.clientX - b.left < b.width / 2;
    loupe.style.left = left ? 'auto' : '8px'; loupe.style.right = left ? '8px' : 'auto';
  };
  requestAnimationFrame(draw); window.addEventListener('resize', draw);
  let drag = -1;
  const pos = e => { const b = svg.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), Math.min(1, Math.max(0, (e.clientY - b.top) / b.height))]; };
  svg.addEventListener('pointerdown', e => {
    const p = pos(e); let bi = -1, bd = Infinity;
    q.forEach((c, i) => { const d = Math.hypot((c[0] - p[0]) * cv.width, (c[1] - p[1]) * cv.height); if (d < bd) { bd = d; bi = i; } });
    if (bd < 44 * unit()) { drag = bi; svg.setPointerCapture(e.pointerId); e.preventDefault(); showLoupe(q[bi], e); }
  });
  svg.addEventListener('pointermove', e => { if (drag < 0) return; q[drag] = pos(e); draw(); showLoupe(q[drag], e); });
  const up = () => { drag = -1; loupe.hidden = true; };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  return { get: () => q.map(p => [...p]), set: v => { q = (v || FULL_QUAD()).map(p => [...p]); draw(); }, redraw: draw, destroy: () => window.removeEventListener('resize', draw) };
}

function openCropper(pg, ctx) {
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.innerHTML = `<div class="modal-box"><b>Kéo 4 góc tròn vào đúng 4 góc tờ giấy</b>
    <div class="crop-stage"></div>
    <div class="actions"><button class="btn small" data-a="auto">${ICON('scan')}Tự nhận viền</button><button class="btn small" data-a="full">${ICON('full')}Lấy cả ảnh</button>
    <span style="flex:1"></span><button class="btn small" data-a="cancel">Hủy</button><button class="btn primary small" data-a="ok">Áp dụng</button></div></div>`;
  document.body.appendChild(modal);
  const ed = makeCropEditor($('.crop-stage', modal), pg.base, pg.quad);
  modal.addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'auto') { const d = detectDocument(pg.base); if (d) ed.set(d); else alert('Không tự nhận được viền. Hãy kéo 4 góc bằng tay.'); }
    if (a === 'full') ed.set(FULL_QUAD());
    if (a === 'ok') { pg.quad = ed.get(); pg.issues = scanIssues(pg.base, pg.quad).issues.filter(i => i.k !== 'edge'); scanThumb(pg, ctx); scanMarkCard(pg); scanRefresh(ctx); }
    if (a === 'ok' || a === 'cancel') { ed.destroy(); modal.remove(); }
  });
}

function scanCameraButton(ctx) {
  const wrap = document.createElement('div');
  wrap.className = 'scan-start';
  wrap.innerHTML = `<button class="btn primary big" type="button" id="camOpen">${ICON('camera')}Mở camera để scan</button>
    <span class="note">Hoặc chọn ảnh có sẵn. Không giới hạn số trang.</span>`;
  $('#extraTop').appendChild(wrap);
  $('#camOpen').onclick = () => openScanner(ctx);
}

function stamp() { const d = new Date(), z = x => String(x).padStart(2, '0'); return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`; }

TOOLS.unshift({
  id: 'scan', group: 'convert', icon: '📷', name: 'Scan tài liệu', hot: true, tag: 'Không giới hạn',
  desc: 'Chụp hoặc tải ảnh, tự cắt viền, nắn thẳng, làm nét. Xuất PDF, PDF tìm kiếm được, JPG, PNG, Word, văn bản.',
  accept: 'image/*,.heic,.heif', multiple: true, customList: true, minFiles: 0, runLabel: 'Lưu về máy',
  ui: `<div id="scanInfo" class="note"></div>
    <div id="scanGrid" class="org-grid" hidden></div>
    <div class="opt"><span class="lbl">Bộ lọc</span><div class="seg">
      <label><input type="radio" name="filter" value="magic" checked> Màu nét <small>(nền trắng, giữ màu)</small></label>
      <label><input type="radio" name="filter" value="doc"> Tài liệu <small>(xám, chữ đậm)</small></label>
      <label><input type="radio" name="filter" value="bw"> Đen trắng</label>
      <label><input type="radio" name="filter" value="gray"> Xám</label>
      <label><input type="radio" name="filter" value="color"> Ảnh gốc</label></div></div>
    <div class="opt"><label><input type="checkbox" id="autoCrop" checked> Tự động cắt viền và nắn thẳng tờ giấy khi thêm ảnh</label></div>
    <div class="opt"><span class="lbl">Xuất ra <small>(chọn bao nhiêu cũng được)</small></span><div class="seg">
      <label><input type="checkbox" id="fmtPdf" checked> PDF</label>
      <label><input type="checkbox" id="fmtPdfOcr"> PDF tìm kiếm, copy chữ được (OCR)</label>
      <label><input type="checkbox" id="fmtJpg"> Ảnh JPG</label>
      <label><input type="checkbox" id="fmtPng"> Ảnh PNG</label>
      <label><input type="checkbox" id="fmtDocx"> Word (.docx)</label>
      <label><input type="checkbox" id="fmtXlsx"> Excel (.xlsx) <small>(bảng, hóa đơn)</small></label>
      <label><input type="checkbox" id="fmtTxt"> Văn bản (.txt)</label>
      <label><input type="checkbox" id="fmtZip"> Gộp tất cả vào 1 file .zip</label></div></div>
    <div class="row">
      <div class="opt"><label for="paper">Khổ giấy PDF</label><select id="paper"><option value="a4">A4</option><option value="letter">Letter</option><option value="fit">Đúng kích thước ảnh</option></select></div>
      <div class="opt"><label for="quality">Chất lượng</label><select id="quality"><option value="high">Cao (300 dpi)</option><option value="mid" selected>Vừa (200 dpi)</option><option value="low">Nhẹ (150 dpi, file nhỏ)</option></select></div>
      <div class="opt"><label for="lang">Ngôn ngữ (cho OCR, Word, văn bản)</label><select id="lang"><option value="vie+eng">Việt + Anh</option><option value="kor+eng">Hàn + Anh</option><option value="vie+kor+eng">Việt + Hàn + Anh</option><option value="eng">Anh</option><option value="jpn+eng">Nhật + Anh</option><option value="chi_sim+eng">Trung + Anh</option></select></div>
      <div class="opt"><label for="fname">Tên file</label><input type="text" id="fname" placeholder="DunScan-ngày-giờ"></div>
    </div>`,
  setup(ctx) {
    ctx.state.pages = []; ctx.state.seen = new WeakSet();
    scanCameraButton(ctx);
    let t;
    $$('input[name=filter]').forEach(r => r.addEventListener('change', () => { clearTimeout(t); t = setTimeout(() => ctx.state.pages.forEach(p => scanThumb(p, ctx)), 50); }));
    scanRefresh(ctx);
  },
  async onFiles(files, ctx) {
    const st = ctx.state;
    const fresh = files.filter(f => !st.seen.has(f));
    for (const [i, f] of fresh.entries()) {
      st.seen.add(f);
      ctx.progress((i + 0.5) / fresh.length, `Đang xử lý ảnh ${i + 1}/${fresh.length}…`);
      const base = imageToCanvas(await loadAnyImage(f), 4000);
      const quad = $('#autoCrop').checked ? detectDocument(base) : null;
      // ảnh chọn từ máy: chỉ cảnh báo mờ/tối/lóa (ảnh có thể là ảnh chụp màn hình, không có viền giấy)
      scanAddPage(ctx, base, quad, { issues: scanIssues(base, quad).issues.filter(x => x.k !== 'edge' && x.k !== 'small') });
      await sleep(0);
    }
    ctx.progress(1, fresh.length ? `Đã thêm ${fresh.length} trang.` : '');
    scanRefresh(ctx);
  },
  async run(files, ctx) {
    const pages = ctx.state.pages;
    if (!pages.length) throw new Error('Chưa có trang nào. Hãy chụp hoặc chọn ảnh.');
    const want = { pdf: $('#fmtPdf').checked, ocr: $('#fmtPdfOcr').checked, jpg: $('#fmtJpg').checked, png: $('#fmtPng').checked, docx: $('#fmtDocx').checked, xlsx: $('#fmtXlsx').checked, txt: $('#fmtTxt').checked, zip: $('#fmtZip').checked };
    if (!['pdf', 'ocr', 'jpg', 'png', 'docx', 'xlsx', 'txt'].some(k => want[k])) throw new Error('Hãy chọn ít nhất một định dạng để xuất.');
    const Q = SCAN_QUALITY[ctx.opt('quality')], paper = ctx.opt('paper');
    const name = (ctx.opt('fname').trim() || 'DunScan-' + stamp()).replace(/[\\/:*?"<>|]/g, '-');
    const canvases = [];
    for (const [i, pg] of pages.entries()) {
      ctx.progress(i / pages.length * 0.3, `Đang làm nét trang ${i + 1}/${pages.length}…`);
      await sleep(0);
      canvases.push(scanProcess(pg, ctx.opt('filter'), Q.max));
    }
    const out = [];
    if (want.pdf) { ctx.progress(0.32, 'Đang tạo PDF…'); out.push({ blob: await canvasesToPdf(canvases, { pageSize: paper, quality: Q.q }), name: name + '.pdf' }); }
    if (want.ocr || want.docx || want.xlsx || want.txt) {
      const r = await ocrCanvases(canvases, ctx.opt('lang'), ctx, { paper, quality: Q.q });
      if (want.ocr) out.push({ blob: r.pdf, name: name + (want.pdf ? '-ocr' : '') + '.pdf', note: 'tìm kiếm, copy chữ được' });
      if (want.docx) {
        const pagesLines = r.pagesText.map(t => t.split('\n').filter(s => s.trim()).map(text => ({ text, size: 12, gap: 0 })));
        out.push({ blob: await linesToDocx(pagesLines, name), name: name + '.docx' });
      }
      if (want.xlsx) {
        ctx.progress(0.97, 'Đang chia cột cho Excel…');
        await loadScript('xlsx');
        const rp = await pdfToRowPages(r.pdf);
        out.push({ blob: sheetsToXlsx(rp.map((rows, i) => ({ name: `Trang ${i + 1}`, rows }))), name: name + '.xlsx' });
      }
      if (want.txt) out.push({ blob: r.txt, name: name + '.txt' });
      ctx.showText(r.text);
    }
    const imgs = [];
    for (const [fmt, type] of [['jpg', 'image/jpeg'], ['png', 'image/png']]) {
      if (!want[fmt]) continue;
      for (const [i, c] of canvases.entries()) imgs.push({ blob: await canvasToBlob(c, type, Q.q), name: canvases.length > 1 ? `${name}-trang-${i + 1}.${fmt}` : `${name}.${fmt}` });
    }
    const all = [...out, ...imgs];
    if (want.zip && all.length > 1) return [await zipResults(all, name + '.zip'), ...(all.length <= 12 ? all : [])];
    if (imgs.length > 1) out.push(await zipResults(imgs, name + '-anh.zip'));
    if (imgs.length <= 12) out.push(...imgs);
    return out;
  },
});

/* Thứ tự hiển thị trên trang chủ */
const TOOL_ORDER = ['scan', 'word-to-pdf', 'pdf-to-word', 'hwp', 'excel-to-pdf', 'pdf-to-excel', 'ppt-to-pdf', 'pdf-to-ppt', 'ocr', 'img-to-pdf', 'pdf-to-img',
  'organize', 'merge', 'split', 'extract', 'delete', 'rotate', 'edit', 'sign', 'watermark', 'page-numbers', 'protect', 'unlock', 'translate', 'summarize', 'compress'];
TOOLS.sort((a, b) => (TOOL_ORDER.indexOf(a.id) + 1 || 99) - (TOOL_ORDER.indexOf(b.id) + 1 || 99));
