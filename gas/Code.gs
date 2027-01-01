/**
 * Temporal Odyssey — Google Apps Script Backend (Google Sheets Database)
 * ---------------------------------------------------------------------
 * Cách triển khai nhanh:
 *   1. Mở https://sheets.google.com -> tạo 1 bảng tính mới (ví dụ: "Temporal Odyssey DB").
 *   2. Trên thanh menu chọn: Tiện ích mở rộng (Extensions) -> Apps Script.
 *   3. Xóa code mặc định, dán toàn bộ file Code.gs này vào và bấm Lưu (Ctrl+S).
 *   4. (Tùy chọn AI chatbot) Vào Cài đặt dự án (⚙️) -> Thuộc tính tập lệnh (Script Properties)
 *      -> thêm GEMINI_API_KEY = <API key Gemini của bạn>.
 *   5. Bấm Deploy (Triển khai) -> New deployment -> chọn loại "Web app":
 *        - Execute as: Me
 *        - Who has access: Anyone
 *   6. Copy URL kết thúc bằng /exec và dán vào biến GAS_API_URL trong static-pages.js
 *      (hoặc gửi lại URL đó để cập nhật lên GitHub Pages).
 *
 * Lưu ý: Mỗi khi sửa code, phải Deploy -> Manage deployments -> Edit -> New version.
 */

var SHEET_USERS = 'Users';
var SHEET_SESSIONS = 'Sessions';
var SHEET_JOURNAL = 'Journal';
var SHEET_QUIZ = 'QuizAttempts';

