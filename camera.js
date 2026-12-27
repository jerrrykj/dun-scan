/* Dun Scan · Màn chụp toàn màn hình (điện thoại và máy tính dùng chung, chỉ khác bố cục)
   - khung viền tự nhận ngay trên hình camera
   - đèn flash, tự chụp khi giữ yên
   - chụp xong: báo lỗi (mờ, tối, lóa, không thấy viền), kéo 4 góc để sửa vùng cắt, chụp lại
   - nút Lưu về máy */
'use strict';

function openScanner(ctx, { replace } = {}) {
  if ($('.scanner')) return;
  const prefs = JSON.parse(localStorage.getItem('dun-cam') || '{}');
  const el = document.createElement('div');
  el.className = 'scanner';
  el.innerHTML = `
    <div class="sc-top">
      <button type="button" class="sc-ico" data-a="close" title="Đóng" aria-label="Đóng">${ICON('x')}</button>
      <span class="sc-title">${replace ? 'Chụp lại trang' : 'Scan tài liệu'}</span>
      <button type="button" class="sc-ico" data-a="flash" title="Đèn flash">${ICON('zap')}<small>Tắt</small></button>
      <button type="button" class="sc-ico" data-a="auto" title="Tự chụp khi giữ yên">${ICON('auto')}<small>Tự chụp</small></button>
      <button type="button" class="sc-ico" data-a="switch" title="Đổi camera" aria-label="Đổi camera">${ICON('switch')}<small>Đổi</small></button>
    </div>
    <div class="sc-view">
      <video playsinline autoplay muted></video>
      <svg class="sc-overlay"><polygon></polygon></svg>
      <div class="sc-beam" aria-hidden="true"></div>
      <div class="sc-hint">Đang mở camera…</div>
      <div class="sc-shutter-flash"></div>
    </div>
    <div class="sc-bottom">
      <div class="sc-left"><button type="button" class="sc-tray" data-a="view" title="Xem các trang đã chụp" aria-label="Xem các trang đã chụp"><span class="sc-tray-img"></span><b class="sc-count"></b></button>
        <button type="button" class="sc-gallery" data-a="gallery" title="Chọn ảnh đã chụp trước">${ICON('image')}<small>Thư viện</small></button>
        <input type="file" accept="image/*,.heic,.heif" ${replace ? '' : 'multiple'} hidden></div>
      <button type="button" class="sc-shot" data-a="shot" title="Chụp" aria-label="Chụp"><span></span></button>
      <button type="button" class="sc-save" data-a="save">${ICON('save')}Lưu</button>
    </div>
    <div class="sc-review" hidden>
      <div class="sc-issues"></div>
      <div class="sc-stage crop-stage"></div>
      <p class="sc-tip">Kéo 4 góc tròn vào đúng 4 góc tờ giấy nếu khung chưa khớp.</p>
      <div class="sc-review-bar">
        <button type="button" class="btn" data-a="retake">${ICON('undo')}Chụp lại</button>
        <button type="button" class="btn small" data-a="rauto">${ICON('scan')}Tự nhận viền</button>
        <button type="button" class="btn small" data-a="rfull">${ICON('full')}Cả ảnh</button>
        <button type="button" class="btn primary" data-a="accept">${ICON('check')}Dùng trang này</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  document.body.classList.add('scanner-open');
  const video = $('video', el), svg = $('.sc-overlay', el), poly = $('polygon', svg), hint = $('.sc-hint', el);
  let stream = null, track = null, facing = prefs.facing || 'environment', torch = false, auto = !!prefs.auto;
  let timer = null, lastQ = null, stableSince = 0, busy = false, editor = null, pending = null, closed = false, count = 0;

  const say = (t, cls = '') => { hint.textContent = t; hint.className = 'sc-hint ' + cls; };
  const savePrefs = () => localStorage.setItem('dun-cam', JSON.stringify({ facing, auto }));
  const setAutoBtn = () => { const b = $('[data-a=auto]', el); b.classList.toggle('on', auto); };
  const setFlashBtn = () => { const b = $('[data-a=flash]', el); b.classList.toggle('on', torch); $('small', b).textContent = torch ? 'Bật' : 'Tắt'; };
  setAutoBtn();
  if (!replace && ctx.state.pages.length) $('.sc-count', el).textContent = ctx.state.pages.length;

  const stopCam = () => { clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); stream = track = null; };
  const startCam = async () => {
    stopCam(); torch = false; setFlashBtn();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false });
    } catch (e) {
      say(location.protocol !== 'https:' && location.hostname !== 'localhost' ? 'Camera chỉ chạy trên link https.' : 'Không mở được camera. Hãy cho phép quyền camera trong trình duyệt.', 'bad');
      return;
    }
    if (closed) { stopCam(); return; }
    track = stream.getVideoTracks()[0];
    video.srcObject = stream;
    await video.play().catch(() => {});
    await new Promise(r => video.videoWidth ? r() : video.addEventListener('loadedmetadata', r, { once: true }));
    svg.setAttribute('viewBox', `0 0 ${video.videoWidth} ${video.videoHeight}`);
    timer = setInterval(liveDetect, 280);
  };

  /* Nhận viền liên tục trên hình camera */
  const probe = document.createElement('canvas');
  function liveDetect() {
    if (busy || !el.isConnected || !$('.sc-review', el).hidden || !video.videoWidth) return;
    const s = 360 / Math.max(video.videoWidth, video.videoHeight);
    probe.width = Math.round(video.videoWidth * s); probe.height = Math.round(video.videoHeight * s);
    const g = probe.getContext('2d', { willReadFrequently: true }); g.drawImage(video, 0, 0, probe.width, probe.height);
    const q = detectDocument(probe);
    // độ sáng trung bình để nhắc bật flash
    const d = g.getImageData(0, 0, probe.width, probe.height).data; let sum = 0;
    for (let i = 0; i < d.length; i += 16) sum += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    const mean = sum / (d.length / 16);
    if (!q) {
      poly.setAttribute('points', ''); lastQ = null; stableSince = 0;
      say(mean < 60 ? 'Hơi tối, nên bật flash' : 'Đưa cả tờ giấy vào khung hình', mean < 60 ? 'warn' : '');
      return;
    }
    const moved = lastQ ? Math.max(...q.map((p, i) => Math.hypot(p[0] - lastQ[i][0], p[1] - lastQ[i][1]))) : 1;
    lastQ = q;
    poly.setAttribute('points', q.map(([x, y]) => `${x * video.videoWidth},${y * video.videoHeight}`).join(' '));
    if (moved > 0.025) stableSince = 0; else if (!stableSince) stableSince = Date.now();
    const small = Math.abs(polyArea(q)) < 0.22;
    const ok = stableSince && !small;
    svg.classList.toggle('ok', !!ok);
    if (small) say('Đưa máy lại gần tờ giấy hơn', 'warn');
    else if (!stableSince) say('Giữ yên máy…');
    else if (auto) {
      const left = 1200 - (Date.now() - stableSince);
      say(left > 0 ? 'Giữ yên, đang tự chụp…' : 'Đang chụp…', 'good');
      if (left <= 0) shoot();
    } else say('Tốt rồi, bấm nút chụp', 'good');
  }

  /* Chụp: ưu tiên ảnh độ phân giải cao (ImageCapture), không có thì lấy khung hình video */
  async function grab() {
    if (window.ImageCapture && track && facing === 'environment') {
      try {
        const ic = new ImageCapture(track);
        const blob = await Promise.race([ic.takePhoto(torch ? { fillLightMode: 'flash' } : {}), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 3500))]);
        const img = await loadImage(blob);
        if (torch) track.applyConstraints({ advanced: [{ torch: true }] }).catch(() => {});
        return imageToCanvas(img, 4000);
      } catch {}
    }
    const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0);
    return c;
  }
  async function shoot() {
    if (busy || !video.videoWidth) return;
    busy = true; stableSince = 0;
    const f = $('.sc-shutter-flash', el); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(30);
    say('Đang xử lý…');
    await sleep(30);
    const base = await grab();
    const quad = detectDocument(base);
    const rep = scanIssues(base, quad);
    pending = { base, quad, issues: rep.issues };
    busy = false;
    // ảnh tốt: lưu luôn và chụp tiếp; chỉ dừng lại khi ảnh có thể bị hư
    if (!rep.issues.length) return accept();
    navigator.vibrate?.([60, 80, 60]);
    showReview();
  }

  /* Màn xem lại sau khi chụp */
  function showReview() {
    const rv = $('.sc-review', el); rv.hidden = false; el.classList.add('reviewing');
    const iss = $('.sc-issues', rv);
    iss.innerHTML = pending.issues.length
      ? `<b>Trang này có thể bị lỗi:</b><ul>${pending.issues.map(i => `<li>${esc(i.t)}</li>`).join('')}</ul><span>Nên bấm <b>Chụp lại</b>.</span>`
      : `<b class="sc-okline">${ICON('check')}Ảnh rõ, đã tự khoanh vùng tờ giấy.</b>`;
    iss.className = 'sc-issues ' + (pending.issues.length ? 'bad' : 'good');
    editor?.destroy();
    editor = makeCropEditor($('.sc-stage', rv), pending.base, pending.quad || FULL_QUAD());
  }
  function hideReview() { $('.sc-review', el).hidden = true; el.classList.remove('reviewing'); editor?.destroy(); editor = null; }
  function accept() {
    const q = editor ? editor.get() : pending.quad;
    const issues = editor ? pending.issues.filter(i => i.k !== 'edge' && i.k !== 'small') : pending.issues; // người dùng đã tự khoanh vùng
    scanAddPage(ctx, pending.base, q && !isFull(q) ? q : (editor ? FULL_QUAD() : q), { replace, issues });
    pending = null; hideReview();
    count++;
    $('.sc-count', el).textContent = replace ? '' : ctx.state.pages.length;
    const last = ctx.state.pages[ctx.state.pages.length - 1];
    const tray = $('.sc-tray-img', el); tray.innerHTML = ''; if (last) tray.appendChild(scanProcess({ base: last.small, quad: last.quad, rot: 0 }, 'magic', 160));
    if (replace) return close();
    say('Đã lưu trang ' + ctx.state.pages.length + '. Chụp trang tiếp theo.', 'good');
  }

  async function toggleFlash() {
    const caps = track?.getCapabilities?.() || {};
    if (!caps.torch) {
      say('Máy hoặc trình duyệt này không cho web bật đèn flash. Hãy bật đèn pin của máy rồi chụp.', 'warn');
      return;
    }
    torch = !torch;
    try { await track.applyConstraints({ advanced: [{ torch }] }); } catch { torch = false; }
    setFlashBtn();
  }

  function close() {
    if (closed) return; closed = true;
    stopCam(); editor?.destroy(); el.remove(); document.body.classList.remove('scanner-open');
    if (history.state?.dunScanner) history.back();
    window.removeEventListener('popstate', onPop);
    scanRefresh(ctx);
    $('#scanGrid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const onPop = () => { if (!closed) { closed = true; stopCam(); editor?.destroy(); el.remove(); document.body.classList.remove('scanner-open'); scanRefresh(ctx); } };
  history.pushState({ dunScanner: true }, '');
  window.addEventListener('popstate', onPop);
  ctx.cleanup(() => { if (!closed) close(); });

  el.addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    if (a === 'close' || a === 'done') close();
    if (a === 'view' && ctx.state.pages.length) openPageViewer(ctx, ctx.state.pages.length - 1);
    if (a === 'shot') shoot();
    if (a === 'gallery') $('.sc-left input', el).click();
    if (a === 'flash') toggleFlash();
    if (a === 'auto') { auto = !auto; setAutoBtn(); savePrefs(); say(auto ? 'Tự chụp: BẬT — giữ yên máy là tự chụp' : 'Tự chụp: TẮT', 'good'); }
    if (a === 'switch') { facing = facing === 'environment' ? 'user' : 'environment'; savePrefs(); startCam(); }
    if (a === 'retake') { pending = null; hideReview(); say('Chụp lại nhé.'); }
    if (a === 'accept') accept();
    if (a === 'rauto') { const d = detectDocument(pending.base); if (d) editor.set(d); else say('Không tự nhận được viền, hãy kéo 4 góc bằng tay.', 'warn'); }
    if (a === 'rfull') editor.set(FULL_QUAD());
    if (a === 'save') {
      if (pending) accept();
      close();
      if (ctx.state.pages.length) setTimeout(() => $('#runBtn').click(), 150);
    }
  });
  /* Chọn ảnh có sẵn trong máy: 1 ảnh thì mở màn xem lại để chỉnh vùng, nhiều ảnh thì thêm hết (ảnh lỗi được đánh dấu) */
  $('.sc-left input', el).addEventListener('change', async e => {
    const files = [...e.target.files]; e.target.value = '';
    if (!files.length) return;
    busy = true;
    try {
      for (const [i, f] of files.entries()) {
        say(`Đang xử lý ảnh ${i + 1}/${files.length}…`);
        await sleep(20);
        const base = imageToCanvas(await loadAnyImage(f), 4000), quad = detectDocument(base);
        const issues = scanIssues(base, quad).issues;
        if (files.length === 1) { pending = { base, quad, issues }; busy = false; showReview(); return; }
        scanAddPage(ctx, base, quad, { issues });
      }
      $('.sc-count', el).textContent = ctx.state.pages.length;
      const bad = ctx.state.pages.slice(-files.length).filter(p => p.issues.length).length;
      say(`Đã thêm ${files.length} ảnh` + (bad ? ` · ${bad} ảnh có thể bị lỗi, xem ở danh sách trang` : ''), bad ? 'warn' : 'good');
    } catch (err) { say('Không mở được ảnh này: ' + (err.message || ''), 'bad'); }
    busy = false;
  });
  // phím tắt trên máy tính: Space/Enter = chụp, Esc = đóng
  el.tabIndex = -1; el.focus();
  el.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (!$('.sc-review', el).hidden) { pending = null; hideReview(); } else close(); }
    if ((e.key === ' ' || e.key === 'Enter') && $('.sc-review', el).hidden && !e.target.closest('button')) { e.preventDefault(); shoot(); }
  });
  startCam();
  return { el, shootFromCanvas: async c => { pending = { base: c, quad: detectDocument(c), issues: scanIssues(c, detectDocument(c)).issues }; showReview(); } };
}

/* ---------- Kết quả: nút Chia sẻ / Lưu vào máy (Ảnh, Tệp, Zalo…) ---------- */
(function addShareToResults() {
  const box = document.getElementById('results');
  if (!box || !navigator.canShare) return;
  new MutationObserver(() => {
    $$('.result', box).forEach(row => {
      if ($('.sharebtn', row)) return;
      const a = $('a[download]', row); if (!a) return;
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn small sharebtn'; btn.innerHTML = ICON('share') + 'Chia sẻ / Lưu';
      btn.onclick = async () => {
        try {
          const blob = await (await fetch(a.href)).blob();
          const file = new File([blob], a.download, { type: blob.type });
          if (!navigator.canShare({ files: [file] })) { a.click(); return; }
          await navigator.share({ files: [file], title: a.download });
        } catch (e) { if (e.name !== 'AbortError') a.click(); }
      };
      row.insertBefore(btn, a);
    });
  }).observe(box, { childList: true });
})();

/* ---------- Cài như app (PWA) ---------- */
(function pwa() {
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if ('serviceWorker' in navigator && (!local || /[?&]sw=1/.test(location.search))) navigator.serviceWorker.register('sw.js').catch(() => {});
  const btn = document.getElementById('installBtn'); if (!btn) return;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; btn.hidden = false; });
  if (ios && !standalone) btn.hidden = false;
  btn.onclick = async () => {
    if (deferred) { deferred.prompt(); await deferred.userChoice; deferred = null; btn.hidden = true; return; }
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="modal-box"><b>Cài Dun Scan lên màn hình chính</b>
      <ol class="install-steps"><li>Mở trang này bằng <b>Safari</b>.</li><li>Bấm nút <b>Chia sẻ</b> (ô vuông có mũi tên ⬆).</li><li>Chọn <b>Thêm vào MH chính</b> (Add to Home Screen).</li></ol>
      <div class="actions"><span style="flex:1"></span><button class="btn primary small" data-a="x">Đã hiểu</button></div></div>`;
    document.body.appendChild(m);
    m.onclick = e => { if (e.target.dataset.a === 'x' || e.target === m) m.remove(); };
  };
})();
