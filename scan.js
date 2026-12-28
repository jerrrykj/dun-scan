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
  // gần khổ A4 (±7%) thì nắn đúng tỉ lệ A4 cho trang ra vuông vức
  const A4 = Math.SQRT2, ar = Math.max(W, H) / Math.min(W, H);
  if (Math.abs(ar / A4 - 1) < 0.07) { if (H >= W) H = W * A4; else W = H * A4; }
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

/* ---------- Tự nhận viền tờ giấy ----------
   Cách chính: tìm 4 đường thẳng mạnh (Hough) rồi chọn tổ hợp mà bên trong sáng hơn bên ngoài
   dọc theo cả 4 cạnh, nên vân gỗ, ghế trắng hay đồ vật sát mép không kéo lệch khung.
   Không tìm được thì quay về cách cũ (vùng sáng lớn nhất). */
function detectDocument(src, { refine = true } = {}) {
  let q = null;
  try { q = detectDocumentLines(src); if (q && refine) q = refineQuad(src, q); } catch {}
  if (!q) q = detectDocumentBlob(src);
  return q ? padQuad(q, 0.015) : q;
}
/* Nới khung ra ngoài một chút: lấy dư nền (bước dọn mép xử lý được) còn hơn cắt hụt vào nội dung sát mép giấy
   (góc giấy cong, viền khung bảng nằm sát mép tờ). */
function padQuad(q, f) {
  const cx = q.reduce((a, p) => a + p[0], 0) / 4, cy = q.reduce((a, p) => a + p[1], 0) / 4;
  return q.map(([x, y]) => {
    const dx = x - cx, dy = y - cy, L = Math.hypot(dx, dy) || 1;
    return [Math.min(1, Math.max(0, x + dx / L * f)), Math.min(1, Math.max(0, y + dy / L * f))];
  });
}

/* Dò lại từng cạnh ở ảnh lớn: tìm chỗ chuyển sáng→tối rõ nhất quanh cạnh rồi khớp lại đường thẳng */
function refineQuad(src, q) {
  try {
    const S = 1400, s = Math.min(1, S / Math.max(src.width, src.height));
    const w = Math.round(src.width * s), h = Math.round(src.height * s);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.filter = 'blur(1px)'; g.drawImage(src, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    const L = (x, y) => { x = Math.min(w - 1, Math.max(0, Math.round(x))); y = Math.min(h - 1, Math.max(0, Math.round(y))); const i = (y * w + x) * 4; return d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; };
    const P = q.map(([x, y]) => [x * w, y * h]);
    const cx = P.reduce((a, p) => a + p[0], 0) / 4, cy = P.reduce((a, p) => a + p[1], 0) / 4;
    const R = Math.max(8, Math.round(Math.max(w, h) * 0.025));
    const fitted = [];
    for (let k = 0; k < 4; k++) {
      const a = P[k], b = P[(k + 1) % 4], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
      if ((cx - (a[0] + b[0]) / 2) * nx + (cy - (a[1] + b[1]) / 2) * ny < 0) { nx = -nx; ny = -ny; }
      const pts = [];
      for (let i = 1; i < 48; i++) {
        const u = 0.08 + 0.84 * i / 48, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u;
        let bestT = 0, bestV = 10;
        for (let t = -R; t <= R; t++) {
          const px = x + nx * t, py = y + ny * t;
          const v = L(px + nx * 2.5, py + ny * 2.5) - L(px - nx * 2.5, py - ny * 2.5);
          if (v > bestV) { bestV = v; bestT = t; }
        }
        if (bestV > 10) pts.push([x + nx * bestT, y + ny * bestT]);
      }
      if (pts.length < 10) { fitted.push(null); continue; }
      // khớp đường thẳng tổng bình phương nhỏ nhất (chuẩn hóa), bỏ điểm lệch rồi khớp lại
      const fit = arr => {
        const mx = arr.reduce((s1, p) => s1 + p[0], 0) / arr.length, my = arr.reduce((s1, p) => s1 + p[1], 0) / arr.length;
        let sxx = 0, syy = 0, sxy = 0; for (const [x, y] of arr) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
        const th = 0.5 * Math.atan2(2 * sxy, sxx - syy); return { mx, my, dx: Math.cos(th), dy: Math.sin(th) };
      };
      let ln = fit(pts);
      const dev = p => Math.abs((p[0] - ln.mx) * -ln.dy + (p[1] - ln.my) * ln.dx);
      const keep = pts.filter(p => dev(p) < 2.5); if (keep.length >= 8) ln = fit(keep);
      // giấy cong/vểnh: đẩy cạnh ra ngoài để ôm hết phần giấy (bỏ 12% điểm lệch nhất)
      let ix = -ln.dy, iy = ln.dx; if ((cx - ln.mx) * ix + (cy - ln.my) * iy < 0) { ix = -ix; iy = -iy; }
      const sd = pts.map(p => (p[0] - ln.mx) * ix + (p[1] - ln.my) * iy).sort((u, v) => u - v);
      const out = Math.max(-R, Math.min(0, sd[Math.floor(sd.length * 0.12)]));
      ln.mx += ix * out; ln.my += iy * out;
      fitted.push(ln);
    }
    const X = (l1, l2) => {
      const det = l1.dx * l2.dy - l1.dy * l2.dx; if (Math.abs(det) < 1e-6) return null;
      const t = ((l2.mx - l1.mx) * l2.dy - (l2.my - l1.my) * l2.dx) / det; return [l1.mx + l1.dx * t, l1.my + l1.dy * t];
    };
    const out = P.map((p, k) => {
      const l1 = fitted[(k + 3) % 4], l2 = fitted[k]; // góc k nằm giữa cạnh (k-1) và cạnh k
      if (!l1 || !l2) return p;
      const r = X(l1, l2);
      return r && Math.hypot(r[0] - p[0], r[1] - p[1]) < R * 2.5 ? r : p;
    });
    return out.map(([x, y]) => [Math.min(1, Math.max(0, x / w)), Math.min(1, Math.max(0, y / h))]);
  } catch { return q; }
}

function detectDocumentLines(src) {
  const S = 420, s = S / Math.max(src.width, src.height);
  const w = Math.max(16, Math.round(src.width * s)), h = Math.max(16, Math.round(src.height * s)), N = w * h;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.filter = 'blur(1.5px)'; g.drawImage(src, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, gray = new Float32Array(N);
  for (let i = 0; i < N; i++) gray[i] = d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114;
  const gx = new Float32Array(N), gy = new Float32Array(N), mag = new Float32Array(N);
  let msum = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const a = gray[i - w - 1], b = gray[i - w], cc = gray[i - w + 1], dd = gray[i - 1], f = gray[i + 1], gg = gray[i + w - 1], hh = gray[i + w], ii = gray[i + w + 1];
    const X = (cc + 2 * f + ii) - (a + 2 * dd + gg), Y = (gg + 2 * hh + ii) - (a + 2 * b + cc);
    gx[i] = X; gy[i] = Y; mag[i] = Math.hypot(X, Y); msum += mag[i];
  }
  // ngưỡng cạnh: lấy khoảng 9% điểm mạnh nhất
  const sorted = Float32Array.from(mag).sort(), thr = Math.max(sorted[Math.floor(N * 0.91)], 24);
  const NT = 180, diag = Math.ceil(Math.hypot(w, h)), NR = diag * 2 + 1, acc = new Float32Array(NT * NR);
  const cosT = new Float32Array(NT), sinT = new Float32Array(NT);
  for (let t = 0; t < NT; t++) { cosT[t] = Math.cos(t * Math.PI / NT); sinT[t] = Math.sin(t * Math.PI / NT); }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (mag[i] < thr) continue;
    let phi = Math.round(Math.atan2(gy[i], gx[i]) * 180 / Math.PI); phi = ((phi % 180) + 180) % 180;
    for (let k = -4; k <= 4; k++) {
      const t = (phi + k + NT) % NT, r = Math.round(x * cosT[t] + y * sinT[t]) + diag;
      acc[t * NR + r] += 1;
    }
  }
  // các đỉnh mạnh nhất, khử trùng lặp
  const peaks = [];
  for (let t = 0; t < NT; t++) for (let r = 0; r < NR; r++) {
    const v = acc[t * NR + r]; if (v < Math.min(w, h) * 0.12) continue;
    let isMax = true;
    for (let dt = -3; dt <= 3 && isMax; dt++) for (let dr = -4; dr <= 4; dr++) {
      if (!dt && !dr) continue;
      const tt = (t + dt + NT) % NT, rr = r + dr * 1; if (rr < 0 || rr >= NR) continue;
      if (acc[tt * NR + rr] > v) { isMax = false; break; }
    }
    if (isMax) peaks.push({ t, r: r - diag, v });
  }
  peaks.sort((a, b) => b.v - a.v);
  const lines = [];
  for (const p of peaks) {
    if (lines.some(l => Math.abs(l.r - p.r) < 10 && Math.min(Math.abs(l.t - p.t), NT - Math.abs(l.t - p.t)) < 6)) continue;
    lines.push(p); if (lines.length >= 40) break;
  }
  // đường "ngang" (pháp tuyến gần dọc) và "dọc"
  const H = lines.filter(l => l.t > 45 && l.t < 135).slice(0, 10), V = lines.filter(l => l.t <= 45 || l.t >= 135).slice(0, 10);
  // giấy tràn ra ngoài khung ảnh: cho phép lấy mép ảnh làm cạnh
  H.push({ t: 90, r: 0, v: 0 }, { t: 90, r: h - 1, v: 0 }); V.push({ t: 0, r: 0, v: 0 }, { t: 0, r: w - 1, v: 0 });
  if (H.length < 2 || V.length < 2) return null;
  const inter = (a, b) => {
    const t1 = a.t * Math.PI / NT, t2 = b.t * Math.PI / NT, det = Math.cos(t1) * Math.sin(t2) - Math.sin(t1) * Math.cos(t2);
    if (Math.abs(det) < 1e-6) return null;
    return [(a.r * Math.sin(t2) - b.r * Math.sin(t1)) / det, (b.r * Math.cos(t1) - a.r * Math.cos(t2)) / det];
  };
  const at = (x, y) => { x = Math.min(w - 1, Math.max(0, Math.round(x))); y = Math.min(h - 1, Math.max(0, Math.round(y))); return gray[y * w + x]; };
  // độ "giống mép giấy" của một cạnh: bên trong sáng hơn bên ngoài, gradient mạnh
  const farD = Math.max(10, Math.round(Math.max(w, h) * 0.045));
  const sideScore = (p, q, cx, cy) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 10) return 0;
    let nx = -(q[1] - p[1]) / len, ny = (q[0] - p[0]) / len;
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    if ((cx - mx) * nx + (cy - my) * ny < 0) { nx = -nx; ny = -ny; } // n hướng vào trong
    const n = Math.max(12, Math.round(len / 4)); let good = 0;
    for (let k = 1; k < n; k++) {
      const u = k / n, x = p[0] + (q[0] - p[0]) * u, y = p[1] + (q[1] - p[1]) * u;
      const ins = at(x + nx * 4, y + ny * 4), out = at(x - nx * 4, y - ny * 4);
      const xi = Math.round(x), yi = Math.round(y);
      const onImg = xi > 1 && yi > 1 && xi < w - 2 && yi < h - 2;
      let gm = 0;
      if (onImg) for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) gm = Math.max(gm, mag[(yi + oy) * w + xi + ox]);
      // xa hơn ra ngoài mà lại sáng như giấy => chỉ là vạch/dải in trên giấy, không phải mép
      const far = at(x - nx * farD, y - ny * farD), farIn = (x - nx * farD) >= 0 && (y - ny * farD) >= 0 && (x - nx * farD) < w && (y - ny * farD) < h;
      const printed = farIn && far > ins - 14 && far > out + 25;
      if ((ins - out > 12 && gm > thr * 0.6 && !printed) || (!onImg && ins > 140)) good++;
    }
    return good / (n - 1);
  };
  let best = null;
  for (let a = 0; a < H.length; a++) for (let b = a + 1; b < H.length; b++) {
    const [top, bot] = H[a].r * Math.sin(H[a].t * Math.PI / NT) < H[b].r * Math.sin(H[b].t * Math.PI / NT) ? [H[a], H[b]] : [H[b], H[a]];
    for (let e = 0; e < V.length; e++) for (let f = e + 1; f < V.length; f++) {
      const xe = inter(V[e], H[a]), xf = inter(V[f], H[a]); if (!xe || !xf) continue;
      const [lft, rgt] = xe[0] < xf[0] ? [V[e], V[f]] : [V[f], V[e]];
      const q = [inter(lft, top), inter(rgt, top), inter(rgt, bot), inter(lft, bot)];
      if (q.some(p => !p || p[0] < -w * 0.04 || p[1] < -h * 0.04 || p[0] > w * 1.04 || p[1] > h * 1.04)) continue;
      const area = Math.abs(polyArea(q)) / N; if (area < 0.15 || area > 0.985) continue;
      // lồi và góc không quá méo
      let convex = true, sign = 0;
      for (let k = 0; k < 4; k++) {
        const p0 = q[k], p1 = q[(k + 1) % 4], p2 = q[(k + 2) % 4];
        const cr = (p1[0] - p0[0]) * (p2[1] - p1[1]) - (p1[1] - p0[1]) * (p2[0] - p1[0]);
        if (sign && Math.sign(cr) !== sign) convex = false; sign = Math.sign(cr);
        const v1 = [p0[0] - p1[0], p0[1] - p1[1]], v2 = [p2[0] - p1[0], p2[1] - p1[1]];
        const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2));
        if (Math.abs(cos) > 0.66) convex = false; // góc trong khoảng 48°–132° (chụp nghiêng)
      }
      if (!convex) continue;
      const cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
      const sc = [0, 1, 2, 3].map(k => sideScore(q[k], q[(k + 1) % 4], cx, cy));
      const minS = Math.min(...sc), avg = sc.reduce((x, y) => x + y) / 4;
      if (minS < 0.3) continue;
      const score = avg * (0.6 + 0.4 * minS) * Math.pow(area, 0.35);
      if (!best || score > best.score) best = { q, score, avg };
    }
  }
  if (!best || best.avg < 0.5) return null;
  return best.q.map(([x, y]) => [Math.min(1, Math.max(0, x / w)), Math.min(1, Math.max(0, y / h))]);
}

