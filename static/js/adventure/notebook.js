import { assessment, inventory, chapterStep } from './study.js';
import { btn, dialog, icon } from './ui.js';
const fold = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd');
const list = (rows) => '<div class="sheets">' + rows.join('') + '</div>';
export function source(c, k) {
  const f = c.facts[k];
  if (!f) return '';
  const ref = f.page
    ? [f.book, f.volume, f.section, f.chapter, 'tờ ' + f.leaf, 'trang ' + f.page + ' PDF'].join(' · ')
    : f.book + ' · ' + f.chapter;
  return (
    '<details class="citation"><summary>Xem nguồn · ' +
    (f.page ? 'tờ ' + f.leaf + ' · tr. ' + f.page : 'Thiết kế trò chơi') +
    '</summary><p>' +
    ref +
    '</p><p>' +
    f.part +
    ' · ' +
    f.review +
    '</p>' +
    (f.page
      ? '<p>' + c.edition.summary + '</p><p>Tra bản điện tử 739 trang, mở trang ' + f.page + '.</p>'
      : '') +
    '</details>'
  );
}
export function card(c, k) {
  const f = c.facts[k];
  return (
    '<section class="leaf-card"><small>' +
    f.type +
    '</small><h3>' +
    f.title +
    '</h3><p>' +
    f.text +
    '</p>' +
    source(c, k) +
    '</section>'
  );
}
export function promptFilm(c) {
  return (
    '<p>Hãy để ý ba chi tiết khi xem phim.</p><ol><li>Ai là cha của Lạc Long Quân?</li><li>Vì sao hai người chia tay?</li><li>Người con trưởng sau đó trở thành ai?</li></ol>' +
    source(c, 'KT09')
  );
}
export function filmNote(c) {
  return (
    '<p>Trong cách kể dân gian, các con theo cha xuống biển. Khi dẫn bản sử, hãy phân biệt cách kể này với lời ghi về miền Nam và dị bản Nam Hải.</p>' +
    card(c, 'KT09') +
    card(c, 'KT06')
  );
}
export function lesson(c, s, step, reviewKey) {
  const q = c.questions[reviewKey || step.key],
    i = step.keys.indexOf(q.id);
  let lead = '';
  if (step.kind === 'reader' && step.id === 'comment') lead = card(c, 'KT11') + card(c, 'KT13');
  if (step.id === 'bridge') lead = card(c, 'KT12');
  if (step.id === 'eggs' && i === 0)
    lead =
      '<div class="pair"><p>Chính văn kể về trăm con trai.</p><p>Phần tục truyền kể về trăm trứng.</p></div>';
  if (step.kind === 'match') {
    const tags = step.keys
      .slice(0, i)
      .map((k) => c.questions[k])
      .map((o) => '<span>✓ ' + o.choices[o.correct] + '</span>')
      .join('');
    lead = '<div class="tokens">' + tags + '<span>◇ Chọn thẻ</span></div>';
  }
  const seq = step.kind === 'sequence';
  if (seq && q.correct)
    lead =
      '<ol class="order">' +
      q.choices
        .slice(0, q.correct)
        .map((x) => '<li>' + x + '</li>')
        .join('') +
      '</ol>';
  const choices = q.choices.map((t, j) => ({ t, j })).filter((o) => !seq || o.j >= q.correct);
  // Keep a stable, non-chronological layout for remaining timeline cards.
  if (seq) choices.sort((a, b) => [3, 5, 0, 2, 1, 4][a.j] - [3, 5, 0, 2, 1, 4][b.j]);
  else
    for (let j = choices.length - 1; j > 0; j--) {
      let u = Math.floor(Math.random() * (j + 1));
      [choices[u], choices[j]] = [choices[j], choices[u]];
    }
  const rows = choices
    .map(({ t, j }, v) =>
      btn('pick:' + q.id + ':' + j, '<b>' + String.fromCharCode(65 + v) + '</b>' + t),
    )
    .join('');
  return dialog(
    step.name,
    lead + '<p class="ask">' + q.prompt + '</p><div class="choices">' + rows + '</div>',
    btn('resume', 'Lưu và trở lại làng', 'quiet'),
    (step.kind === 'sequence'
      ? 'DÒNG CHUYỆN'
      : step.kind === 'sort'
        ? 'PHÂN LOẠI'
        : step.kind === 'match'
          ? 'GHÉP THẺ'
          : step.kind === 'compare'
            ? 'ĐỐI CHIẾU'
            : 'CHƯƠNG 01') +
      '　·　' +
      (i + 1) +
      ' / ' +
      step.keys.length,
  );
}
export function report(c, s) {
  const a = assessment(c, s);
  const row = (label, value) =>
    '<div class="point"><strong>' + value + '</strong><span>' + label + '</span></div>';
  return (
    '<div class="scores">' +
    row('Đầu chương', a.before) +
    row('Cuối chương', a.after) +
    row('Sau luyện lại', a.practice) +
    '</div><p>Thay đổi lần đầu ' +
    (a.after >= a.before ? '+' : '') +
    (a.after - a.before) +
    ' điểm trên thang 100. XP được tính riêng.</p>' +
    '<div class="rubric"><div><span>Tiêu chí</span><span>Đầu</span><span>Cuối</span><span>Ôn</span></div>' +
    c.groups
      .map(([label, w], i) => {
        const score = (id, attempt) => {
          const q = c.questions[c.plan.find((t) => t.id === id).keys[i]];
          return s.study.answers[q.id]?.[attempt] === q.correct ? w : 0;
        };
        return (
          '<div><span>' +
          label +
          ' · ' +
          w +
          '%</span><b>' +
          score('pre', 'first') +
          '</b><b>' +
          score('post', 'first') +
          '</b><b>' +
          score('post', 'last') +
          '</b></div>'
        );
      })
      .join('') +
    '</div>'
  );
}
export function nextReview(c, s, day) {
  const missed = assessment(c, s).missed.map((k) => c.questions[k].source);
  const r = c.reviews.find((x) => x.day === day);
  return r.keys
    .slice()
    .sort(
      (a, b) =>
        Number(missed.includes(c.questions[b].source)) - Number(missed.includes(c.questions[a].source)),
    )
    .find((k) => s.study.answers[k]?.last !== c.questions[k].correct);
}
export function notebook(c, s, screen, query) {
  function show(title, body, buttons = '', tag = 'SỔ TAY DU HÀNH　/　01') {
    screen(
      'notes',
      dialog(
        title,
        body,
        buttons + btn('journal', 'Sổ tay') + btn('resume', 'Trở lại làng', 'primary'),
        tag,
      ),
    );
  }
  const cards = (keys) => list(keys.map((k) => card(c, k)));
  const sections = [
    'Nhân vật',
    'Quan hệ',
    'Dòng chuyện',
    'Biểu tượng',
    'Ghi chép sử liệu',
    'Lời bình sử thần',
    'Cách đọc nguồn',
    'Câu đã làm sai',
    'Lịch ôn tập',
  ];
  function home() {
    const step = chapterStep(c, s);
    screen(
      'journal',
      dialog(
        'Sổ tay du hành',
        '<p>' +
          step.name +
          ' · Phim ' +
          Math.min(100, Math.floor((s.watched / c.video.duration) * 100)) +
          '% · ' +
          s.found.length +
          '/3 ký ức</p><div class="tabs">' +
          sections.map((n, i) => btn('page:' + i, '<b>0' + (i + 1) + '</b>' + n)).join('') +
          '</div><details><summary>Điều khiển và chú giải</summary><p>WASD để đi, Shift để chạy, kéo để xoay, E để đi theo gợi ý, J mở sổ tay, B mở bộ sưu tập. Trên điện thoại, kéo cần trái và vuốt cảnh. Vòng vàng trên bản đồ là điểm cần đến.</p><p>Nhân vật dẫn đường và cảnh quan là sáng tạo của trò chơi. Lời kể huyền sử cần được đọc cùng với chú thích và chứng cứ độc lập.</p></details>',
        btn('resume', 'Trở lại', 'primary') +
          btn('bag', 'Bộ sưu tập') +
          (s.viewed || step.id === 'film' ? btn('watch', 'Mở phim') : '') +
          (s.completed ? btn('result', 'Báo cáo') : ''),
        'TEMPORAL ODYSSEY　·　CHƯƠNG 01',
      ),
    );
  }
  function page(i) {
    const title = sections[i];
    if (i === 0) return show(title, cards(['KT01', 'KT03', 'KT05', 'KT10', 'KT12']));
    if (i === 1)
      return show(
        title,
        '<div class="family"><div><b>Kinh Dương Vương</b><b>Đế Lai</b></div><div><span>↓</span><span>↓</span></div><div><b>Lạc Long Quân</b><b>Âu Cơ</b></div><p>↓　Trăm người con　↓</p><b>Con trưởng · Hùng Vương</b></div>' +
          cards(['KT04', 'KT05', 'KT06', 'KT10']),
      );
    if (i === 2)
      return show(
        title,
        '<ol>' +
          c.questions.t0.choices
            .map((t, j) => '<li>' + t + source(c, c.questions['t' + j].source) + '</li>')
            .join('') +
          '</ol>',
      );
    if (i === 3) return show(title, cards(['KT07', 'EGG', 'KIN']));
    if (i === 4) {
      show(
        title,
        '<p>' +
          c.edition.summary +
          '</p><label class="search">Tra cứu trong chương<input type="search" maxlength="140" placeholder="Thử “Nam Hải” hoặc “Sùng Lãm”"></label><div class="hits"></div>',
      );
      const input = query('.search input'),
        out = query('.hits');
      function search() {
        const terms = fold(input.value).trim().split(/\s+/).filter(Boolean);
        const matches = Object.values(c.facts)
          .filter((f) => f.page)
          .map((f) => {
            const t = fold([f.id, f.title, f.text, f.chapter, f.tags, f.leaf].join(' '));
            return { f, score: terms.filter((w) => w.length > 1 && t.includes(w)).length };
          })
          .filter((o) => !terms.length || o.score >= Math.max(1, Math.ceil(terms.length * 0.4)))
          .sort((a, b) => b.score - a.score);
        out.innerHTML = matches.length
          ? cards(matches.slice(0, terms.length ? 4 : 20).map((o) => o.f.id))
          : '<p>Sổ tay chưa có đủ căn cứ cho nội dung này. Hãy thử tên nhân vật hoặc một cụm từ khác.</p>';
      }
      input.oninput = search;
      search();
      return;
    }
    if (i === 5) return show(title, cards(['KT11', 'KT13']));
    if (i === 6) return show(title, cards(['KT06', 'KT09', 'DATE', 'BACH', 'KT13', 'GAME']));
    if (i === 7) {
      const missed = assessment(c, s).missed;
      return show(
        title,
        missed.length
          ? missed
              .map((k) => {
                const q = c.questions[k],
                  a = s.study.answers[k];
                return (
                  '<details><summary>' +
                  q.prompt +
                  '</summary><p>Lần đầu chọn “' +
                  q.choices[a.first] +
                  '”. Đáp án gợi ý là “' +
                  q.choices[q.correct] +
                  '”.</p><p>Số lần trả lời · ' +
                  a.count +
                  '</p>' +
                  card(c, q.source) +
                  '</details>'
                );
              })
              .join('')
          : '<p>Chưa có câu trả lời sai.</p>',
      );
    }
    if (i === 8) {
      if (!s.completed)
        return show(
          title,
          '<p>Sau khi hoàn thành, bạn có thể quay lại sau 1, 3 và 7 ngày để ôn tập. Không cần bật thông báo.</p>',
        );
      return show(
        title,
        c.reviews
          .map(({ day }, j) => {
            const date = new Date(s.study.finishedAt + day * 86400000),
              k = nextReview(c, s, day);
            return (
              '<section class="leaf-card"><h3>Ngày ' +
              day +
              ' · ' +
              ['Nhân vật', 'Trình tự', 'Ý nghĩa và nguồn'][j] +
              '</h3><p>' +
              date.toLocaleString('vi-VN') +
              '</p>' +
              (!k
                ? '✓ Đã ôn'
                : Date.now() >= date.getTime()
                  ? btn('review:' + day, 'Ôn ngay', 'primary')
                  : 'Mở theo lịch') +
              '</section>'
            );
          })
          .join('') + '<p>Những chủ đề từng làm sai được ưu tiên trong mỗi lượt ôn.</p>',
        btn('page:7', 'Xem câu sai'),
      );
    }
  }
  function bag() {
    const owned = inventory(c, s);
    show(
      'Bộ sưu tập',
      '<p>' +
        owned.length +
        '/8 vật phẩm biểu tượng · Hư cấu gameplay</p>' +
        list(
          owned.map(
            (o) =>
              '<details><summary>' +
              icon('star') +
              ' ' +
              o.name +
              '</summary>' +
              card(c, o.source) +
              '</details>',
          ),
        ) +
        (s.completed
          ? ''
          : '<p>Khôi phục ba mảnh trong làng, trên núi và bên biển. Bốn thẻ và huy hiệu sẽ mở khi hoàn thành chương.</p>') +
        (s.legacy
          ? '<p>Kỷ vật từ bản trước · ' +
            s.legacy.found.length +
            ' mảnh, ' +
            s.legacy.cards.length +
            ' thẻ. XP cũ vẫn được giữ.</p>'
          : ''),
    );
  }
  return { home, page, bag };
}
