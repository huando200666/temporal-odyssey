/* Temporal Odyssey — Static GitHub Pages Adapter
 * Enables quiz grading via ./data/quiz_bank.json, hash-safe SPA routing
 * under /temporal-odyssey/, and graceful fallbacks for backend /api/* routes.
 */
(function () {
  'use strict';

  var QUIZ_BANK_URL = './data/quiz_bank.json';
  var SEEN_STORAGE_KEY = 'temporal_static_seen_quiz';
  var _quizBankPromise = null;

  window.__appConfig = {
    demo_mode: true,
    payment_live: false,
    static_pages: true
  };

  function jsonResponse(payload, status) {
    return new Response(JSON.stringify(payload), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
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

      return jsonResponse({
        score: score,
        total: answers.length,
        passed: score >= 2,
        results: results
      }, 200);
    } catch (err) {
      return jsonResponse({ detail: (err && err.message) || 'Lỗi chấm bài tĩnh' }, 500);
    }
  }

  // Keep original fetch for loading static assets & quiz_bank.json
  var nativeFetch = window.fetch ? window.fetch.bind(window) : null;
  if (nativeFetch) {
    window.fetch = function (input, init) {
      var apiPath = resolveApiPath(input);
      if (!apiPath) {
        return nativeFetch(input, init);
      }

      var method = ((init && init.method) || 'GET').toUpperCase();

      if (apiPath === '/api/config') {
        return Promise.resolve(jsonResponse(window.__appConfig, 200));
      }
      if (apiPath === '/api/register' && method === 'POST') {
        return Promise.resolve(jsonResponse({ ok: true, local: true }, 200));
      }
      if (apiPath === '/api/login' && method === 'POST') {
        // Returning JSON without access_token triggers app.js localStorage fallback cleanly
        return Promise.resolve(jsonResponse({
          ok: false,
          local: true,
          detail: 'Sai tên đăng nhập hoặc mật khẩu. Dùng tài khoản demo (datascience / uneti) hoặc chuyển sang tab Đăng ký.'
        }, 200));
      }
      if (apiPath.indexOf('/api/quiz/') === 0 && apiPath !== '/api/quiz/check' && method === 'GET') {
        var eventId = decodeURIComponent(apiPath.slice('/api/quiz/'.length));
        return handleGetQuiz(eventId);
      }
      if (apiPath === '/api/quiz/check' && method === 'POST') {
        return handleCheckQuiz(init);
      }
      if (apiPath === '/api/chat' && method === 'POST') {
        // Trigger built-in fallbackAnswer() in app.js
        return Promise.resolve(jsonResponse({ detail: 'Chế độ tĩnh GitHub Pages' }, 503));
      }

      return Promise.resolve(jsonResponse({ detail: 'API backend không khả dụng trên GitHub Pages' }, 503));
    };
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

  // Support direct hash links like #/event/laclong or #/map/myth
  document.addEventListener('DOMContentLoaded', function () {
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