function detectDocumentBlob(src) {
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
  const w = c.width, h = c.height, g = c.getContext('2d', { willReadFrequently: true });
  const img = g.getImageData(0, 0, w, h), p = img.data;
  if (mode === 'gray') {
    for (let i = 0; i < p.length; i += 4) { const v = p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114; p[i] = p[i + 1] = p[i + 2] = v; }
    g.putImageData(img, 0, 0); return c;
  }
  const light = paperLight(c), bg = light.data;
  sharpenShadowEdges(p, bg, w, h, light.tint, light.fillPx);
  const erase = scanEraseOn() ? findIntruders(c, light.tint) : null;
  if (mode === 'magic') {
    // nền giấy → trắng tinh, chữ đậm lên, giữ màu (con dấu đỏ, dải màu)
    const lut = new Uint8ClampedArray(512), lutE = new Uint8ClampedArray(512);
    for (let k = 0; k < 512; k++) { const x = k / 400; lutE[k] = Math.pow(Math.min(1, Math.max(0, (x - 0.30) / (0.86 - 0.30))), 1.5) * 255; }
    for (let k = 0; k < 512; k++) {
      const x = k / 400;                                  // tỉ lệ so với nền (0…1.28)
      let v = (x - 0.30) / (0.93 - 0.30);                  // điểm đen / điểm trắng (0.93: ô tô xám nhạt vẫn còn xám)
      v = Math.min(1, Math.max(0, v));
      v = Math.pow(v, 1.5);                                // kéo nét chữ đậm hơn
      lut[k] = v * 255;
    }
    // nét mảnh, nhạt (đường kẻ bảng chụp từ xa): làm đậm theo độ chênh với vùng lân cận trước khi chỉnh tông
    const N = w * h, R = new Float32Array(N), Rb = new Float32Array(N), tmp = new Float32Array(N);
    for (let j = 0; j < N; j++) { const i = j * 4; R[j] = (p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114) / Math.max(24, bg[i] * 0.299 + bg[i + 1] * 0.587 + bg[i + 2] * 0.114); }
    // phép đóng (giãn sáng rồi co lại): xóa nét tối mảnh nhưng giữ nguyên bậc sáng–tối (mép bóng) → chỉ nét mảnh được làm đậm
    const rb = Math.max(2, Math.round(Math.min(w, h) / 450));
    const filt = (src, dst, isMax, horiz) => {
      for (let a0 = 0; a0 < (horiz ? h : w); a0++) for (let b0 = 0; b0 < (horiz ? w : h); b0++) {
        let m = isMax ? -1e9 : 1e9;
        for (let k = Math.max(0, b0 - rb); k <= Math.min((horiz ? w : h) - 1, b0 + rb); k++) {
          const v = src[horiz ? a0 * w + k : k * w + a0]; if (isMax ? v > m : v < m) m = v;
        }
        dst[horiz ? a0 * w + b0 : b0 * w + a0] = m;
      }
    };
    filt(R, tmp, true, true); filt(tmp, Rb, true, false); filt(Rb, tmp, false, true); filt(tmp, Rb, false, false);
    for (let j = 0, i = 0; j < N; j++, i += 4) {
      const dk = Rb[j] - R[j];                                 // > 0: nét tối mảnh (chữ, đường kẻ)
      const f = dk > 0.015 ? Math.max(0.2, (R[j] - dk * 1.4) / Math.max(0.05, R[j])) : 1;
      const LU = light.fillPx[j] === 2 ? lutE : lut;
      for (let ch = 0; ch < 3; ch++) {
        const r = p[i + ch] / Math.max(bg[i + ch], 24) * f;
        p[i + ch] = LU[Math.min(511, (r * 400) | 0)];
      }
    }
    if (erase) whiteOut(p, erase);
    g.putImageData(img, 0, 0);
    return sharpenCanvas(c, 0.8);
  }
  for (let i = 0; i < p.length; i += 4) {
    const Lp = p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114;
    const B = bg[i] * 0.299 + bg[i + 1] * 0.587 + bg[i + 2] * 0.114;
    let v = Lp / Math.max(B, 24) * 255;
    if (mode === 'bw') v = v > 190 ? 255 : 0;
    else { v = (v - 80) * 255 / (238 - 80); v = 255 * Math.pow(Math.min(Math.max(v, 0), 255) / 255, 1.5); }
    p[i] = p[i + 1] = p[i + 2] = v;
  }
  if (erase) whiteOut(p, erase);
  g.putImageData(img, 0, 0);
  return mode === 'bw' ? c : sharpenCanvas(c, 0.6);
}
/* Ranh giới bóng gắt: bản đồ ánh sáng theo ô bị nhòe nên sát ranh giới còn vệt xám.
   Lấy độ sáng lớn nhất trong một vùng nhỏ quanh mỗi điểm (chữ mảnh bị bỏ qua); nếu điểm đó là giấy
   không màu, tối hơn hẳn ước lượng nhưng không quá tối (bóng, không phải mảng đen) thì hạ ước lượng xuống theo. */