var DEFAULT_XP = 120;
var DEFAULT_FREE_LEFT = 5;
var SESSION_TTL_DAYS = 30;

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('Hãy tạo Apps Script từ một Google Sheet (Extensions -> Apps Script).');
  }
  ensureSheet_(ss, SHEET_USERS, [
    'username', 'password_hash', 'salt', 'xp', 'free_left', 'is_admin', 'played_json', 'created_at', 'updated_at'
  ]);
  ensureSheet_(ss, SHEET_SESSIONS, [
    'token', 'username', 'created_at', 'expires_at'
  ]);
  ensureSheet_(ss, SHEET_JOURNAL, [
    'id', 'username', 'time', 'type', 'title', 'details', 'category', 'year', 'event_id', 'xp_delta'
  ]);
  ensureSheet_(ss, SHEET_QUIZ, [
    'id', 'username', 'time', 'event_id', 'question_ids', 'score', 'total', 'passed'
  ]);

  // Seed tài khoản demo hiển thị trên giao diện
  if (!findUserRow_(ss, 'datascience')) {
    createUserRow_(ss, 'datascience', 'uneti', false);
  }
  return { ok: true, message: 'Đã khởi tạo database Google Sheets cho Temporal Odyssey.' };
}

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : 'ping';
    if (action === 'leaderboard') {
      var ss = getSpreadsheet_();
      return jsonOut_({ ok: true, data: handleLeaderboard_(ss) });
    }
    return jsonOut_({
      ok: true,
      service: 'temporal-odyssey-gas',
      gemini_configured: Boolean(PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY')),
      time: new Date().toISOString()
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: err.message || String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var req = JSON.parse(raw);
    var action = String(req.action || '').trim();
    var token = String(req.token || '').trim();
    var payload = req.payload || {};

    var ss = getSpreadsheet_();

    // Các thao tác không cần lock ghi
    if (action === 'ping') {
      return jsonOut_({
        ok: true,
        service: 'temporal-odyssey-gas',
        gemini_configured: Boolean(PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY'))
      });
    }
    if (action === 'leaderboard') {
      return jsonOut_({ ok: true, data: handleLeaderboard_(ss) });
    }
    if (action === 'chat') {
      return jsonOut_(handleChat_(payload));
    }

    locked = lock.tryLock(10000);
    if (!locked) {
      return jsonOut_({ ok: false, error: 'Hệ thống đang bận, vui lòng thử lại sau giây lát.' });
    }

    if (action === 'register') {
      return jsonOut_(handleRegister_(ss, payload));
    }
    if (action === 'login') {
      return jsonOut_(handleLogin_(ss, payload));
    }
    if (action === 'logout') {
      return jsonOut_(handleLogout_(ss, token));
    }

    // Các thao tác yêu cầu đăng nhập
    var username = resolveSessionUser_(ss, token);
    if (!username) {
      return jsonOut_({ ok: false, status: 401, error: 'Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.' });
    }

    switch (action) {
      case 'adventure':
        return jsonOut_(handleAdventure_(ss,username,payload));
      case 'profile':
        return jsonOut_(handleGetProfile_(ss, username));
      case 'update_profile':
        return jsonOut_(handleUpdateProfile_(ss, username, payload));
      case 'award_xp':
        return jsonOut_(handleAwardXp_(ss, username, payload));
      case 'redeem_xp':
        return jsonOut_(handleRedeemXp_(ss, username, payload));
      case 'consume_play':
        return jsonOut_(handleConsumePlay_(ss, username));
      case 'record_play':
        return jsonOut_(handleRecordPlay_(ss, username, payload));
      case 'journal_add':
        return jsonOut_(handleJournalAdd_(ss, username, payload));
      case 'journal_list':
        return jsonOut_({ ok: true, data: getUserJournal_(ss, username, 60) });
      case 'quiz_log':
        return jsonOut_(handleQuizLog_(ss, username, payload));
      default:
        return jsonOut_({ ok: false, status: 400, error: 'Hành động không hợp lệ: ' + action });
    }
  } catch (err) {
    return jsonOut_({ ok: false, status: 500, error: err.message || String(err) });
  } finally {
    if (locked) {
      try { lock.releaseLock(); } catch (_) {}
    }
  }
}

/* ==================== AUTH HANDLERS ==================== */

function handleRegister_(ss, payload) {
  var username = String(payload.username || '').trim();
  var password = String(payload.password || '');

  if (!username || !password) {
    return { ok: false, status: 400, error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' };
  }
  if (/\s/.test(username)) {
    return { ok: false, status: 400, error: 'Tên đăng nhập không được có khoảng trắng.' };
  }
  if (username.length < 3 || username.length > 30) {
    return { ok: false, status: 400, error: 'Tên đăng nhập cần từ 3 đến 30 ký tự.' };
  }
  if (password.length < 4 || password.length > 100) {
    return { ok: false, status: 400, error: 'Mật khẩu cần ít nhất 4 ký tự.' };
  }
  if (findUserRow_(ss, username)) {
    return { ok: false, status: 409, error: 'Tên đăng nhập đã tồn tại.' };
  }

  var user = createUserRow_(ss, username, password, false);
  var token = createSession_(ss, username);

  return {
    ok: true,
    data: {
      access_token: token,
      username: user.username,
      xp: user.xp,
      free_left: user.free_left,
      is_admin: user.is_admin
    }
  };
}

function handleLogin_(ss, payload) {
  var username = String(payload.username || '').trim();
  var password = String(payload.password || '');

  if (!username || !password) {
    return { ok: false, status: 400, error: 'Vui lòng nhập tên đăng nhập và mật khẩu.' };
  }

  var found = findUserRow_(ss, username);
  if (!found) {
    return { ok: false, status: 401, error: 'Sai tên đăng nhập hoặc mật khẩu.' };
  }

  var expectedHash = hashPassword_(password, found.user.salt);
  if (expectedHash !== found.user.password_hash) {
    return { ok: false, status: 401, error: 'Sai tên đăng nhập hoặc mật khẩu.' };
  }

  var token = createSession_(ss, found.user.username);
  return {
    ok: true,
    data: {
      access_token: token,
      username: found.user.username,
      xp: found.user.xp,
      free_left: found.user.free_left,
      is_admin: found.user.is_admin
    }
  };
}

function handleLogout_(ss, token) {
  if (!token) return { ok: true };
  var sheet = ss.getSheetByName(SHEET_SESSIONS);
  var data = sheet.getDataRange().getValues();
  for (var i = data.length - 1; i >= 1; i--) {
    if (String(data[i][0]) === token) {
      sheet.deleteRow(i + 1);
    }
  }
  return { ok: true };
}

/* ==================== PROFILE / GAME HANDLERS ==================== */

function handleGetProfile_(ss, username) {
  var found = findUserRow_(ss, username);
  if (!found) {
    return { ok: false, status: 404, error: 'Không tìm thấy tài khoản.' };
  }
  return {
    ok: true,
    data: {
      username: found.user.username,
      xp: found.user.xp,
      free_left: found.user.free_left,
      is_admin: found.user.is_admin,
      played: found.user.played,
      journal: getUserJournal_(ss, username, 60),
      event_progress: getEventProgress_(ss, username)
    }
  };
}

function handleUpdateProfile_(ss, username, payload) {
  var found = findUserRow_(ss, username);
  if (!found) return { ok: false, status: 404, error: 'Không tìm thấy tài khoản.' };

  var newXp = found.user.xp;
  var newFree = found.user.free_left;

  if (payload.xp !== undefined && isFinite(Number(payload.xp))) {
    newXp = Math.max(0, Math.min(1000000, Math.floor(Number(payload.xp))));
  }
  if (payload.free_left !== undefined && isFinite(Number(payload.free_left))) {
    newFree = Math.max(0, Math.min(99, Math.floor(Number(payload.free_left))));
  }

  updateUserValues_(ss, found.rowIndex, newXp, newFree, found.user.played);
  return { ok: true, data: { xp: newXp, free_left: newFree } };
}

function handleAwardXp_(ss, username, payload) {
  var found = findUserRow_(ss, username);
  if (!found) return { ok: false, status: 404, error: 'Không tìm thấy tài khoản.' };

  var delta = Math.floor(Number(payload.amount || 0));
  if (!isFinite(delta) || delta < 0 || delta > 500) {
    return { ok: false, status: 400, error: 'Số XP cộng không hợp lệ.' };
  }

  var newXp = found.user.xp + delta;
  updateUserValues_(ss, found.rowIndex, newXp, found.user.free_left, found.user.played);

  if (payload.title || payload.entry_type) {
    appendJournal_(ss, username, {
      entry_type: payload.entry_type || 'experience',
      title: payload.title || 'Nhận XP',
      details: payload.details || '',
      category: payload.category || '',
      year: payload.year || '',
      event_id: payload.event_id || '',
      xp_delta: delta
    });
  }

  return { ok: true, data: { xp: newXp } };
}

function handleRedeemXp_(ss, username, payload) {
  var found = findUserRow_(ss, username);
  if (!found) return { ok: false, status: 404, error: 'Không tìm thấy tài khoản.' };

  var cost = Math.floor(Number(payload.cost || 0));
  var rewards = { 50: 3, 100: 8, 200: 99 };
  if (!rewards.hasOwnProperty(cost)) {
    return { ok: false, status: 400, error: 'Gói đổi XP không hợp lệ.' };
  }
  if (found.user.xp < cost) {
    return { ok: false, status: 400, error: 'Không đủ XP.' };
  }

  var newXp = found.user.xp - cost;
  var reward = rewards[cost];
  var newFree = reward === 99 ? 99 : (found.user.free_left === 99 ? 99 : found.user.free_left + reward);
  updateUserValues_(ss, found.rowIndex, newXp, newFree, found.user.played);

  return { ok: true, data: { xp: newXp, free_left: newFree } };
}

function handleConsumePlay_(ss, username) {
  var found = findUserRow_(ss, username);
  if (!found) return { ok: false, status: 404, error: 'Không tìm thấy tài khoản.' };

  var newFree = found.user.free_left;
  if (newFree !== 99) {
    newFree = Math.max(0, newFree - 1);
    updateUserValues_(ss, found.rowIndex, found.user.xp, newFree, found.user.played);
  }
  return { ok: true, data: { free_left: newFree } };
}

function handleRecordPlay_(ss, username, payload) {
  var found = findUserRow_(ss, username);
  if (!found) return { ok: false, status: 404, error: 'Không tìm thấy tài khoản.' };

  var cat = String(payload.category || '').trim();
  if (!cat) return { ok: false, status: 400, error: 'Thiếu category.' };

  var played = found.user.played || {};
  played[cat] = Number(played[cat] || 0) + 1;
  updateUserValues_(ss, found.rowIndex, found.user.xp, found.user.free_left, played);

  return { ok: true, data: { category: cat, count: played[cat], played: played } };
}

function handleJournalAdd_(ss, username, payload) {
  appendJournal_(ss, username, payload);
  return { ok: true };
}

function handleQuizLog_(ss, username, payload) {
  var sheet = ss.getSheetByName(SHEET_QUIZ);
  sheet.appendRow([
    Utilities.getUuid(),
    username,
    new Date().toISOString(),
    String(payload.event_id || ''),
    Array.isArray(payload.question_ids) ? payload.question_ids.join(',') : String(payload.question_ids || ''),
    Number(payload.score || 0),
    Number(payload.total || 0),
    Boolean(payload.passed)
  ]);
  return { ok: true };
}

function handleLeaderboard_(ss) {
  var usersSheet = ss.getSheetByName(SHEET_USERS);
  var userRows = usersSheet.getDataRange().getValues();
  var journalSheet = ss.getSheetByName(SHEET_JOURNAL);
  var journalRows = journalSheet.getDataRange().getValues();

  var journalCounts = {};
  for (var j = 1; j < journalRows.length; j++) {
    var jUser = String(journalRows[j][1] || '');
    if (jUser) journalCounts[jUser] = (journalCounts[jUser] || 0) + 1;
  }

  var list = [];
  for (var i = 1; i < userRows.length; i++) {
    var uname = String(userRows[i][0] || '').trim();
    if (!uname) continue;
    list.push({
      username: uname,
      xp: Number(userRows[i][3] || 0),
      journal_count: journalCounts[uname] || 0
    });
  }

  list.sort(function (a, b) {
    return b.xp - a.xp;
  });
  return list.slice(0, 50);
}

/* ==================== OPTIONAL GEMINI CHATBOT ==================== */

function handleChat_(payload) {
  var message = String(payload.message || '').trim();
  if (!message) return { ok: false, status: 400, error: 'Thiếu nội dung câu hỏi.' };

  var props = PropertiesService.getScriptProperties();
  var apiKey = String(props.getProperty('GEMINI_API_KEY') || '').trim();
  if (!apiKey) {
    return { ok: false, fallback: true, error: 'Chưa cấu hình GEMINI_API_KEY.' };
  }

  var configuredModel = String(props.getProperty('GEMINI_MODEL') || '').trim();
  var models = configuredModel
    ? [configuredModel]
    : ['gemini-2.5-flash', 'gemma-3-4b-it', 'gemini-2.0-flash'];

  var body = {
    contents: [{
      role: 'user',
      parts: [{
        text: 'Bạn là trợ lý lịch sử Việt Nam của trò chơi Temporal Odyssey. ' +
          'Trả lời ngắn gọn, chính xác, dễ hiểu bằng tiếng Việt (tối đa 5 câu).\n\nCâu hỏi: ' + message
      }]
    }]
  };

  var lastError = '';
  for (var i = 0; i < models.length; i++) {
    var model = models[i];
    var endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey);

    var res = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(body),
      muteHttpExceptions: true
    });

    var code = res.getResponseCode();
    if (code === 200) {
      var parsed = JSON.parse(res.getContentText());
      var reply = parsed &&
        parsed.candidates &&
        parsed.candidates[0] &&
        parsed.candidates[0].content &&
        parsed.candidates[0].content.parts &&
        parsed.candidates[0].content.parts[0] &&
        parsed.candidates[0].content.parts[0].text;
      if (reply) {
        return { ok: true, data: { reply: String(reply).trim(), model: model } };
      }
      lastError = model + ': phản hồi rỗng';
      continue;
    }

    var detail = '';
    try {
      var errJson = JSON.parse(res.getContentText());
      detail = (errJson && errJson.error && errJson.error.message) ? errJson.error.message : '';
    } catch (_) {}
    lastError = model + ' (' + code + ')' + (detail ? ': ' + detail : '');
  }

  return { ok: false, fallback: true, error: 'Lỗi gọi Gemini API — ' + lastError };
}

