/* Temporal Odyssey — Static GitHub Pages + Google Apps Script Adapter
 * - Quiz questions & grading run instantly from ./data/quiz_bank.json
 * - Hash-safe SPA routing under /temporal-odyssey/
 * - Optional Google Apps Script (Google Sheets) backend when GAS_API_URL is set
 * - Automatic localStorage fallback when GAS_API_URL is empty
 */
(function () {
  'use strict';

  var QUIZ_BANK_URL = './data/quiz_bank.json';
  var SEEN_STORAGE_KEY = 'temporal_static_seen_quiz';
  var GAS_URL_STORAGE_KEY = 'temporal_gas_url';
  var TOKEN_KEY = 'token';
  var USER_KEY = 'temporal_currentUser';

  // Dán URL Web App của Google Apps Script (kết thúc bằng /exec) vào đây:
  var DEFAULT_GAS_API_URL = 'https://script.google.com/macros/s/AKfycbwfqbmg3ha_k4KTZGD2b7vnOILHks5pmwlAsnQwutxnDM60t3by-pHizYN87EKNgn4_NA/exec';

  function getGasUrl() {
    var fromWindow = (typeof window.GAS_API_URL === 'string') ? window.GAS_API_URL.trim() : '';
    var fromStorage = '';
    try { fromStorage = (localStorage.getItem(GAS_URL_STORAGE_KEY) || '').trim(); } catch (e) {}
    return fromWindow || DEFAULT_GAS_API_URL || fromStorage;
  }

  function hasGas() {
    return /^https:\/\/script\.google\.com\//.test(getGasUrl());
  }

  var _quizBankPromise = null;
  var _playedCache = {};
  var latest = null;

  window.__appConfig = {
    demo_mode: true,
    payment_live: false,
    static_pages: true,
    gas_enabled: hasGas()
  };

  // Expose helper to configure/test GAS URL from DevTools console if desired
  window.setGasApiUrl = function (url) {
    try {
      if (url) localStorage.setItem(GAS_URL_STORAGE_KEY, String(url).trim());
      else localStorage.removeItem(GAS_URL_STORAGE_KEY);
    } catch (e) {}
    window.__appConfig.gas_enabled = hasGas();
    return getGasUrl();
  };

  function jsonResponse(payload, status) {
    return new Response(JSON.stringify(payload), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
  }

  function getUsername() {
    try { return localStorage.getItem(USER_KEY) || ''; } catch (e) { return ''; }
  }

  function setAuth(token, username) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
      if (username) localStorage.setItem(USER_KEY, username);
      else localStorage.removeItem(USER_KEY);
    } catch (e) {}
  }

  function clearAuth() {
    latest = null;
    setAuth('', '');
    _playedCache = {};
  }

  function safeEscapeHtml(value) {
    if (typeof window.escapeHtml === 'function') return window.escapeHtml(value);
    return String(value || '').replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }

  async function callGas(action, payload) {
    var url = getGasUrl();
    if (!url) throw new Error('Chưa cấu hình URL Google Apps Script.');
    var res = await nativeFetch(url, {
      method: 'POST',
      // Use text/plain to prevent CORS preflight OPTIONS request on Google Apps Script
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: action,
        token: getToken(),
        payload: payload || {}
      })
    });
    var json = await res.json();
    if (!json || !json.ok) {
      var err = new Error((json && json.error) || 'Lỗi kết nối Google Apps Script.');
      err.status = (json && json.status) || 500;
      err.fallback = Boolean(json && json.fallback);
      if (err.status === 401 && action !== 'login') {
        clearAuth();
        if (typeof window.checkAuth === 'function') window.checkAuth();
      }
      throw err;
    }
    return json.data;
  }

  function loadQuizBank() {
    if (!_quizBankPromise) {
      _quizBankPromise = nativeFetch(QUIZ_BANK_URL)
        .then(function (res) {
          if (!res.ok) throw new Error('Không tải được ngân hàng câu hỏi tĩnh.');
          return res.json();
        })
        .catch(function (err) {
          _quizBankPromise = null;
          throw err;
        });
    }
    return _quizBankPromise;
  }

  function readSeenMap() {
    try {
      return JSON.parse(localStorage.getItem(SEEN_STORAGE_KEY) || '{}') || {};
    } catch (e) {
      return {};
    }
  }

  function writeSeenMap(map) {
    try {
      localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(map));
    } catch (e) { /* storage blocked */ }
  }

  function shuffle(arr) {
    var out = arr.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function resolveApiPath(input) {
    var raw = typeof input === 'string' ? input : (input && input.url ? input.url : '');
    if (!raw) return '';
    try {
      var parsed = new URL(raw, window.location.href);
      if (parsed.origin === window.location.origin && parsed.pathname.indexOf('/api/') === 0) {
        return parsed.pathname;
      }
      if (raw.indexOf('/api/') === 0) {
        return raw.split('?')[0];
      }
    } catch (e) {
      if (raw.indexOf('/api/') === 0) return raw.split('?')[0];
    }
    return '';
  }

  async function handleGetQuiz(eventId) {
    try {
      var bank = await loadQuizBank();
      var all = bank[eventId];
      if (!Array.isArray(all) || all.length === 0) {
        return jsonResponse({ detail: 'Chưa có câu hỏi cho sự kiện này' }, 404);
      }

      var seenMap = readSeenMap();
      var seenSet = new Set(Array.isArray(seenMap[eventId]) ? seenMap[eventId] : []);
      var unseen = all.filter(function (q) { return !seenSet.has(q.id); });
      if (unseen.length < Math.min(3, all.length)) {
        unseen = all;
        seenMap[eventId] = [];
        writeSeenMap(seenMap);
      }

      var selected = shuffle(unseen).slice(0, Math.min(3, unseen.length));
      var safeQuestions = selected.map(function (q) {
        return {
          id: q.id,
          q: q.q,
          opts: q.opts,
          difficulty: q.difficulty || 'medium'
        };
      });

      return jsonResponse({ event_id: eventId, questions: safeQuestions }, 200);
    } catch (err) {
      return jsonResponse({ detail: (err && err.message) || 'Lỗi tải câu hỏi tĩnh' }, 500);
    }
  }

  async function handleCheckQuiz(init) {
    try {
      var bank = await loadQuizBank();
      var body = {};
      if (init && typeof init.body === 'string') {
        body = JSON.parse(init.body || '{}');
      }
      var eventId = body.event_id;
      var answers = Array.isArray(body.answers) ? body.answers : [];
      var all = bank[eventId];
      if (!Array.isArray(all)) {
        return jsonResponse({ detail: 'Event không tồn tại' }, 404);
      }

      var qMap = {};
      all.forEach(function (q) { qMap[String(q.id)] = q; });

      var score = 0;
      var results = [];
      var askedIds = [];

      answers.forEach(function (ans) {
        var qid = ans && (ans.question_id !== undefined ? ans.question_id : ans.id);
        var selected = ans && ans.selected !== undefined ? Number(ans.selected) : -1;
        var q = qMap[String(qid)];
        if (q) {
          var isCorrect = selected === Number(q.ans);
          if (isCorrect) score += 1;
          askedIds.push(q.id);
          results.push({
            question_id: qid,
            selected: selected,
            correct_ans: q.ans,
            is_correct: isCorrect
          });
        }
      });

      var seenMap = readSeenMap();
      var seenList = Array.isArray(seenMap[eventId]) ? seenMap[eventId] : [];
      askedIds.forEach(function (id) {
        if (seenList.indexOf(id) === -1) seenList.push(id);
      });
      seenMap[eventId] = seenList;
      writeSeenMap(seenMap);

      var passed = score >= 2;

      // Best-effort log quiz attempt to Google Sheets when GAS is enabled & logged in
      if (hasGas() && getToken()) {
        callGas('quiz_log', {
          event_id: eventId,
          question_ids: askedIds,
          score: score,
          total: answers.length,
          passed: passed
        }).catch(function () {});
      }

      return jsonResponse({
        score: score,
        total: answers.length,
        passed: passed,
        results: results
      }, 200);
    } catch (err) {
      return jsonResponse({ detail: (err && err.message) || 'Lỗi chấm bài tĩnh' }, 500);
    }
  }

  // Keep original fetch for loading static assets, quiz_bank.json, and GAS endpoint
  var nativeFetch = window.fetch ? window.fetch.bind(window) : null;
  if (nativeFetch) {
    window.fetch = function (input, init) {
      var apiPath = resolveApiPath(input);
      if (!apiPath) {
        return nativeFetch(input, init);
      }

      var method = ((init && init.method) || 'GET').toUpperCase();

      // Persist the chosen avatar using the existing journal endpoint.
      // Never call XP or play-count handlers for a cosmetic preference.
      if (apiPath === '/api/journal' && method === 'POST' && hasGas()) {
        var journalBody = {};
        try { journalBody = JSON.parse((init && init.body) || '{}'); } catch (_) {}
        return callGas('journal_add', journalBody)
          .then(function (data) {
            if (latest && journalBody.entry_type === 'avatar') {
              try { latest.traveler = JSON.parse(journalBody.details); } catch (_) {}
            }
            return jsonResponse(data || {ok:true}, 200);
          })
          .catch(function (err) { return jsonResponse({detail:err.message},err.status || 503); });
      }

      if (apiPath === '/api/config') {
        return Promise.resolve(jsonResponse(window.__appConfig, 200));
      }
      if (apiPath === '/api/quiz/' + apiPath.slice('/api/quiz/'.length) && apiPath.indexOf('/api/quiz/') === 0 && apiPath !== '/api/quiz/check' && method === 'GET') {
        var eventId = decodeURIComponent(apiPath.slice('/api/quiz/'.length));
        return handleGetQuiz(eventId);
      }
      if (apiPath === '/api/quiz/check' && method === 'POST') {
        return handleCheckQuiz(init);
      }
      if (apiPath === '/api/chat' && method === 'POST') {
        if (hasGas()) {
          var chatBody = {};
          try { chatBody = JSON.parse((init && init.body) || '{}'); } catch (e) {}
          return callGas('chat', { message: chatBody.message || '' })
            .then(function (data) { return jsonResponse(data, 200); })
            .catch(function () { return jsonResponse({ detail: 'Chuyển sang trả lời dự phòng' }, 503); });
        }
        return Promise.resolve(jsonResponse({ detail: 'Chế độ tĩnh GitHub Pages' }, 503));
      }
      if (apiPath === '/api/register' && method === 'POST') {
        if (hasGas()) {
          var regBody = {};
          try { regBody = JSON.parse((init && init.body) || '{}'); } catch (e) {}
          return callGas('register', regBody)
            .then(function (data) { return jsonResponse(data, 200); })
            .catch(function (err) { return jsonResponse({ detail: err.message }, err.status || 400); });
        }
        return Promise.resolve(jsonResponse({ ok: true, local: true }, 200));
      }
      if (apiPath === '/api/login' && method === 'POST') {
        if (hasGas()) {
          var loginBody = {};
          try { loginBody = JSON.parse((init && init.body) || '{}'); } catch (e) {}
          return callGas('login', loginBody)
            .then(function (data) { return jsonResponse(data, 200); })
            .catch(function (err) { return jsonResponse({ detail: err.message }, err.status || 401); });
        }
        return Promise.resolve(jsonResponse({
          ok: false,
          local: true,
          detail: 'Sai tên đăng nhập hoặc mật khẩu. Dùng tài khoản demo (datascience / uneti) hoặc chuyển sang tab Đăng ký.'
        }, 200));
      }

      return Promise.resolve(jsonResponse({ detail: 'API backend không khả dụng trên GitHub Pages' }, 503));
    };
  }

  // Install GAS-backed overrides after app.js executes (only when GAS_API_URL is configured)
  function installGasOverrides() {
    if (!hasGas()) return;

    window.getCurrentUsername = getUsername;
    var originalProfile = window.getUserProfile;
    window.getUserProfile = function () { return latest || originalProfile(); };
    window.temporalGasAdventure = function (stage, command) {
      return callGas('adventure', {stage:stage,command:command});
    };

    window.handleLogin = async function () {
      var u = document.getElementById('login-user');
      var p = document.getElementById('login-pass');
      var err = document.getElementById('login-err');
      var uv = u ? u.value.trim() : '';
      var pv = p ? p.value : '';
      if (err) err.textContent = '';
      if (!uv || !pv) {
        if (err) err.textContent = 'Vui lòng nhập tên đăng nhập và mật khẩu.';
        return;
      }
      try {
        var d = await callGas('login', { username: uv, password: pv });
        setAuth(d.access_token, d.username);
        window.xp = d.xp;
        window.freeLeft = d.free_left;
        if (p) p.value = '';
        if (typeof window.syncHud === 'function') window.syncHud();
        await window.checkAuth();
        if (typeof window.toast === 'function') window.toast('Xin chào ' + d.username);
      } catch (e) {
        if (err) err.textContent = e.message || 'Đăng nhập thất bại.';
      }
    };

    window.handleRegister = async function () {
      var u = document.getElementById('reg-user');
      var p = document.getElementById('reg-pass');
      var p2 = document.getElementById('reg-pass2');
      var err = document.getElementById('reg-err');
      var uv = u ? u.value.trim() : '';
      var pv = p ? p.value : '';
      var p2v = p2 ? p2.value : '';
      if (err) err.textContent = '';
      if (!uv || !pv || !p2v) {
        if (err) err.textContent = 'Vui lòng nhập đầy đủ thông tin.';
        return;
      }
      if (pv !== p2v) {
        if (err) err.textContent = 'Mật khẩu nhập lại không khớp.';
        return;
      }
      try {
        var d = await callGas('register', { username: uv, password: pv });
        setAuth(d.access_token, d.username);
        window.xp = d.xp;
        window.freeLeft = d.free_left;
        if (u) u.value = '';
        if (p) p.value = '';
        if (p2) p2.value = '';
        if (typeof window.syncHud === 'function') window.syncHud();
        await window.checkAuth();
        if (typeof window.toast === 'function') window.toast('Đăng ký thành công!');
      } catch (e) {
        if (err) err.textContent = e.message || 'Đăng ký thất bại.';
      }
    };

    window.handleLogout = function () {
      if (getToken()) {
        callGas('logout', {}).catch(function () {});
      }
      clearAuth();
      window.xp = 120;
      window.freeLeft = 5;
      if (typeof window.syncHud === 'function') window.syncHud();
      window.checkAuth();
      if (typeof window.toast === 'function') window.toast('Đã đăng xuất');
    };

    window.checkAuth = async function () {
      if (window.temporalGuest && temporalGuest.isActive()) return temporalGuest.checkAuth();
      var authScreen = document.querySelector('.auth-screen') || document.getElementById('s-auth');
      var navInfo = document.getElementById('user-info-nav');
      var navUser = document.getElementById('nav-username');
      var loginLink = document.getElementById('nav-login-link');
      var token = getToken();
      var username = getUsername();

      if (token && username) {
        try {
          var profile = await callGas('profile', {});
          latest = profile;
          _playedCache = profile.played || {};
          window.xp = profile.xp;
          window.freeLeft = profile.free_left;
          if (typeof window.syncHud === 'function') window.syncHud();
          document.body.classList.add('logged-in');
          if (authScreen) authScreen.classList.remove('active');
          if (navInfo) navInfo.style.display = 'flex';
          if (navUser) navUser.textContent = profile.username;
          if (loginLink) loginLink.style.display = 'none';
          var su = document.getElementById('side-username');
          if (su) su.textContent = profile.username;
          var activeScreens = document.querySelectorAll('.screen.active');
          if (!activeScreens.length || (activeScreens.length === 1 && activeScreens[0].id === 's-auth')) {
            var landing = document.getElementById('s-landing');
            if (landing) landing.classList.add('active');
          }
          if (typeof window._runPendingRouteIfReady === 'function') {
            setTimeout(function () { window._runPendingRouteIfReady(); }, 0);
          }
          return;
        } catch (e) {
          clearAuth();
        }
      }

      document.body.classList.remove('logged-in');
      window.xp = 120;
      window.freeLeft = 5;
      if (typeof window.syncHud === 'function') window.syncHud();
      if (navInfo) navInfo.style.display = 'none';
      if (loginLink) loginLink.style.display = 'block';
      document.querySelectorAll('.screen').forEach(function (s) { s.classList.remove('active'); });
      if (authScreen) authScreen.classList.add('active');
      if (typeof window.switchAuth === 'function') window.switchAuth('login');
    };

    window.persistCurrentProfile = async function () {
      if (!getToken()) return;
      try {
        await callGas('update_profile', { xp: window.xp, free_left: window.freeLeft });
      } catch (e) {}
    };

    window.awardXp = async function (amount, entry) {
      var delta = Number(amount) || 0;
      window.xp = (Number(window.xp) || 0) + delta;
      if (typeof window.syncHud === 'function') window.syncHud();
      if (!getToken()) return;
      try {
        var d = await callGas('award_xp', {
          amount: delta,
          event_id: (entry && entry.eventId) || '',
          entry_type: (entry && entry.type) || 'experience',
          title: (entry && entry.title) || '',
          details: (entry && entry.details) || '',
          category: (entry && entry.category) || '',
          year: (entry && entry.year) || ''
        });
        window.xp = d.xp;
        if (typeof window.syncHud === 'function') window.syncHud();
      } catch (e) {}
    };

    window.consumeFreePlay = async function () {
      if (window.freeLeft !== 99) window.freeLeft = Math.max(0, (Number(window.freeLeft) || 0) - 1);
      if (typeof window.syncHud === 'function') window.syncHud();
      if (!getToken()) return;
      try {
        var d = await callGas('consume_play', {});
        window.freeLeft = d.free_left;
        if (typeof window.syncHud === 'function') window.syncHud();
      } catch (e) {}
    };

    window.logExperience = async function (entry) {
      if (!getToken() || !entry) return;
      try {
        await callGas('journal_add', {
          entry_type: entry.type || 'experience',
          title: entry.title || 'Trải nghiệm lịch sử',
          details: entry.details || '',
          category: entry.category || '',
          year: entry.year || '',
          event_id: entry.eventId || '',
          xp_delta: entry.xpDelta || 0
        });
      } catch (e) {}
    };

    window.getPlayedCount = function (cat) {
      return _playedCache[cat] || 0;
    };

    window.recordPlay = async function (cat) {
      _playedCache[cat] = (_playedCache[cat] || 0) + 1;
      if (!getToken()) return;
      try {
        await callGas('record_play', { category: cat });
      } catch (e) {}
    };

    window.redeemXP = async function (cost) {
      if (window.xp < cost) {
        if (typeof window.toast === 'function') window.toast('❌ Không đủ XP! Cần ' + cost + ' XP');
        return;
      }
      try {
        var d = await callGas('redeem_xp', { cost: cost });
        window.xp = d.xp;
        window.freeLeft = d.free_left;
        if (typeof window.syncHud === 'function') window.syncHud();
        var rewards = { 50: 3, 100: 8, 200: 99 };
        var label = rewards[cost] === 99 ? 'Không giới hạn 24h' : '+' + rewards[cost] + ' lượt chơi';
        if (typeof window.toast === 'function') window.toast('✅ Đổi ' + cost + ' XP → ' + label);
      } catch (e) {
        if (typeof window.toast === 'function') window.toast('❌ ' + e.message);
      }
    };

    window.renderLeaderboard = async function () {
      var board = document.getElementById('leaderboard-list');
      var summary = document.getElementById('journal-current-summary');
      var nameBox = document.getElementById('journal-current-user');
      if (!board) return;
      try {
        var ranking = await callGas('leaderboard', {});
        if (!ranking || !ranking.length) {
          board.innerHTML = '<div class="leaderboard-empty">Chưa có người chơi nào.</div>';
          return;
        }
        var me = getUsername();
        var idx = -1;
        for (var i = 0; i < ranking.length; i++) {
          if (ranking[i].username === me) { idx = i; break; }
        }
        if (nameBox) nameBox.textContent = me || 'Khách';
        if (summary) summary.textContent = idx >= 0
          ? 'Hạng ' + (idx + 1) + '/' + ranking.length + ' với ' + window.xp + ' XP.'
          : '';
        board.innerHTML = ranking.map(function (r, i) {
          return '<article class="leaderboard-item"><div class="leaderboard-top"><div class="leaderboard-line">' +
            '<div class="leaderboard-rank">#' + (i + 1) + '</div>' +
            '<div><div class="leaderboard-name">' + safeEscapeHtml(r.username) + '</div>' +
            '<div class="leaderboard-meta">' + (r.journal_count || 0) + ' hoạt động</div></div></div>' +
            '<div class="leaderboard-score">' + r.xp + ' XP</div></div></article>';
        }).join('');
      } catch (e) {
        board.innerHTML = '<div class="leaderboard-empty">Không thể tải bảng xếp hạng từ Google Sheets.</div>';
      }
    };

    window.renderJournalHistory = async function () {
      var historyList = document.getElementById('journal-history-list');
      var statsSummary = document.getElementById('journal-stats-summary');
      if (!historyList) return;
      try {
        var journal = getToken() ? await callGas('journal_list', {}) : [];
        if (!journal || !journal.length) {
          historyList.innerHTML = '<div class="journal-empty">Chưa có dữ liệu.</div>';
        } else {
          historyList.innerHTML = journal.map(function (item) {
            var xpLabel = (item.xpDelta > 0) ? '+' + item.xpDelta + ' XP'
              : (typeof window.getJournalTypeLabel === 'function' ? window.getJournalTypeLabel(item.type) : item.type);
            var timeLabel = typeof window.formatJournalTime === 'function' ? window.formatJournalTime(item.time) : (item.time || '');
            return '<article class="journal-item"><div class="journal-item-top">' +
              '<div class="journal-item-title">' + safeEscapeHtml(item.title || '') + '</div>' +
              '<div class="journal-item-xp">' + xpLabel + '</div></div>' +
              '<div class="journal-item-meta">' + safeEscapeHtml(item.details || '') + '</div>' +
              '<div class="journal-item-meta">' + safeEscapeHtml(timeLabel) + (item.year ? ' · ' + safeEscapeHtml(item.year) : '') + '</div></article>';
          }).join('');
        }
        if (statsSummary) {
          var completed = 0, saved = 0, scored = 0;
          journal.forEach(function (item) {
            if (item.type === 'complete') completed++;
            if (item.type === 'bookmark') saved++;
            if ((item.xpDelta || 0) > 0) scored++;
          });
          statsSummary.innerHTML =
            '<div class="journal-card"><div class="journal-kicker">Tổng hoạt động</div><div class="journal-big">' + journal.length + '</div></div>' +
            '<div class="journal-card"><div class="journal-kicker">Hoàn thành</div><div class="journal-big">' + completed + '</div></div>' +
            '<div class="journal-card"><div class="journal-kicker">Đã lưu</div><div class="journal-big">' + saved + '</div></div>' +
            '<div class="journal-card"><div class="journal-kicker">Ghi điểm</div><div class="journal-big">' + scored + '</div></div>';
        }
      } catch (e) {
        historyList.innerHTML = '<div class="journal-empty">Không thể tải nhật ký.</div>';
      }
    };

    window.renderJournalScreen = async function () {
      if (typeof window.syncHud === 'function') window.syncHud();
      var nameNode = document.getElementById('journal-current-user');
      if (nameNode) nameNode.textContent = getUsername() || 'Khách';
      await window.renderJournalHistory();
      await window.renderLeaderboard();
      if (typeof window.switchJournalTab === 'function' && typeof window.currentJournalTab !== 'undefined') {
        window.switchJournalTab(window.currentJournalTab);
      }
    };

    setTimeout(window.checkAuth, 250);
  }

  // Convert SPA pushState/replaceState paths into hash routes so pathname
  // stays at /temporal-odyssey/ and all relative ./ asset paths keep working.
  function toHashUrl(url) {
    if (typeof url === 'string' && url.charAt(0) === '/' && url.charAt(1) !== '/') {
      return url === '/' ? '#/' : '#' + url;
    }
    return url;
  }

  if (window.history && window.history.pushState) {
    var origPushState = window.history.pushState.bind(window.history);
    window.history.pushState = function (state, title, url) {
      return origPushState(state, title, toHashUrl(url));
    };
  }
  if (window.history && window.history.replaceState) {
    var origReplaceState = window.history.replaceState.bind(window.history);
    window.history.replaceState = function (state, title, url) {
      return origReplaceState(state, title, toHashUrl(url));
    };
  }

  // Support direct hash links & install GAS overrides after deferred app.js runs
  document.addEventListener('DOMContentLoaded', function () {
    installGasOverrides();

    var h = window.location.hash || '';
    if (h.indexOf('#/') === 0) {
      var parts = h.slice(2).split('/');
      var seg0 = parts[0] || '';
      var seg1 = parts[1] || '';
      var opts = { skipRoute: true };
      if (seg0 === 'event' && seg1 && typeof window.openEv === 'function') {
        window._pendingRoute = function () { window.openEv(seg1, opts); };
      } else if (seg0 === 'map' && seg1 && typeof window.go === 'function') {
        var cat = ['myth', 'battle', 'dynasty'].indexOf(seg1) !== -1 ? seg1 : 'myth';
        window._pendingRoute = function () { window.go('map', cat, opts); };
      } else if (['catselect', 'journal', 'pay', 'admin'].indexOf(seg0) !== -1 && typeof window.go === 'function') {
        window._pendingRoute = function () { window.go(seg0, '', opts); };
      }
      if (window._pendingRoute && typeof window._runPendingRouteIfReady === 'function') {
        setTimeout(window._runPendingRouteIfReady, 120);
      }
    }
  });
})();