function sharpenShadowEdges(p, bg, w, h, tint, keep) {
  const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2), N = hw * hh, L = new Float32Array(N);
  for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) {
    const i = ((y * 2) * w + x * 2) * 4; L[y * hw + x] = p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114;
  }
  const r = Math.max(3, Math.round(Math.max(w, h) / 420)), T = new Float32Array(N), M = new Float32Array(N);
  for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) { let m = 0; for (let k = Math.max(0, x - r); k <= Math.min(hw - 1, x + r); k++) if (L[y * hw + k] > m) m = L[y * hw + k]; T[y * hw + x] = m; }
  for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) { let m = 0; for (let k = Math.max(0, y - r); k <= Math.min(hh - 1, y + r); k++) if (T[k * hw + x] > m) m = T[k * hw + x]; M[y * hw + x] = m; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (keep && keep[y * w + x] === 1) continue;
    const i = (y * w + x) * 4, lm = M[(y >> 1) * hw + (x >> 1)];
    const B = bg[i] * 0.299 + bg[i + 1] * 0.587 + bg[i + 2] * 0.114; if (lm >= B * 0.97 || lm < B * 0.42) continue;
    const l = Math.max(1, p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114);
    if (l > lm * 0.75) { const dev = Math.abs(p[i] / l - tint[0]) + Math.abs(p[i + 1] / l - tint[1]) + Math.abs(p[i + 2] / l - tint[2]); if (dev > 0.13) continue; }
    const f = lm / B; bg[i] *= f; bg[i + 1] *= f; bg[i + 2] *= f;
  }
}
function whiteOut(p, mask) {
  for (let j = 0; j < mask.length; j++) if (mask[j]) { const a = mask[j] / 255, i = j * 4; p[i] += (255 - p[i]) * a; p[i + 1] += (255 - p[i + 1]) * a; p[i + 2] += (255 - p[i + 2]) * a; }
}
function scanEraseOn() { const el = document.getElementById('eraseHands'); return el ? el.checked : true; }

/* Ước lượng ánh sáng trên giấy (để xóa bóng, kể cả bóng gắt của tay, điện thoại).
   Chia trang thành ô nhỏ; mỗi ô lấy độ sáng của phần giấy (bách phân vị 90, nên chữ bị bỏ qua).
   Ô có màu lạ (con dấu, dải màu, tay) hoặc quá tối thì không tin, lấy theo ô giấy bên cạnh.
   Màu giấy lấy chung cho cả trang. Trả về { data: RGBA cùng cỡ ảnh, tint, P }. */