/* ==================== INTERNAL HELPERS ==================== */

function getSpreadsheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('Không tìm thấy Google Sheet liên kết. Hãy mở Script từ Google Sheet.');
  }
  if (!ss.getSheetByName(SHEET_USERS) || !ss.getSheetByName(SHEET_SESSIONS) ||
      !ss.getSheetByName(SHEET_JOURNAL) || !ss.getSheetByName(SHEET_QUIZ)) {
    setup();
  }
  return ss;
}

function ensureSheet_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function findUserRow_(ss, username) {
  var target = String(username || '').trim().toLowerCase();
  var sheet = ss.getSheetByName(SHEET_USERS);
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var rowName = String(rows[i][0] || '').trim();
    if (rowName.toLowerCase() === target) {
      var played = {};
      try { played = JSON.parse(rows[i][6] || '{}') || {}; } catch (_) { played = {}; }
      return {
        rowIndex: i + 1,
        user: {
          username: rowName,
          password_hash: String(rows[i][1] || ''),
          salt: String(rows[i][2] || ''),
          xp: Number(rows[i][3] || DEFAULT_XP),
          free_left: Number(rows[i][4] !== '' ? rows[i][4] : DEFAULT_FREE_LEFT),
          is_admin: String(rows[i][5]).toLowerCase() === 'true',
          played: played
        }
      };
    }
  }
  return null;
}

