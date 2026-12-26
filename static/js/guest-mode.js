/* Browser-only guest profiles. Never creates an account or a server token. */
(function () {
  'use strict';
  var PROFILE = 'temporal_guest_profile_v1';
  var ACTIVE = 'temporal_guest_active';
  var profile;
  function isActive() {
    try {
      return localStorage.getItem(ACTIVE) === '1' && !localStorage.getItem('token') && !sessionStorage.getItem('to_token');
    } catch (_) { return false; }
  }
  function load() {
    if (profile) return profile;
    var saved;
    try { saved = JSON.parse(localStorage.getItem(PROFILE) || 'null'); } catch (_) {}
    profile = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    profile.username = 'Khách';
    profile.is_admin = false;
    profile.xp = Number.isFinite(profile.xp) && profile.xp >= 0 ? profile.xp : 120;
    profile.free_left = Number.isInteger(profile.free_left) && profile.free_left >= 0 ? profile.free_left : 5;
    profile.played = profile.played && typeof profile.played === 'object' ? profile.played : {};
    profile.journal = Array.isArray(profile.journal) ? profile.journal : [];
    profile.event_progress = profile.event_progress && typeof profile.event_progress === 'object' ? profile.event_progress : {};
    return profile;
  }
  function save() {
    var p = load();
    p.xp = window.xp;
    p.free_left = window.freeLeft;
    try { localStorage.setItem(PROFILE, JSON.stringify(p)); }
    catch (_) { if (window.toast) toast('Không thể lưu tiến độ khách. Hãy kiểm tra bộ nhớ trình duyệt.'); }
    if (window.syncHud) syncHud();
  }
  function checkAuth() {
    var p = load();
    window.xp = p.xp;
    window.freeLeft = p.free_left;
    document.body.classList.add('logged-in', 'guest-mode');
    document.getElementById('s-auth').classList.remove('active');
    document.getElementById('user-info-nav').style.display = 'flex';
    document.getElementById('nav-login-link').style.display = 'none';
    ['nav-username', 'side-username', 'journal-current-user'].forEach(function (id) {
      var node = document.getElementById(id);
      if (node) node.textContent = 'Khách';
    });
    if (!document.querySelector('.screen.active')) document.getElementById('s-landing').classList.add('active');
    if (window.syncHud) syncHud();
    if (window._runPendingRouteIfReady) setTimeout(function () { window._runPendingRouteIfReady(); }, 0);
  }
  window.temporalGuest = { isActive: isActive, checkAuth: checkAuth };
  window.startGuestPlay = function () {
    try {
      localStorage.setItem(ACTIVE, '1');
      localStorage.setItem(PROFILE, JSON.stringify(load()));
    } catch (_) {
      document.getElementById('guest-play-note').textContent = 'Hãy cho phép lưu dữ liệu trên trình duyệt để chơi bằng hồ sơ khách.';
      return;
    }
    if (!isActive()) { localStorage.removeItem(ACTIVE); return; }
    checkAuth();
    if (window.toast) toast('Chào bạn! Tiến độ khách được lưu trên trình duyệt này.');
  };
  function log(entry) {
    if (!entry) return;
    var p = load();
    var item = Object.assign({}, entry, { time: new Date().toISOString() });
    p.journal.unshift(item);
    if (entry.eventId) {
      var old = p.event_progress[entry.eventId] || {};
      p.event_progress[entry.eventId] = { completed: old.completed === true || entry.type === 'complete', lastType: entry.type, time: item.time };
    }
    save();
    window.dispatchEvent(new CustomEvent('journey-progress-updated'));
  }
  function escape(value) {
    return String(value || '').replace(/[&<>"']/g, function (c) { return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; });
  }
  function renderHistory() {
    var p = load();
    var list = document.getElementById('journal-history-list');
    if (list) list.innerHTML = p.journal.length ? p.journal.map(function (entry) {
      return '<article class="journal-item"><div class="journal-item-top"><div class="journal-item-title">' + escape(entry.title) + '</div><div class="journal-item-xp">' + escape(entry.xpDelta > 0 ? '+' + entry.xpDelta + ' XP' : '') + '</div></div><div class="journal-item-meta">' + escape(entry.details) + '</div><div class="journal-item-meta">' + escape(window.formatJournalTime ? formatJournalTime(entry.time) : entry.time) + '</div></article>';
    }).join('') : '<div class="journal-empty">Chưa có hoạt động. Hãy bắt đầu một hành trình!</div>';
    var stats = document.getElementById('journal-stats-summary');
    if (stats) stats.innerHTML = [['Tổng hoạt động', p.journal.length], ['Hoàn thành', p.journal.filter(function (e) { return e.type === 'complete'; }).length], ['Đã lưu', p.journal.filter(function (e) { return e.type === 'bookmark'; }).length], ['Ghi điểm', p.journal.filter(function (e) { return e.xpDelta > 0; }).length]].map(function (s) { return '<div class="journal-card"><div class="journal-kicker">' + s[0] + '</div><div class="journal-big">' + s[1] + '</div></div>'; }).join('');
  }
  function renderLeaderboard() {
    var board = document.getElementById('leaderboard-list');
    var summary = document.getElementById('journal-current-summary');
    if (board) board.innerHTML = '<div class="leaderboard-empty">Hồ sơ khách lưu riêng trên trình duyệt và không tham gia bảng xếp hạng tài khoản.</div>';
    if (summary) summary.textContent = 'Khách · ' + window.xp + ' XP · Lưu trên trình duyệt này';
  }
  // Install after the hosting adapter and account auth layer have initialized.
  document.addEventListener('DOMContentLoaded', function () {
    var handlers = {
      checkAuth: checkAuth,
      getCurrentUsername: function () { return 'Khách'; },
      getUserProfile: function () { var p = load(); return Object.assign({}, p, { freeLeft: p.free_left }); },
      getStoredUsers: function () { return {}; },
      loadCurrentUserState: checkAuth,
      persistCurrentProfile: save,
      persistCurrentProfile_local: save,
      _saveProfile: save,
      getPlayedCount: function (cat) { return Number(load().played[cat]) || 0; },
      recordPlay: function (cat) { var p = load(); p.played[cat] = (Number(p.played[cat]) || 0) + 1; save(); },
      consumeFreePlay: function () { if (window.freeLeft !== 99) window.freeLeft = Math.max(0, window.freeLeft - 1); save(); },
      logExperience: log,
      awardXp: function (amount, entry) {
        var delta = Math.max(0, Number(amount) || 0);
        window.xp += delta;
        log(Object.assign({ title: 'Nhận XP' }, entry || {}, { xpDelta: delta }));
      },
      redeemXP: function (cost) {
        var rewards = { 50: 3, 100: 8, 200: 99 };
        if (!Object.prototype.hasOwnProperty.call(rewards, cost) || window.xp < cost) { if (window.toast) toast('Không đủ XP để đổi lượt chơi.'); return; }
        window.xp -= cost;
        window.freeLeft = rewards[cost] === 99 || window.freeLeft === 99 ? 99 : window.freeLeft + rewards[cost];
        save();
        if (window.toast) toast('Đã đổi XP lấy lượt chơi.');
      },
      renderJournalHistory: renderHistory,
      renderLeaderboard: renderLeaderboard,
      renderJournalScreen: function () { renderHistory(); renderLeaderboard(); },
      handleLogout: function () {
        save();
        localStorage.removeItem(ACTIVE);
        document.body.classList.remove('guest-mode', 'logged-in');
        document.querySelectorAll('.screen').forEach(function (node) { node.classList.remove('active'); });
        document.getElementById('s-auth').classList.add('active');
        document.getElementById('user-info-nav').style.display = 'none';
        document.getElementById('nav-login-link').style.display = 'block';
        window.xp = 120; window.freeLeft = 5;
        if (window.syncHud) syncHud();
        if (window.switchAuth) switchAuth('login');
      },
      // Guest sessions never call account administration or paid-plan actions.
      activatePlan: function () { if (window.toast) toast('Hãy đăng nhập bằng tài khoản để sử dụng tính năng này.'); }
    };
    Object.keys(handlers).forEach(function (name) {
      var original = window[name];
      window[name] = function () {
        if (isActive()) return handlers[name].apply(this, arguments);
        if (typeof original === 'function') return original.apply(this, arguments);
      };
    });
    ['handleLogin', 'handleRegister'].forEach(function (name) {
      var original = window[name];
      window[name] = function () {
        if (isActive()) {
          save();
          localStorage.removeItem(ACTIVE);
          document.body.classList.remove('guest-mode', 'logged-in');
        }
        return original.apply(this, arguments);
      };
    });
    if (isActive()) checkAuth();
  });
})();