function paperLight(c) {
  const w = c.width, h = c.height, src = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const cs = Math.max(6, Math.round(Math.max(w, h) / 96)), gw = Math.ceil(w / cs), gh = Math.ceil(h / cs), n = gw * gh;
  const st = Math.max(1, Math.floor(cs / 10));
  const CL = new Float32Array(n), CR = new Float32Array(n), CG = new Float32Array(n), CB = new Float32Array(n);
  const buf = [];
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    buf.length = 0;
    const x1 = Math.min(w, (gx + 1) * cs), y1 = Math.min(h, (gy + 1) * cs);
    for (let y = gy * cs; y < y1; y += st) for (let x = gx * cs; x < x1; x += st) {
      const i = (y * w + x) * 4; buf.push(src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114, i);
    }
    const m = buf.length / 2, ls = []; for (let k = 0; k < m; k++) ls.push(buf[k * 2]);
    ls.sort((u, v) => u - v); const p90 = ls[Math.floor(m * 0.94)] || 0, p75 = ls[Math.floor(m * 0.75)] || 0;
    let r = 0, g = 0, bb = 0, cnt = 0;
    for (let k = 0; k < m; k++) if (buf[k * 2] >= p75) { const i = buf[k * 2 + 1]; r += src[i]; g += src[i + 1]; bb += src[i + 2]; cnt++; }
    const j = gy * gw + gx; CL[j] = p90; CR[j] = r / cnt; CG[j] = g / cnt; CB[j] = bb / cnt;
  }
  // màu giấy chung và độ sáng giấy chung
  const sortedL = Float32Array.from(CL).sort(), P = sortedL[Math.floor(n * 0.8)] || 255, cut = sortedL[Math.floor(n * 0.7)] || 0;
  let tr = 0, tg = 0, tb = 0, tl = 0;
  for (let i = 0; i < n; i++) if (CL[i] >= cut) { const l = CR[i] * 0.299 + CG[i] * 0.587 + CB[i] * 0.114; tr += CR[i]; tg += CG[i]; tb += CB[i]; tl += l; }
  const tint = tl ? [tr / tl, tg / tl, tb / tl] : [1, 1, 1];
  // ô đáng tin: màu giống giấy, không quá tối
  const L = new Float32Array(n), ok = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const l = Math.max(1, CR[i] * 0.299 + CG[i] * 0.587 + CB[i] * 0.114);
    const dev = Math.abs(CR[i] / l - tint[0]) + Math.abs(CG[i] / l - tint[1]) + Math.abs(CB[i] / l - tint[2]);
    if (CL[i] >= P * 0.3 && dev < 0.13) { ok[i] = 1; L[i] = CL[i]; }
  }
  // Ô tô xám in sẵn (ô tiêu đề bảng, mảng nền xám): tối hơn giấy xung quanh nhưng chỉ là mảng nhỏ.
  // Bóng tay/điện thoại thì lớn. Mảng tối nằm trong trang (< 8%, hoặc < 1% nếu chạm mép) → không coi là ánh sáng, giữ nguyên tông xám.
  const fill = new Uint8Array(n);
  {
    const R = 6, E = new Float32Array(n), win = [];
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      win.length = 0;
      for (let yy = Math.max(0, y - R); yy <= Math.min(gh - 1, y + R); yy++) for (let xx = Math.max(0, x - R); xx <= Math.min(gw - 1, x + R); xx++) { const k = yy * gw + xx; if (ok[k]) win.push(L[k]); }
      if (win.length < 8) { E[y * gw + x] = 0; continue; }
      win.sort((u, v) => u - v); E[y * gw + x] = win[Math.floor(win.length * 0.8)];
    }
    const drop = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (ok[i] && E[i] && L[i] < E[i] * 0.955) drop[i] = 1;
    const seen = new Uint8Array(n), st2 = [], comp = [];
    for (let i0 = 0; i0 < n; i0++) {
      if (!drop[i0] || seen[i0]) continue;
      comp.length = 0; st2.push(i0); seen[i0] = 1; let edge = false;
      while (st2.length) {
        const i = st2.pop(); comp.push(i); const x = i % gw, y = (i - x) / gw;
        if (x === 0 || y === 0 || x === gw - 1 || y === gh - 1) edge = true;
        for (const k of [x > 0 ? i - 1 : -1, x < gw - 1 ? i + 1 : -1, y > 0 ? i - gw : -1, y < gh - 1 ? i + gw : -1]) if (k >= 0 && drop[k] && !seen[k]) { seen[k] = 1; st2.push(k); }
      }
      // bóng thường đổ từ ngoài trang vào (chạm mép); mảng xám nằm gọn bên trong là ô tô in sẵn.
      // Ô tô xám phải có giấy sáng bao quanh; rìa của một vùng bóng lớn thì một phía là bóng tối hơn → không phải ô xám.
      if (comp.length >= n * (edge ? 0.01 : 0.08)) continue;
      let mx = 0; for (const i of comp) if (L[i] > mx) mx = L[i];
      let nb = 0, bright = 0;
      for (const i of comp) {
        const x = i % gw, y = (i - x) / gw;
        for (const k of [x > 0 ? i - 1 : -1, x < gw - 1 ? i + 1 : -1, y > 0 ? i - gw : -1, y < gh - 1 ? i + gw : -1]) {
          if (k < 0 || seen[k] && drop[k]) continue; nb++; if (ok[k] && L[k] >= mx * 1.01) bright++;
        }
      }
      if (nb && bright >= nb * 0.75) for (const i of comp) { fill[i] = 1; ok[i] = 0; }
    }
  }
  // lấp ô không tin bằng trung bình các ô tin cậy xung quanh
  let left = n - ok.reduce((x, y) => x + y, 0);
  if (left === n) { L.fill(P); left = 0; }
  for (let it = 0; it < 200 && left; it++) {
    const add = [];
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const i = y * gw + x; if (ok[i]) continue;
      let sm = 0, c2 = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
        const k = yy * gw + xx; if (ok[k]) { sm += L[k]; c2++; }
      }
      if (c2) add.push(i, sm / c2);
    }
    for (let k = 0; k < add.length; k += 2) { L[add[k]] = add[k + 1]; ok[add[k]] = 1; left--; }
    if (!add.length) break;
  }
  // làm mịn nhẹ (trung vị 3×3) để bỏ ô lẻ
  const M = new Float32Array(n), win = [];
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    win.length = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = Math.min(gw - 1, Math.max(0, x + dx)), yy = Math.min(gh - 1, Math.max(0, y + dy)); win.push(L[yy * gw + xx]); }
    win.sort((u, v) => u - v); M[y * gw + x] = Math.max(L[y * gw + x] * 0.92, win[4]);
  }
  const sm = document.createElement('canvas'); sm.width = gw; sm.height = gh;
  const sg = sm.getContext('2d'), sd = sg.createImageData(gw, gh), dd = sd.data;
  for (let i = 0; i < n; i++) { dd[i * 4] = Math.min(255, M[i] * tint[0]); dd[i * 4 + 1] = Math.min(255, M[i] * tint[1]); dd[i * 4 + 2] = Math.min(255, M[i] * tint[2]); dd[i * 4 + 3] = 255; }
  sg.putImageData(sd, 0, 0);
  const bgc = document.createElement('canvas'); bgc.width = w; bgc.height = h;
  const b2 = bgc.getContext('2d', { willReadFrequently: true }); b2.imageSmoothingEnabled = true; b2.imageSmoothingQuality = 'high';
  b2.filter = `blur(${Math.max(2, Math.round(cs * 0.45))}px)`;
  // vẽ lệch nửa ô để tâm ô khớp đúng vị trí, mở rộng một chút để mép không bị tối
  b2.drawImage(sm, -cs * 0.5, -cs * 0.5, gw * cs + cs, gh * cs + cs);
  const data = b2.getImageData(0, 0, w, h).data;
  // mặt nạ ở cỡ ảnh: 1 = ô tô xám (nới 1 ô; bước làm gọn bóng không tẩy trắng chúng),
  // 2 = sát ranh giới bóng (độ sáng nền đổi đột ngột; dùng điểm trắng chặt hơn để không còn vệt xám)
  const fillPx = new Uint8Array(w * h);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    let f = 0, lo = 1e9, hi = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = gx + dx, yy = gy + dy; if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
      const k = yy * gw + xx; if (fill[k]) f = 1; if (M[k] < lo) lo = M[k]; if (M[k] > hi) hi = M[k];
    }
    const v = f ? 1 : (hi - lo > P * 0.1 ? 2 : 0); if (!v) continue;
    for (let y = gy * cs; y < Math.min(h, (gy + 1) * cs); y++) fillPx.fill(v, y * w + gx * cs, y * w + Math.min(w, (gx + 1) * cs));
  }
  return { data, tint, P, fillPx };
}

/* Tìm tay, ngón tay, mép bàn lọt vào trang: vùng màu da/gỗ lớn, chạm mép trang.
   Trả về mặt nạ (Uint8Array cỡ w×h, 1 = xóa thành trắng) hoặc null nếu không có. */
function findIntruders(c, tint) {
  const W = c.width, H = c.height, k = Math.min(1, 360 / Math.max(W, H));
  const w = Math.max(8, Math.round(W * k)), h = Math.max(8, Math.round(H * k)), n = w * h;
  const t = document.createElement('canvas'); t.width = w; t.height = h;
  const tg = t.getContext('2d', { willReadFrequently: true }); tg.drawImage(c, 0, 0, w, h);
  const d = tg.getImageData(0, 0, w, h).data, raw = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    // cân bằng trắng theo màu giấy rồi xét sắc độ
    const r = d[i * 4] / tint[0], g = d[i * 4 + 1] / tint[1], b = d[i * 4 + 2] / tint[2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx < 40) continue;
    const sat = (mx - mn) / mx; if (sat < 0.13 || sat > 0.75) continue;
    let hue;
    if (mx === r) hue = 60 * (((g - b) / (mx - mn)) % 6); else if (mx === g) hue = 60 * ((b - r) / (mx - mn) + 2); else hue = 60 * ((r - g) / (mx - mn) + 4);
    if (hue < 0) hue += 360;
    if (hue <= 38 || hue >= 352) raw[i] = 1; // da người, gỗ, giấy kraft (không phải đỏ dấu, vàng kim/vàng đồng ~45°, xanh, ô liu)
  }
  // đóng lỗ nhỏ (giãn rồi co)
  const morph = (m, grow, r) => {
    const o = new Uint8Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let v = grow ? 0 : 1;
      for (let dy = -r; dy <= r && v === (grow ? 0 : 1); dy++) for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        if (grow && m[yy * w + xx]) { v = 1; break; } if (!grow && !m[yy * w + xx]) { v = 0; break; }
      }
      o[y * w + x] = v;
    }
    return o;
  };
  const closed = morph(morph(raw, true, 2), false, 2);
  // thành phần liên thông
  const lab = new Int32Array(n), keep = new Uint8Array(n), stack = [];
  let id = 0, any = false;
  for (let s0 = 0; s0 < n; s0++) {
    if (!closed[s0] || lab[s0]) continue;
    id++; stack.push(s0); lab[s0] = id; const px = []; let border = false, rawc = 0, red = 0, eL = 0, eR = 0, eT = 0, eB = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    while (stack.length) {
      const i = stack.pop(); px.push(i); const x = i % w, y = (i / w) | 0;
      if (x <= 1) eL = 1; if (x >= w - 2) eR = 1; if (y <= 1) eT = 1; if (y >= h - 2) eB = 1;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (raw[i]) rawc++;
      if (x > 0 && closed[i - 1] && !lab[i - 1]) { lab[i - 1] = id; stack.push(i - 1); }
      if (x < w - 1 && closed[i + 1] && !lab[i + 1]) { lab[i + 1] = id; stack.push(i + 1); }
      if (y > 0 && closed[i - w] && !lab[i - w]) { lab[i - w] = id; stack.push(i - w); }
      if (y < h - 1 && closed[i + w] && !lab[i + w]) { lab[i + w] = id; stack.push(i + w); }
    }
    border = eL || eR || eT || eB;
    // tay/ngón tay chỉ thò vào từ một phía; thứ chạm hai mép đối diện hoặc là dải dài hẹp chạy dọc/ngang trang là hình in sẵn
    const bw = (x1 - x0 + 1) / w, bh = (y1 - y0 + 1) / h;
    const band = (eL && eR) || (eT && eB) || (bw > 0.7 && bh < 0.2) || (bh > 0.7 && bw < 0.2);
    if (border && !band && px.length > n * 0.003 && rawc / px.length > 0.55) { for (const i of px) keep[i] = 1; any = true; }
  }
  if (!any) return null;
  // nới rộng một chút để phủ cả viền tay và bóng sát tay
  const grown = morph(keep, true, Math.max(2, Math.round(Math.max(w, h) * 0.012)));
  // phóng mặt nạ về cỡ ảnh, làm mềm mép
  const mc = document.createElement('canvas'); mc.width = w; mc.height = h;
  const mg = mc.getContext('2d'), md = mg.createImageData(w, h);
  for (let i = 0; i < n; i++) { md.data[i * 4 + 3] = grown[i] ? 255 : 0; }
  mg.putImageData(md, 0, 0);
  const big = document.createElement('canvas'); big.width = W; big.height = H;
  const bg2 = big.getContext('2d', { willReadFrequently: true }); bg2.filter = `blur(${Math.max(1, Math.round(1.2 / k))}px)`; bg2.drawImage(mc, 0, 0, W, H);
  const a = bg2.getImageData(0, 0, W, H).data, mask = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) mask[i] = a[i * 4 + 3];
  return mask;
}

