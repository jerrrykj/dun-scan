/* Dun Scan · bộ biểu tượng nét mảnh (lưới 24, nét 1.75), một kiểu duy nhất cho cả trang */
'use strict';
const ICON_PATHS = {
  arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  sliders: '<path d="M4 7h10"/><path d="M18 7h2"/><circle cx="16" cy="7" r="2"/><path d="M4 17h4"/><path d="M12 17h8"/><circle cx="10" cy="17" r="2"/>',
  wand: '<path d="m15 4 5 5L9 20H4v-5L15 4Z"/><path d="m12 7 5 5"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  rotate: '<path d="M21 12a9 9 0 1 1-9-9c2.5 0 4.9 1 6.7 2.7L21 8"/><path d="M21 3v5h-5"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  switch: '<path d="M11 19H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/><path d="M13 5h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-5"/><circle cx="12" cy="12" r="3"/><path d="m18 22-3-3 3-3"/><path d="m6 2 3 3-3 3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.5 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  phone: '<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  auto: '<circle cx="12" cy="12" r="9"/><path d="m9 16 3-8 3 8"/><path d="M10.1 13.5h3.8"/>',
  save: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><path d="m6 6 2 2M16 16l2 2M6 18l2-2M16 8l2-2"/>',
  full: '<rect width="18" height="18" x="3" y="3" rx="2"/>',
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
};
function ICON(name, cls = '') {
  return `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
}

/* Biểu tượng file có màu: PDF đỏ, Word xanh dương, Excel xanh lá, PowerPoint cam, ảnh tím, HWP xanh ngọc */
const FILE_KINDS = {
  pdf: ['PDF', '#D93A36'], doc: ['W', '#1F5FB8'], xls: ['X', '#1F7A3F'], ppt: ['P', '#D0562A'], jpg: ['JPG', '#6A4BC4'], png: ['PNG', '#6A4BC4'],
  img: ['IMG', '#6A4BC4'], hwp: ['한', '#0F7A66'], txt: ['TXT', '#5E6470'], zip: ['ZIP', '#B07214'], ocr: ['OCR', '#D93A36'],
};
function FILE_BADGE(kind, cls = '') {
  if (kind === 'cam') return `<span class="fbadge cam ${cls}" aria-hidden="true">${ICON('camera')}</span>`;
  const [t, c] = FILE_KINDS[kind] || ['?', '#5E6470'];
  return `<span class="fbadge ${cls}" style="--fc:${c}" aria-hidden="true">${t}</span>`;
}
/* luồng từ → sang của từng công cụ */
const TOOL_FLOW = {
  scan: [['cam'], ['pdf', 'doc', 'jpg']], 'word-to-pdf': [['doc'], ['pdf']], 'pdf-to-word': [['pdf'], ['doc']], hwp: [['hwp'], ['pdf', 'doc']],
  'excel-to-pdf': [['xls'], ['pdf']], 'pdf-to-excel': [['pdf'], ['xls']], 'ppt-to-pdf': [['ppt'], ['pdf']], 'pdf-to-ppt': [['pdf'], ['ppt']],
  ocr: [['jpg'], ['txt']], 'img-to-pdf': [['jpg'], ['pdf']], 'pdf-to-img': [['pdf'], ['jpg']], translate: [['pdf'], ['doc']], summarize: [['pdf'], ['txt']],
};
function TOOL_BADGES(id) {
  const f = TOOL_FLOW[id];
  if (!f) return `<span class="tflow">${FILE_BADGE('pdf')}</span>`;
  return `<span class="tflow">${f[0].map(k => FILE_BADGE(k)).join('')}${ICON('arrow')}${f[1].map(k => FILE_BADGE(k)).join('')}</span>`;
}
