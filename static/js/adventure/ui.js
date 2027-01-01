const icons = {
  book: 'M12 6C8 3 5 3 2 4v15q5-2 10 1 5-3 10-1V4q-5-2-10 2v14 M6 9l2 .4M16 9l2-.4M6 13l2 .4M16 13l2-.4',
  bag: 'M5 8a7 7 0 0 1 14 0l2 11q0 2-2 2H5q-2 0-2-2L5 8ZM9 4V2h6v2M7 19v-6h10v6M7 9h10',
  pause: 'M8 5v14m8-14v14',
  camera: 'M3 7h4l2-3h6l2 3h4q1 0 1 1v11H2V8q0-1 1-1M16 13a4 4 0 1 1 -8 0 4 4 0 1 1 8 0',
  exit: 'M10 5l-7 7 7 7M3 12h18',
  run: 'M16 4a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 1 1 3.2 0M3 11l4-5 6 2 4 4 4-1M13 8l-3 6 5 2 1 6M10 14l-3 5-5 1',
  compass: 'M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20M16 8l-2 6-6 2 2-6z',
  sea: 'M2 9Q6 5 10 9T18 9L22 7M2 14Q6 10 10 14T18 14L22 12M2 19Q6 15 10 19T18 19L22 17',
  forest: 'M2 20 10 5l8 15ZM14 12l3-5 6 13h-5M8 10l2 2 2-2',
  eggs: 'M17 14a5 6 0 1 1-10 0C7 10 10 4 12 4s5 6 5 10ZM7 18C1 18 1 9 5 7l3 2M17 18c6 0 6-9 2-11l-3 2',
  star: 'M12 1 15 9 23 12 15 15 12 23 9 15 1 12 9 9Z',
  arrow: 'M3 12h17m-6-6 6 6-6 6',
};
export const icon = (k) =>
  `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[k]}"/></svg>`;
export const btn = (cmd, txt, cls = '') => `<button class="${cls}" data-cmd="${cmd}">${txt}</button>`;
export const round = (cmd, label, k = cmd) =>
  `<button data-cmd="${cmd}" class="round" aria-label="${label}" title="${label}">${icon(k)}</button>`;
export function emblem() {
  const spikes = Array.from(
    { length: 16 },
    (_, i) =>
      `<path transform="rotate(${i * 22.5})" d="M-5 -11 L0 -25 L5 -11Z" fill="currentColor"/><path transform="rotate(${i * 22.5})" d="M-4 -30 L0 -26 L4 -30Z" fill="currentColor"/>`,
  ).join('');
  return `<svg class="seal" viewBox="-34 -34 68 68"><circle r="33" stroke="currentColor" fill="none"/><circle r="31" stroke="currentColor" fill="none"/><circle r="13" fill="currentColor"/>${spikes}</svg>`;
}
export function layout(c) {
  return `<canvas class="canvas"></canvas><div class="shade"></div>
 <section class="hud" hidden>
  <aside><small>${c.title}</small><strong></strong><div class="line"><i></i></div><span></span></aside>
  <nav>${round('journal', 'Nhật ký (J)', 'book')}${round('bag', 'Túi vật phẩm (B)')}${round('pause', 'Tạm dừng (Esc)')}</nav>
  <div class="radar"><canvas width="260" height="260"></canvas><b>B</b></div>
  <div class="pin"></div>
  <div class="keys"><kbd>W A S D</kbd> Di chuyển 　<kbd>Shift</kbd> Chạy 　Kéo chuột để xoay</div>
  <div class="joy"><i></i></div>
  <div class="actions">${round('camera', 'Đổi góc nhìn')}${round('run', 'Giữ để chạy')}${btn('interact', 'Tương tác', 'action')}</div>
 </section><div class="intro" hidden><small>${c.chapter}</small><h1>${c.title}</h1></div>
 <div class="flare" hidden></div><section class="panel" hidden></section><p class="notice" role="status" hidden></p>`;
}
export function selection(c, save, avatar) {
  return `<div class="select"><div class="brand">${emblem()} TEMPORAL ODYSSEY</div>
 <div class="selection-copy"><small>HÀNH TRÌNH 01　/　HUYỀN THOẠI</small>
 <h1>Huyền thoại<br><em>Rồng Tiên</em></h1>
 <p>Lần theo dấu chân Lạc Long Quân và Âu Cơ.<br>Khôi phục ba mảnh ký ức về nguồn cội.</p>
 <span class="label">Chọn người du hành</span><div class="pick">${['male', 'female'].map((k, i) => `<button aria-pressed="${k === avatar}" data-cmd="${k}"><i class="face ${k}"></i>${i ? 'Nữ' : 'Nam'}<b>${k === avatar ? '✓' : ''}</b></button>`).join('')}</div>
 ${btn('begin', (save.state.avatar ? 'Tiếp tục hành trình' : 'Bước qua cánh cổng') + icon('arrow'), 'primary begin')}
 ${save.importable ? btn('import', 'Dùng nhân vật & vị trí khách', 'quiet') : ''}
 </div><footer>${btn('exit', icon('exit') + ' Bản đồ', 'quiet')}<span>Truyền thuyết dân gian · Hình ảnh tái dựng</span></footer></div>`;
}
export function cards(c, state) {
  return (
    '<div class="cards">' +
    c.cards
      .map(
        (o) =>
          `<section class="${o.symbol}">${icon(o.symbol)}<b>${state.completed ? o.name : 'Chưa mở'}</b><span>${state.completed ? o.text : 'Giải thử thách'}</span></section>`,
      )
      .join('') +
    '</div>'
  );
}
export function dialog(title, body, buttons, kicker = 'HUYỀN THOẠI RỒNG TIÊN') {
  return `<article><small>${kicker}</small><h2>${title}</h2>${body}<div class="buttons">${buttons}</div></article>`;
}