/* Làm nét (unsharp mask) */
function sharpenCanvas(c, amount) {
  const w = c.width, h = c.height, g = c.getContext('2d', { willReadFrequently: true });
  const bl = document.createElement('canvas'); bl.width = w; bl.height = h;
  const bg = bl.getContext('2d', { willReadFrequently: true }); bg.filter = `blur(${Math.max(0.8, Math.max(w, h) / 2600)}px)`; bg.drawImage(c, 0, 0);
  const a = g.getImageData(0, 0, w, h), b = bg.getImageData(0, 0, w, h).data, p = a.data;
  for (let i = 0; i < p.length; i += 4) for (let ch = 0; ch < 3; ch++) p[i + ch] = p[i + ch] + (p[i + ch] - b[i + ch]) * amount;
  g.putImageData(a, 0, 0);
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
  if (!isFull(pg.quad)) c = trimEdge(c, 0.003);
  // ảnh chụp nhỏ (trang chỉ chiếm một phần khung hình): phóng to mượt trước khi xử lý để chữ không răng cưa
  const big = Math.max(c.width, c.height), want = maxSide ? Math.min(maxSide, 2400) * 0.8 : 0;
  if (mode && mode !== 'color' && maxSide >= 1600 && big < want) {
    const k = Math.min(2, want / big), u = document.createElement('canvas');
    u.width = Math.round(c.width * k); u.height = Math.round(c.height * k);
    const ug = u.getContext('2d'); ug.imageSmoothingEnabled = true; ug.imageSmoothingQuality = 'high'; ug.drawImage(c, 0, 0, u.width, u.height);
    c = u;
  }
  c = rotateCanvas(c, pg.rot);
  c = enhanceScan(c, mode || 'color');
  if (!isFull(pg.quad)) cleanBorder(c, mode || 'color');
  return c;
}
/* Dọn viền đen: vùng tối (mặt bàn, bóng mép giấy) dính liền với mép trang, trong dải ngoài cùng ~4%, được tô màu giấy.
   Chữ, con dấu, dải màu in sẵn không dính vào vùng tối ở mép nên được giữ nguyên. */