function createUserRow_(ss, username, password, isAdmin) {
  var salt = Utilities.getUuid().replace(/-/g, '');
  var hash = hashPassword_(password, salt);
  var now = new Date().toISOString();
  var sheet = ss.getSheetByName(SHEET_USERS);
  sheet.appendRow([
    username, hash, salt, DEFAULT_XP, DEFAULT_FREE_LEFT, Boolean(isAdmin), '{}', now, now
  ]);
  return {
    username: username,
    xp: DEFAULT_XP,
    free_left: DEFAULT_FREE_LEFT,
    is_admin: Boolean(isAdmin),
    played: {}
  };
}

function updateUserValues_(ss, rowIndex, xp, freeLeft, played) {
  var sheet = ss.getSheetByName(SHEET_USERS);
  sheet.getRange(rowIndex, 4).setValue(xp);
  sheet.getRange(rowIndex, 5).setValue(freeLeft);
  sheet.getRange(rowIndex, 7).setValue(JSON.stringify(played || {}));
  sheet.getRange(rowIndex, 9).setValue(new Date().toISOString());
}

function createSession_(ss, username) {
  var token = Utilities.getUuid() + '-' + Utilities.getUuid();
  var now = new Date();
  var expires = new Date(now.getTime() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  var sheet = ss.getSheetByName(SHEET_SESSIONS);
  sheet.appendRow([token, username, now.toISOString(), expires.toISOString()]);
  return token;
}

function resolveSessionUser_(ss, token) {
  if (!token) return '';
  var sheet = ss.getSheetByName(SHEET_SESSIONS);
  var rows = sheet.getDataRange().getValues();
  var nowMs = Date.now();
  for (var i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][0]) === token) {
      var expMs = Date.parse(String(rows[i][3] || ''));
      if (isFinite(expMs) && expMs < nowMs) {
        return '';
      }
      return String(rows[i][1] || '');
    }
  }
  return '';
}