function cleanBorder(c, mode) {
  const w = c.width, h = c.height; if (w < 40 || h < 40) return c;
  const g = c.getContext('2d', { willReadFrequently: true });
  const im = g.getImageData(0, 0, w, h), d = im.data, n = w * h;
  const bx = Math.max(3, Math.round(w * 0.04)), by = Math.max(3, Math.round(h * 0.04));
  // độ sáng của giấy: trung vị vùng giữa trang
  const hist = new Uint32Array(256); let cnt = 0;
  for (let y = Math.round(h * 0.2); y < h * 0.8; y += 4) for (let x = Math.round(w * 0.2); x < w * 0.8; x += 4) {
    const i = (y * w + x) * 4; hist[(d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8]++; cnt++;
  }
  let acc = 0, P = 255; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > cnt * 0.3) { P = v; break; } }
  const T = Math.max(60, P * 0.74);
  const dark = new Uint8Array(n);
  const inBand = (x, y) => x < bx || x >= w - bx || y < by || y >= h - by;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!inBand(x, y)) { x = w - bx - 1; continue; }
    const p = y * w + x, i = p * 4, r = d[i], gg = d[i + 1], b = d[i + 2];
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), L = (r * 77 + gg * 150 + b * 29) >> 8;
    if (L < T && (mx - mn) < Math.max(40, mx * 0.35)) dark[p] = 1;
  }
  // loang từ mép vào
  const mark = new Uint8Array(n), q = new Int32Array(n); let qh = 0, qt = 0;
  const seed = p => { if (dark[p] && !mark[p]) { mark[p] = 1; q[qt++] = p; } };
  for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
  // cạnh nào thật sự có viền bàn dính mép (≥25% chiều dài) thì mới dọn thêm dải sát mép 2,5%
  // (vệt đen cách mép bằng một khe sáng mỏng). Cạnh sạch thì không đụng, để giữ chữ in sát mép.
  const ax = Math.round(w * 0.025), ay = Math.round(h * 0.025);
  const hasMark = (x0, x1, y0, y1, byRow) => {
    let k = 0;
    if (byRow) { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (mark[y * w + x]) { k++; break; } return k / (y1 - y0); }
    for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) if (mark[y * w + x]) { k++; break; } return k / (x1 - x0);
  };
  const side = {
    l: hasMark(0, Math.max(2, Math.round(w * 0.006)), 0, h, true) > 0.25,
    r: hasMark(w - Math.max(2, Math.round(w * 0.006)), w, 0, h, true) > 0.25,
    t: hasMark(0, w, 0, Math.max(2, Math.round(h * 0.006)), false) > 0.25,
    b: hasMark(0, w, h - Math.max(2, Math.round(h * 0.006)), h, false) > 0.25,
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const z = (side.l && x < ax) || (side.r && x >= w - ax) || (side.t && y < ay) || (side.b && y >= h - ay);
    if (z) seed(y * w + x);
  }
  while (qh < qt) {
    const p = q[qh++], x = p % w, y = (p - x) / w;
    if (x > 0 && inBand(x - 1, y)) seed(p - 1);
    if (x < w - 1 && inBand(x + 1, y)) seed(p + 1);
    if (y > 0 && inBand(x, y - 1)) seed(p - w);
    if (y < h - 1 && inBand(x, y + 1)) seed(p + w);
  }
  // màu tô: trắng cho các bộ lọc scan, màu giấy thật cho "Ảnh gốc"
  let fr = 255, fg = 255, fb = 255;
  if (mode === 'color') {
    let sr = 0, sg = 0, sb = 0, k = 0;
    for (let y = by; y < h - by; y += 7) for (const x of [bx + 2, w - bx - 3]) { const i = (y * w + x) * 4; if (!dark[y * w + x]) { sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; k++; } }
    if (k) { fr = sr / k; fg = sg / k; fb = sb / k; }
  }
  const pad = Math.max(2, Math.round(Math.min(w, h) * 0.002));
  const paint = p => { const i = p * 4; d[i] = fr; d[i + 1] = fg; d[i + 2] = fb; };
  // vùng tối còn kéo dài vào trong trang (dải màu in sẵn, khung) → là nội dung, không tô
  const isInk = p => { const i = p * 4; return ((d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8) < T; };
  const inkRun = (p0, step, len) => { let k = 0; for (let j = 0; j < len; j++) if (isInk(p0 + step * j)) k++; return k / len; };
  // mỗi hàng/cột: tô từ mép tới điểm tối xa nhất (lấp cả các khe sáng xen giữa vệt đen), cộng thêm vài px viền mờ
  for (let y = 0; y < h; y++) {
    const rowL = inkRun(y * w + bx, 1, bx) > 0.5, rowR = inkRun(y * w + w - 2 * bx, 1, bx) > 0.5;
    let a = -1; if (!rowL) for (let x = 0; x < bx; x++) if (mark[y * w + x]) a = x;
    if (a >= 0) for (let x = 0; x <= Math.min(bx, a + pad); x++) paint(y * w + x);
    let b = w; if (!rowR) for (let x = w - 1; x >= w - bx; x--) if (mark[y * w + x]) b = x;
    if (b < w) for (let x = Math.max(w - bx - 1, b - pad); x < w; x++) paint(y * w + x);
  }
  for (let x = 0; x < w; x++) {
    const colT = inkRun(by * w + x, w, by) > 0.5, colB = inkRun((h - 2 * by) * w + x, w, by) > 0.5;
    let a = -1; if (!colT) for (let y = 0; y < by; y++) if (mark[y * w + x]) a = y;
    if (a >= 0) for (let y = 0; y <= Math.min(by, a + pad); y++) paint(y * w + x);
    let b = h; if (!colB) for (let y = h - 1; y >= h - by; y--) if (mark[y * w + x]) b = y;
    if (b < h) for (let y = Math.max(h - by - 1, b - pad); y < h; y++) paint(y * w + x);
  }
  // Mép các tờ giấy bên dưới (xấp giấy lệch nhau) để lại đường thẳng chạy dọc mép; vải/mặt bàn để lại chấm, vạch li ti.
  // Gắn nhãn các mảng tối một lần: mảng nào lan sâu vào trong trang (viền bảng nối với các đường kẻ) là nội dung, giữ lại.
  {
    const lum = new Uint8Array(n);
    for (let q0 = 0; q0 < n; q0++) { const i = q0 * 4; lum[q0] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; }
    const par = new Int32Array(n).fill(-1);
    const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const q0 = y * w + x; if (lum[q0] >= T) continue; par[q0] = q0;
      if (x > 0 && par[q0 - 1] >= 0) { const ra = find(q0 - 1), rb = find(q0); if (ra !== rb) par[rb] = ra; }
      if (y > 0 && par[q0 - w] >= 0) { const ra = find(q0 - w), rb = find(q0); if (ra !== rb) par[rb] = ra; }
    }
    // đổi gốc → số thứ tự mảng (gọn bộ nhớ: thông tin khung chỉ lưu theo mảng)
    const cid = new Int32Array(n).fill(-1); let nc = 0;
    for (let q0 = 0; q0 < n; q0++) if (par[q0] >= 0) { const r = find(q0); if (cid[r] < 0) cid[r] = nc++; }
    const X0 = new Int32Array(nc).fill(w), X1 = new Int32Array(nc).fill(-1), Y0 = new Int32Array(nc).fill(h), Y1 = new Int32Array(nc).fill(-1), A = new Int32Array(nc);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const q0 = y * w + x; if (par[q0] < 0) continue; const r = cid[find(q0)];
      A[r]++; if (x < X0[r]) X0[r] = x; if (x > X1[r]) X1[r] = x; if (y < Y0[r]) Y0[r] = y; if (y > Y1[r]) Y1[r] = y;
    }
    for (let q0 = 0; q0 < n; q0++) if (par[q0] >= 0) cid[q0] = cid[find(q0)];
    for (let q0 = 0; q0 < n; q0++) par[q0] = par[q0] >= 0 ? cid[q0] : -1;
    const lx = Math.round(w * 0.035), ly = Math.round(h * 0.035), SEG = 10;
    // reach(r): mảng r lan vào trong trang bao xa tính từ cạnh đang xét
    // along(r): độ dài của mảng r dọc theo cạnh (đường mép giấy là nét liền dài; chữ là nhiều mẩu ngắn)
    const sides = [
      [h, lx, (t, o) => t * w + o, r => X1[r], r => Y1[r] - Y0[r]],
      [h, lx, (t, o) => t * w + (w - 1 - o), r => w - 1 - X0[r], r => Y1[r] - Y0[r]],
      [w, ly, (t, o) => o * w + t, r => Y1[r], r => X1[r] - X0[r]],
      [w, ly, (t, o) => (h - 1 - o) * w + t, r => h - 1 - Y0[r], r => X1[r] - X0[r]],
    ];
    for (const [len, depth, at, reach, along] of sides) {
      const sl = Math.ceil(len / SEG);
      for (let s0 = 0; s0 < len; s0 += sl) {
        const s1 = Math.min(len, s0 + sl); let cut = -1, clean = 0, run = true;
        for (let o = 0; o < depth; o++) {
          let k = 0, shallow = 0, long = 0;
          for (let t = s0; t < s1; t++) { const q0 = at(t, o); if (lum[q0] < T) { k++; const r = par[q0]; if (reach(r) < depth * 1.6) { shallow++; if (along(r) >= (s1 - s0) * 0.5) long++; } } }
          // đường mép giấy: nét tối liền và dài, không nối vào nội dung bên trong
          if (k > (s1 - s0) * 0.45 && long > k * 0.7) cut = o;
          // nền vải/mặt bàn lốm đốm liền từ mép vào: tô tới khi gặp vài hàng giấy sạch
          if (run) {
            if (k > (s1 - s0) * 0.06 && shallow > k * 0.7) { if (o > cut) cut = o; clean = 0; }
            else if (k < (s1 - s0) * 0.015 && ++clean >= 3) run = false;
          }
        }
        if (cut >= 0) for (let t = s0; t < s1; t++) for (let o = 0; o <= Math.min(depth, cut + pad); o++) {
          const q0 = at(t, o); if (lum[q0] < T && reach(par[q0]) >= depth * 1.6) continue; paint(q0);
        }
      }
    }
    // chấm, vạch li ti nằm gọn trong dải 1,2% sát mép (chữ in sát mép vẫn giữ)
    const ex = Math.round(w * 0.012), ey = Math.round(h * 0.012);
    const maxA = Math.max(12, n * 0.00003), maxD = Math.max(6, Math.min(w, h) * 0.015);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!(x < ex || x >= w - ex || y < ey || y >= h - ey)) { x = w - ex - 1; continue; }
      const q0 = y * w + x; if (par[q0] < 0) continue; const r = par[q0];
      if (A[r] > maxA || Math.max(X1[r] - X0[r], Y1[r] - Y0[r]) >= maxD) continue;
      if (!(X1[r] < ex || X0[r] >= w - ex || Y1[r] < ey || Y0[r] >= h - ey)) continue;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) paint(yy * w + xx);
    }
  }
  g.putImageData(im, 0, 0);
  return c;
}
/* cắt bỏ một dải rất mỏng ở mép để không còn sót viền bàn */
function trimEdge(c, f) {
  const dx = Math.round(c.width * f), dy = Math.round(c.height * f); if (!dx && !dy) return c;
  const o = document.createElement('canvas'); o.width = c.width - dx * 2; o.height = c.height - dy * 2;
  o.getContext('2d').drawImage(c, dx, dy, o.width, o.height, 0, 0, o.width, o.height);
  return o;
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
  $('#scanInfo').innerHTML = pages.length ? `<b>${pages.length} trang</b> · chạm vào ảnh để xem to · giữ và kéo để đổi thứ tự` + (bad ? ` · <span class="warn-txt">${bad} trang có thể bị lỗi, nên chụp lại</span>` : '') : '';
  $('#scanGrid').hidden = !pages.length;
  $('#scanSaveBar') && ($('#scanSaveBar').hidden = !pages.length);
  ctx.setReady(pages.length > 0);
  scanFilterPreviews(ctx); scanFmtBadge();
  const sv = $('[data-tb=save]'); if (sv) sv.disabled = !pages.length;
}

/* ---------- Thanh công cụ đáy: Lọc · Xoay · Định dạng · Tùy chọn · Lưu ---------- */
function scanDock(ctx) {
  const dock = $('#scDock'), sheet = $('#scSheet');
  const open = name => {
    const cur = sheet.dataset.open;
    const next = cur === name ? '' : name;
    sheet.dataset.open = next; sheet.hidden = !next;
    $$('.sc-pane', sheet).forEach(p => { p.hidden = p.dataset.pane !== next; });
    $$('.tb[aria-expanded]', dock).forEach(b => b.setAttribute('aria-expanded', b.dataset.tb === next));
    if (next === 'filter') scanFilterPreviews(ctx);
  };
  dock.addEventListener('click', e => {
    const b = e.target.closest('[data-tb]'); if (!b) return;
    const a = b.dataset.tb;
    if (a === 'filter' || a === 'fmt' || a === 'more') open(a);
    if (a === 'rotate') { if (!ctx.state.pages.length) return; ctx.state.pages.forEach(p => { p.rot = (p.rot + 90) % 360; scanThumb(p, ctx); }); ctx.state.prevKey = null; scanFilterPreviews(ctx); }
    if (a === 'save') { open(''); $('#runBtn').click(); }
    if (a === 'reset') { open(''); $('#resetBtn').click(); }
  });
  $$('.fmt-tile input', dock).forEach(i => i.addEventListener('change', scanFmtBadge));
  $$('input[name=filter]', dock).forEach(i => i.addEventListener('change', () => { const n = i.closest('.flt').querySelector('.flt-name').textContent; $('[data-tb=filter] span', dock).textContent = n; }));
  const cur = $('input[name=filter]:checked', dock); if (cur) $('[data-tb=filter] span', dock).textContent = cur.closest('.flt').querySelector('.flt-name').textContent;
  scanFmtBadge();
}
function scanFmtBadge() {
  const box = $('.tb-fmt'); if (!box) return;
  const on = $$('.fmt-tile input:checked');
  const first = on[0]?.closest('.fmt-tile').querySelector('.fbadge');
  box.innerHTML = (first ? first.outerHTML.replace(' lg', ' sm') : FILE_BADGE('pdf', 'sm')) + (on.length > 1 ? `<b class="tb-more">+${on.length - 1}</b>` : '');
}
/* ảnh xem trước của từng bộ lọc, lấy trang 1 (chỉ vẽ khi đang mở bảng Lọc) */
function scanFilterPreviews(ctx) {
  const row = $('.flt-row'); if (!row) return;
  if ($('#scSheet')?.dataset.open !== 'filter') { ctx.state.prevKey = null; return; }
  const pg = ctx.state.pages[0];
  const key = pg ? [pg.id, pg.rot, JSON.stringify(pg.quad), $('#eraseHands')?.checked].join('|') : 'none';
  if (ctx.state.prevKey === key) return;
  ctx.state.prevKey = key;
  $$('.flt', row).forEach(l => {
    const box = $('.flt-prev', l); box.innerHTML = '';
    if (pg) box.appendChild(scanProcess({ base: pg.small, quad: pg.quad, rot: pg.rot }, $('input', l).value, 150));
  });
}
function scanCard(pg, ctx) {
  const el = document.createElement('div');
  el.className = 'org-card scan-card'; el.dataset.id = pg.id;
  el.innerHTML = `<div class="scan-thumb org-thumb"></div><div class="scan-warn" hidden></div>
    <div class="org-ctl"><button type="button" title="Chỉnh vùng cắt" aria-label="Chỉnh vùng cắt" data-a="crop">${ICON('crop')}</button><button type="button" title="Chụp lại trang này" aria-label="Chụp lại trang này" data-a="retake">${ICON('camera')}</button><span class="org-num"></span>
    <button type="button" title="Xoay" aria-label="Xoay" data-a="rot">${ICON('rotate')}</button><button type="button" title="Xóa trang" aria-label="Xóa trang" data-a="del">${ICON('x')}</button></div>`;
  el.addEventListener('click', e => {
    if (e.target.closest('.scan-thumb')) { openPageViewer(ctx, ctx.state.pages.indexOf(pg)); return; }
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'rot') { pg.rot = (pg.rot + 90) % 360; scanThumb(pg, ctx); }
    if (a === 'del') { ctx.state.pages = ctx.state.pages.filter(p => p !== pg); el.remove(); scanRefresh(ctx); }
    if (a === 'crop') openCropper(pg, ctx);
    if (a === 'retake') openScanner(ctx, { replace: pg });
  });
  pg.el = el;
  return el;
}
/* ---------- Xem trang toàn màn hình (chạm vào ảnh) ---------- */
function openPageViewer(ctx, start = 0) {
  const pages = ctx.state.pages; if (!pages.length) return;
  let i = Math.min(Math.max(0, start), pages.length - 1), zoom = false;
  const el = document.createElement('div');
  el.className = 'pv'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Xem trang');
  el.innerHTML = `<div class="pv-top"><button type="button" class="pv-btn" data-a="close" aria-label="Đóng">${ICON('x')}</button><b class="pv-count"></b><span></span></div>
    <div class="pv-stage"><div class="pv-img"></div>
      <button type="button" class="pv-nav prev" data-a="prev" aria-label="Trang trước">${ICON('back')}</button>
      <button type="button" class="pv-nav next" data-a="next" aria-label="Trang sau">${ICON('back')}</button></div>
    <div class="pv-bar">
      <button type="button" class="pv-btn" data-a="rot">${ICON('rotate')}<span>Xoay</span></button>
      <button type="button" class="pv-btn" data-a="crop">${ICON('crop')}<span>Cắt lại</span></button>
      <button type="button" class="pv-btn" data-a="del">${ICON('trash')}<span>Xóa</span></button>
      <button type="button" class="pv-btn primary" data-a="close">${ICON('check')}<span>Xong</span></button></div>`;
  document.body.appendChild(el); document.body.classList.add('pv-open');
  const box = $('.pv-img', el);
  const show = () => {
    if (!pages.length) return close();
    i = Math.min(i, pages.length - 1); zoom = false; el.classList.remove('zoom');
    $('.pv-count', el).textContent = `${i + 1} / ${pages.length}`;
    $('.prev', el).hidden = i === 0; $('.next', el).hidden = i === pages.length - 1;
    box.innerHTML = '';
    const mode = document.querySelector('input[name=filter]:checked')?.value || 'magic';
    const c = scanProcess(pages[i], mode, 1800); box.appendChild(c);
  };
  const close = () => { el.remove(); document.body.classList.remove('pv-open'); document.removeEventListener('keydown', key); };
  const go = d => { const n = i + d; if (n >= 0 && n < pages.length) { i = n; show(); } };
  const key = e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); };
  document.addEventListener('keydown', key);
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) { if (e.target.closest('.pv-img canvas')) { zoom = !zoom; el.classList.toggle('zoom', zoom); } return; }
    const pg = pages[i];
    if (a === 'close') close();
    if (a === 'prev') go(-1);
    if (a === 'next') go(1);
    if (a === 'rot') { pg.rot = (pg.rot + 90) % 360; scanThumb(pg, ctx); show(); }
    if (a === 'del') { ctx.state.pages.splice(i, 1); pg.el?.remove(); scanRefresh(ctx); show(); }
    if (a === 'crop') { close(); openCropper(pg, ctx); }
  });
  // vuốt ngang để qua trang
  let sx = null, sy = 0;
  box.addEventListener('touchstart', e => { if (zoom || e.touches.length > 1) { sx = null; return; } sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  box.addEventListener('touchend', e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1); sx = null; });
  show();
  $('[data-a=close]', el).focus();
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


/* ---------- Đã lưu: tài liệu scan giữ lại trong trình duyệt của máy này (IndexedDB) ----------
   Lưu ảnh gốc + khung cắt + góc xoay, nên mở lại vẫn đổi bộ lọc, cắt lại, xuất định dạng khác được.
   Không gửi đi đâu. Xóa dữ liệu trình duyệt thì mất. */