function appendJournal_(ss, username, entry) {
  var sheet = ss.getSheetByName(SHEET_JOURNAL);
  sheet.appendRow([
    Utilities.getUuid(),
    username,
    new Date().toISOString(),
    String(entry.entry_type || entry.type || 'experience'),
    String(entry.title || 'Trải nghiệm lịch sử'),
    String(entry.details || ''),
    String(entry.category || ''),
    String(entry.year || ''),
    String(entry.event_id || entry.eventId || ''),
    Number(entry.xp_delta || entry.xpDelta || 0)
  ]);
}

function getEventProgress_(ss, username) {
  var rows = ss.getSheetByName(SHEET_JOURNAL).getDataRange().getValues();
  var progress = {};
  for (var i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][1]) !== username || !rows[i][8]) continue;
    var eid = String(rows[i][8]);
    if (!progress[eid]) progress[eid] = { completed: false, lastType: String(rows[i][3]), time: String(rows[i][2]) };
    if (String(rows[i][3]) === 'complete') progress[eid].completed = true;
  }
  return progress;
}

function getUserJournal_(ss, username, limit) {
  var sheet = ss.getSheetByName(SHEET_JOURNAL);
  var rows = sheet.getDataRange().getValues();
  var result = [];
  for (var i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][1]) === username) {
      result.push({
        id: String(rows[i][0] || ''),
        time: String(rows[i][2] || ''),
        type: String(rows[i][3] || 'experience'),
        title: String(rows[i][4] || ''),
        details: String(rows[i][5] || ''),
        category: String(rows[i][6] || ''),
        year: String(rows[i][7] || ''),
        eventId: String(rows[i][8] || ''),
        xpDelta: Number(rows[i][9] || 0)
      });
      if (result.length >= (limit || 60)) break;
    }
  }
  return result;
}