const LIB = {
  db: null,
  open() {
    if (this.db) return this.db;
    return this.db = new Promise((ok, no) => {
      const r = indexedDB.open('dunscan', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('docs', { keyPath: 'id' });
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
  },
  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((ok, no) => { const t = db.transaction('docs', mode), st = t.objectStore('docs'); const r = fn(st); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error); });
  },
  list() { return this.tx('readonly', st => st.getAll()).then(a => (a || []).sort((x, y) => y.updated - x.updated)); },
  get(id) { return this.tx('readonly', st => st.get(id)); },
  put(doc) { return this.tx('readwrite', st => st.put(doc)); },
  del(id) { return this.tx('readwrite', st => st.delete(id)); },
};
async function libSave(ctx, name, canvases) {
  try {
    navigator.storage?.persist?.();
    const st = ctx.state, id = st.docId || 'd' + Date.now().toString(36);
    const pages = [];
    for (const pg of st.pages) pages.push({ img: await canvasToBlob(scaleCanvas(pg.base, 3000), 'image/jpeg', 0.9), quad: pg.quad, rot: pg.rot });
    const thumb = await canvasToBlob(scaleCanvas(canvases[0], 360), 'image/jpeg', 0.8);
    const old = st.docId ? await LIB.get(st.docId) : null;
    await LIB.put({ id, name, pages, thumb, filter: ctx.opt('filter'), created: old?.created || Date.now(), updated: Date.now() });
    st.docId = id;
    libRender();
  } catch (e) { console.warn('Không lưu được vào Đã lưu:', e); }
}
async function libLoadInto(ctx, id) {
  const doc = await LIB.get(id); if (!doc) return;
  const st = ctx.state;
  st.pages.forEach(p => p.el?.remove()); st.pages = []; st.docId = id;
  const fr = document.querySelector(`input[name=filter][value="${doc.filter}"]`); if (fr) fr.checked = true;
  if ($('#fname')) $('#fname').value = doc.name;
  for (const [i, p] of doc.pages.entries()) {
    ctx.progress((i + 0.5) / doc.pages.length, `Đang mở trang ${i + 1}/${doc.pages.length}…`);
    const base = imageToCanvas(await loadImage(p.img), 4000);
    const pg = scanAddPage(ctx, base, p.quad, { issues: [] });
    if (p.rot) { pg.rot = p.rot; scanThumb(pg, ctx); }
    await sleep(0);
  }
  ctx.progress(1, '');
  $('#scanGrid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function libWhen(t) {
  const d = new Date(t), z = x => String(x).padStart(2, '0');
  return `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()} ${z(d.getHours())}:${z(d.getMinutes())}`;
}
/* vẽ danh sách Đã lưu ở trang chủ và trang Scan */
async function libRender() {
  let docs = [];
  try { docs = await LIB.list(); } catch { return; }
  for (const box of $$('.lib-box')) {
    const home = box.id === 'homeLib';
    box.hidden = !docs.length;
    if (!docs.length) { box.innerHTML = ''; continue; }
    const shown = home ? docs.slice(0, 8) : docs;
    box.innerHTML = `<div class="lib-head"><h2>Đã lưu trên máy này</h2><span class="lib-count num">${docs.length}</span></div>
      <p class="lib-note">Chỉ có trên trình duyệt này, không gửi đi đâu. Mở lại để xem, đổi bộ lọc, xuất định dạng khác.</p>
      <ul class="lib-list">${shown.map(d => `<li class="lib-item" data-id="${d.id}">
        <button type="button" class="lib-open" data-a="open" aria-label="Mở ${esc(d.name)}"><span class="lib-thumb"></span>
          <span class="lib-meta"><b>${esc(d.name)}</b><span class="num">${d.pages.length} trang · ${libWhen(d.updated)}</span></span></button>
        <button type="button" class="lib-del" data-a="del" title="Xóa khỏi Đã lưu" aria-label="Xóa khỏi Đã lưu">${ICON('trash')}</button></li>`).join('')}</ul>`;
    shown.forEach(d => { const u = URL.createObjectURL(d.thumb); const im = new Image(); im.src = u; im.alt = ''; $(`[data-id="${d.id}"] .lib-thumb`, box).appendChild(im); });
  }
}
document.addEventListener('click', async e => {
  const it = e.target.closest('.lib-item'); if (!it) return;
  const a = e.target.closest('[data-a]')?.dataset.a, id = it.dataset.id;
  if (a === 'del') {
    if (!confirm('Xóa tài liệu này khỏi Đã lưu? Không khôi phục được.')) return;
    await LIB.del(id); libRender(); return;
  }
  if (a === 'open') {
    if (location.hash !== '#scan') { sessionStorage.setItem('dun-open-doc', id); location.hash = '#scan'; return; }
    const ctx = window.__scanCtx; if (ctx) libLoadInto(ctx, id);
  }
});
document.addEventListener('DOMContentLoaded', () => libRender());

function stamp() { const d = new Date(), z = x => String(x).padStart(2, '0'); return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`; }

TOOLS.unshift({
  id: 'scan', group: 'convert', icon: '📷', name: 'Scan tài liệu', hot: true, tag: 'Không giới hạn',
  desc: 'Chụp hoặc tải ảnh, tự cắt viền, nắn thẳng, làm nét. Xuất PDF, PDF tìm kiếm được, JPG, PNG, Word, văn bản.',
  accept: 'image/*,.heic,.heif', multiple: true, customList: true, minFiles: 0, runLabel: 'Lưu về máy',
  ui: `<div id="scanInfo" class="note"></div>
    <div id="scanGrid" class="org-grid" hidden></div>
    <div class="sc-dock" id="scDock">
      <div class="sc-sheet" id="scSheet" hidden>
        <div class="sc-pane" data-pane="filter" hidden><div class="sc-pane-h">Bộ lọc</div><div class="flt-row" role="radiogroup" aria-label="Bộ lọc">
          <label class="flt"><input type="radio" name="filter" value="magic" checked><span class="flt-prev"></span><span class="flt-name">Màu nét</span></label>
          <label class="flt"><input type="radio" name="filter" value="doc"><span class="flt-prev"></span><span class="flt-name">Tài liệu</span></label>
          <label class="flt"><input type="radio" name="filter" value="bw"><span class="flt-prev"></span><span class="flt-name">Đen trắng</span></label>
          <label class="flt"><input type="radio" name="filter" value="gray"><span class="flt-prev"></span><span class="flt-name">Xám</span></label>
          <label class="flt"><input type="radio" name="filter" value="color"><span class="flt-prev"></span><span class="flt-name">Ảnh gốc</span></label></div></div>
        <div class="sc-pane" data-pane="fmt" hidden><div class="sc-pane-h">Lưu thành <small>(chọn nhiều)</small></div><div class="fmt-grid">
          <label class="fmt-tile"><input type="checkbox" id="fmtPdf" checked>${FILE_BADGE('pdf', 'lg')}<span>PDF</span></label>
          <label class="fmt-tile"><input type="checkbox" id="fmtJpg">${FILE_BADGE('jpg', 'lg')}<span>Ảnh JPG</span></label>
          <label class="fmt-tile"><input type="checkbox" id="fmtDocx">${FILE_BADGE('doc', 'lg')}<span>Word</span></label>
          <label class="fmt-tile"><input type="checkbox" id="fmtXlsx">${FILE_BADGE('xls', 'lg')}<span>Excel</span></label>
          <label class="fmt-tile"><input type="checkbox" id="fmtPdfOcr">${FILE_BADGE('ocr', 'lg')}<span>PDF có chữ</span></label>
          <label class="fmt-tile"><input type="checkbox" id="fmtPng">${FILE_BADGE('png', 'lg')}<span>Ảnh PNG</span></label>
          <label class="fmt-tile"><input type="checkbox" id="fmtTxt">${FILE_BADGE('txt', 'lg')}<span>Văn bản</span></label>
          <label class="fmt-tile"><input type="checkbox" id="fmtZip">${FILE_BADGE('zip', 'lg')}<span>Gộp .zip</span></label></div></div>
        <div class="sc-pane" data-pane="more" hidden><div class="sc-pane-h">Tùy chọn</div>
          <div class="opt"><label><input type="checkbox" id="autoCrop" checked> Tự động cắt viền và nắn thẳng tờ giấy khi thêm ảnh</label></div>
          <div class="opt"><label><input type="checkbox" id="eraseHands" checked> Tự xóa tay, ngón tay và bóng đổ trên trang</label></div>
          <div class="row">
            <div class="opt"><label for="paper">Khổ giấy PDF</label><select id="paper"><option value="a4">A4</option><option value="letter">Letter</option><option value="fit">Đúng kích thước ảnh</option></select></div>
            <div class="opt"><label for="quality">Chất lượng</label><select id="quality"><option value="high">Cao (300 dpi)</option><option value="mid" selected>Vừa (200 dpi)</option><option value="low">Nhẹ (150 dpi, file nhỏ)</option></select></div>
            <div class="opt"><label for="lang">Ngôn ngữ (cho OCR, Word, văn bản)</label><select id="lang"><option value="vie+eng">Việt + Anh</option><option value="kor+eng">Hàn + Anh</option><option value="vie+kor+eng">Việt + Hàn + Anh</option><option value="eng">Anh</option><option value="jpn+eng">Nhật + Anh</option><option value="chi_sim+eng">Trung + Anh</option></select></div>
            <div class="opt"><label for="fname">Tên file</label><input type="text" id="fname" placeholder="DunScan-ngày-giờ"></div>
          </div>
          <button type="button" class="btn small" data-tb="reset">${ICON('trash')}Xóa hết trang, làm lại</button></div>
      </div>
      <div class="sc-tools" role="toolbar" aria-label="Công cụ scan">
        <button type="button" class="tb" data-tb="filter" aria-expanded="false">${ICON('wand')}<span>Lọc</span></button>
        <button type="button" class="tb" data-tb="rotate">${ICON('rotate')}<span>Xoay</span></button>
        <button type="button" class="tb" data-tb="fmt" aria-expanded="false"><span class="tb-fmt"></span><span>Định dạng</span></button>
        <button type="button" class="tb" data-tb="more" aria-expanded="false">${ICON('sliders')}<span>Tùy chọn</span></button>
        <button type="button" class="tb tb-save" data-tb="save">${ICON('download')}<span>Lưu</span></button>
      </div>
    </div>`,
  setup(ctx) {
    ctx.state.pages = []; ctx.state.seen = new WeakSet(); ctx.state.docId = null;
    window.__scanCtx = ctx;
    scanCameraButton(ctx);
    const libBox = document.createElement('section'); libBox.className = 'lib-box lib-in-tool'; libBox.hidden = true;
    $('#options').appendChild(libBox); libRender();
    const want = sessionStorage.getItem('dun-open-doc');
    if (want) { sessionStorage.removeItem('dun-open-doc'); setTimeout(() => libLoadInto(ctx, want), 0); }
    let t;
    $$('input[name=filter], #eraseHands').forEach(r => r.addEventListener('change', () => { clearTimeout(t); t = setTimeout(() => ctx.state.pages.forEach(p => scanThumb(p, ctx)), 50); }));
    $('#eraseHands').addEventListener('change', () => { ctx.state.prevKey = null; scanFilterPreviews(ctx); });
    scanDock(ctx);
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
    await libSave(ctx, name, canvases);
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
    // chuẩn bị sẵn ảnh JPG cho nút "Lưu vào thư viện Ảnh" (iPhone cần có file sẵn ngay lúc bấm)
    window.DUN_PHOTOS = null;
    if (navigator.canShare) {
      const jpgs = imgs.filter(x => /\.jpe?g$/i.test(x.name));
      const ph = jpgs.length ? jpgs : await Promise.all(canvases.map(async (c, i) => ({ blob: await canvasToBlob(c, 'image/jpeg', Q.q), name: canvases.length > 1 ? `${name}-trang-${i + 1}.jpg` : `${name}.jpg` })));
      window.DUN_PHOTOS = ph.map(x => new File([x.blob], x.name, { type: 'image/jpeg' }));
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