function hashPassword_(password, salt) {
  var raw = salt + ':' + password;
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  var hex = '';
  for (var i = 0; i < digest.length; i++) {
    var b = (digest[i] + 256) % 256;
    hex += (b < 16 ? '0' : '') + b.toString(16);
  }
  return hex;
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// Locked by doPost. Store the adventure and the reward marker in the same row
// as XP so retrying an answer cannot credit it twice.
function handleAdventure_(ss, username, payload) {
  var c = ADVENTURE_LEVELS_[payload.stage];
  if (!c || !Object.prototype.hasOwnProperty.call(ADVENTURE_LEVELS_, payload.stage))
    return {ok:false,error:'Màn chưa được hỗ trợ'};
  var cmd = payload.command || {}, found = findUserRow_(ss,username);
  if (!found) return {ok:false,status:401,error:'Hãy đăng nhập lại.'};
  var users=ss.getSheetByName(SHEET_USERS), row=found.rowIndex;
  if(!users.getRange(1,10).getValue())users.getRange(1,10).setValue('adventures_json');
  if(users.getRange(1,10).getValue()!=='adventures_json')throw Error('Cột J của Users đang được sử dụng.');
  var cell=users.getRange(row,10), saves=JSON.parse(cell.getValue()||'{}');
  var s=saves[c.id]||{id:c.id,sid:Utilities.getUuid(),pos:c.spawn,avatar:null,accepted:false,watched:0,ranges:[],viewed:false,found:[],attempts:0,completed:false,earned:0,cards:[],task:0};
  var now=Date.now()/1000,awarded=0,xp=found.user.xp;
  function check_(ok){if(!ok)throw Error('Tiến độ không hợp lệ. Hãy tải lại từ mốc đã lưu.');}
  function near_(o){return Math.hypot(o.at[0]-s.pos[0],o.at[1]-s.pos[1])<=c.reach+.02;}
  if(cmd.action!=='load')check_(cmd.sid===s.sid);
  if(cmd.pos){
    check_(Array.isArray(cmd.pos)&&cmd.pos.length===2&&cmd.pos.every(Number.isFinite)&&Math.hypot(cmd.pos[0],cmd.pos[1])<=c.bounds.radius+.01&&cmd.pos[0]<=c.bounds.coast+.01);
    s.pos=cmd.pos;
  }
  switch(cmd.action){
    case 'load':case 'save':break;
    case 'start':
      check_(cmd.avatar==='male'||cmd.avatar==='female');s.avatar=cmd.avatar;s.task=Math.max(s.task,1);break;
    case 'accept':
      check_(s.avatar&&near_(c.npc));s.accepted=true;s.task=Math.max(s.task,2);break;
    case 'play':
      check_(s.accepted);s.tick=now;break;
    case 'pulse':
      check_(s.accepted&&s.tick&&Number.isFinite(cmd.watched));
      if(!s.viewed){
        check_(cmd.watched-s.watched<=Math.min(14,now-s.tick+2));
        s.tick=now;s.watched=Math.min(c.video.duration,Math.max(s.watched,cmd.watched));
        s.ranges=[[0,s.watched]];
        if(cmd.ended===true&&s.watched>=c.video.duration-c.video.tolerance){s.viewed=true;s.task=3;}
      }
      break;
    case 'collect':
      var item=c.items.find(function(i){return i.id===cmd.item;});
      check_(s.viewed&&item&&near_(item));
      if(s.found.indexOf(cmd.item)===-1)s.found.push(cmd.item);
      if(s.found.length===c.items.length)s.task=Math.max(s.task,4);
      break;
    case 'answer':
      if(s.completed)break;
      check_(s.viewed&&near_(c.npc)&&s.found.length===c.items.length&&Number.isInteger(cmd.choice));
      s.attempts++;
      if(cmd.choice===c.quiz.correct){
        var prior=getEventProgress_(ss,username)[c.id]||{};
        var played=found.user.played;
        if(!prior.completed&&!getUserJournal_(ss,username,60).some(function(e){return e.eventId===c.id&&e.type==='story'&&e.xpDelta>0;})){
          awarded=c.xp;xp+=awarded;played[c.category]=Number(played[c.category]||0)+1;
        }
        s.earned=awarded;s.completed=true;s.task=5;
        s.cards=c.cards.map(function(x){return x.name;});
        saves[c.id]=s;
        var range=users.getRange(row,4,1,7),values=range.getValues();
        values[0][0]=xp;values[0][3]=JSON.stringify(played);values[0][5]=new Date().toISOString();values[0][6]=JSON.stringify(saves);
        range.setValues(values);
        SpreadsheetApp.flush();
        appendJournal_(ss,username,{entry_type:'complete',title:c.title,category:c.category,event_id:c.id,xp_delta:awarded,details:'Nhập vai · Khôi phục ký ức'});
      }
      break;
    default:throw Error('Thao tác không hợp lệ');
  }
  saves[c.id]=s;cell.setValue(JSON.stringify(saves));
  SpreadsheetApp.flush();
  return {ok:true,data:{state:s,xp:xp,awarded:awarded}};
}

// GENERATED ADVENTURE LEVELS
var ADVENTURE_LEVELS_ = {
  "laclong": {
    "id": "laclong",
    "title": "Huyền thoại Rồng Tiên",
    "chapter": "Huyền Thoại · 01",
    "category": "myth",
    "next": "autien",
    "xp": 25,
    "map": "coast",
    "spawn": [
      0,
      14
    ],
    "bounds": {
      "radius": 26,
      "coast": 22
    },
    "reach": 3.2,
    "npc": {
      "id": "keeper",
      "name": "Người giữ ký ức",
      "at": [
        0,
        1
      ],
      "line": "Chào người du hành! Con có biết vì sao người Việt thường nhắc đến nguồn gốc con Rồng cháu Tiên không? Hãy cùng ta trở về buổi đầu của câu chuyện."
    },
    "video": {
      "field": "vidUrl",
      "duration": 189.219,
      "tolerance": 0.15,
      "heartbeat": 4
    },
    "quiz": {
      "field": "scene",
      "answers": "choices",
      "correct": 0
    },
    "tasks": [
      "Bước qua cổng thời gian",
      "Gặp Người giữ ký ức",
      "Xem phim nguồn cội",
      "Tìm ba mảnh ký ức",
      "Trở về gặp người giữ ký ức",
      "Hoàn thành hành trình"
    ],
    "items": [
      {
        "id": "eggs",
        "name": "Bọc trăm trứng",
        "at": [
          0,
          -14
        ],
        "zone": "Vườn nguồn cội",
        "text": "Theo truyền thuyết, Âu Cơ sinh ra một bọc trăm trứng, nở thành một trăm người con. Hình ảnh cùng một bọc gợi nhắc hai tiếng “đồng bào”."
      },
      {
        "id": "sea",
        "name": "Biển cả",
        "at": [
          20,
          -3
        ],
        "zone": "Bờ biển phía đông",
        "text": "Lạc Long Quân thuộc nòi Rồng. Trong truyện, năm mươi người con theo cha xuống biển. Dù ở xa, họ vẫn nhớ lời hẹn giúp đỡ lẫn nhau."
      },
      {
        "id": "forest",
        "name": "Núi rừng",
        "at": [
          -18,
          -5
        ],
        "zone": "Sườn núi phía tây",
        "text": "Trong truyền thuyết, năm mươi người con theo mẹ Âu Cơ lên núi. Hai ngả đường vẫn nối những người con cùng nguồn cội."
      }
    ],
    "cards": [
      {
        "name": "Lạc Long Quân",
        "symbol": "sea",
        "text": "Nòi Rồng · Miền biển"
      },
      {
        "name": "Âu Cơ",
        "symbol": "forest",
        "text": "Dòng Tiên · Non cao"
      },
      {
        "name": "Bọc trăm trứng",
        "symbol": "eggs",
        "text": "Cội nguồn · Đồng bào"
      }
    ]
  }
};
