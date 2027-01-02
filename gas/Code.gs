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
  prepareStudy(s);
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
      check_(s.viewed||chapterStep(c,s).id==='film');s.tick=now;break;
    case 'pulse':
      check_(s.accepted&&s.tick&&Number.isFinite(cmd.watched));
      if(!s.viewed){
        check_(chapterStep(c,s).id==='film'&&cmd.watched-s.watched<=Math.min(14,now-s.tick+2));
        s.tick=now;s.watched=Math.min(c.video.duration,Math.max(s.watched,cmd.watched));
        s.ranges=[[0,s.watched]];
        if(cmd.ended===true&&s.watched>=c.video.duration-c.video.tolerance){s.viewed=true;s.task=3;}
      }
      break;
    case 'study':
      recordStudy(c,s,cmd,Date.now());break;
    case 'collect':
      check_(s.found.indexOf(cmd.item)!==-1);break;
    case 'answer':
      if(s.completed)break;
      check_(chapterStep(c,s).id==='final'&&s.viewed&&near_(c.places.temple)&&s.found.length===c.items.length&&Number.isInteger(cmd.choice));
      s.attempts++;
      if(cmd.choice===c.quiz.correct){
        var prior=getEventProgress_(ss,username)[c.id]||{};
        var played=found.user.played;
        if(!(s.legacy&&s.legacy.completed)&&!prior.completed&&!getUserJournal_(ss,username,60).some(function(e){return e.eventId===c.id&&e.type==='story'&&e.xpDelta>0;})){
          awarded=c.xp;xp+=awarded;played[c.category]=Number(played[c.category]||0)+1;
        }
        s.study.finishedAt=Date.now();s.earned=awarded;s.completed=true;s.task=5;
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
    "chapter": "Chương 01 · Hành trình tìm về nguồn cội",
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
      "line": "Con có biết câu chuyện về nguồn gốc con Rồng cháu Tiên được ghi chép như thế nào trong sử sách không?",
      "zone": "Làng nguồn cội"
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
        "name": "Nguồn cội",
        "at": [
          0,
          -14
        ],
        "zone": "Vườn trăm trứng",
        "text": "Chuyện trăm trứng được chính văn bản giới thiệu là lời tục truyền. Đây là hình ảnh huyền thoại về nguồn gốc chung.",
        "source": "EGG",
        "who": "Bọc trăm trứng"
      },
      {
        "id": "forest",
        "name": "Núi rừng",
        "at": [
          -18,
          -5
        ],
        "zone": "Sườn núi phía tây",
        "text": "Theo câu chuyện được chép lại, năm mươi người con đi cùng mẹ về núi.",
        "source": "KT08",
        "who": "Người kể chuyện"
      },
      {
        "id": "sea",
        "name": "Miền Nam và biển cả",
        "at": [
          20,
          -3
        ],
        "zone": "Bờ biển phía đông",
        "text": "Văn bản ghi năm mươi người theo cha về miền Nam và lưu ý một bản khác chép Nam Hải. “Xuống biển” là lối kể dân gian thường gặp. Khi dẫn sách, cần giữ cả hai cách ghi.",
        "source": "KT09",
        "who": "Người đánh cá"
      }
    ],
    "cards": [
      {
        "name": "Kinh Dương Vương",
        "source": "KT01",
        "symbol": "star",
        "text": "Sách cho biết Lộc Tục là tên húy của Kinh Dương Vương."
      },
      {
        "name": "Lạc Long Quân",
        "source": "KT03",
        "symbol": "sea",
        "text": "Trong phần viết về Lạc Long Quân, tên húy của ông được chép là Sùng Lãm."
      },
      {
        "name": "Âu Cơ",
        "source": "KT05",
        "symbol": "forest",
        "text": "Theo ghi chép, Đế Lai là cha của Âu Cơ. Lạc Long Quân kết duyên với bà."
      },
      {
        "name": "Hùng Vương",
        "source": "KT12",
        "symbol": "book",
        "text": "Ở mục kế tiếp, sách cho biết Hùng Vương đóng đô tại Phong Châu và chọn Văn Lang làm quốc hiệu. Phần kể về Văn Lang tiếp tục ở trang 5."
      }
    ],
    "edition": {
      "summary": "Nội Các Quan Bản, bản khắc 1697 · Viện Khoa học Xã hội Việt Nam dịch · NXB Khoa học Xã hội, Hà Nội, 1993 · Bản điện tử 2001",
      "file": "dai viet su ky toan thu.pdf"
    },
    "facts": {
      "KT01": {
        "id": "KT01",
        "title": "Kinh Dương Vương",
        "text": "Sách cho biết Lộc Tục là tên húy của Kinh Dương Vương.",
        "type": "Ghi chép sử liệu",
        "part": "Chính văn",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Kinh Dương Vương",
        "leaf": "[1b]",
        "page": 3,
        "review": "Đã đối chiếu bản PDF 739 trang",
        "tags": ""
      },
      "KT02": {
        "id": "KT02",
        "title": "Xích Quỷ",
        "text": "Theo sách, Đế Minh giao phương Nam cho Kinh Dương Vương cai quản. Tên nước được ghi là Xích Quỷ.",
        "type": "Ghi chép sử liệu",
        "part": "Chính văn",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Kinh Dương Vương",
        "leaf": "[1b]",
        "page": 3,
        "review": "Đã đối chiếu bản PDF 739 trang",
        "tags": ""
      },
      "KT03": {
        "id": "KT03",
        "title": "Lạc Long Quân",
        "text": "Trong phần viết về Lạc Long Quân, tên húy của ông được chép là Sùng Lãm.",
        "type": "Ghi chép sử liệu",
        "part": "Chính văn",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Lạc Long Quân",
        "leaf": "[2a]",
        "page": 4,
        "review": "Đã đối chiếu bản PDF 739 trang",
        "tags": ""
      },
      "KT04": {
        "id": "KT04",
        "title": "Cha của Lạc Long Quân",
        "text": "Sách kể Kinh Dương Vương sinh ra Lạc Long Quân. Đây là quan hệ trong gia phả huyền sử.",
        "type": "Ghi chép sử liệu",
        "part": "Chính văn",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Lạc Long Quân",
        "leaf": "[2a]",
        "page": 4,
        "review": "Đã đối chiếu bản PDF 739 trang",
        "tags": ""
      },
      "KT05": {
        "id": "KT05",
        "title": "Âu Cơ",
        "text": "Theo ghi chép, Đế Lai là cha của Âu Cơ. Lạc Long Quân kết duyên với bà.",
        "type": "Ghi chép sử liệu",
        "part": "Chính văn",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Lạc Long Quân",
        "leaf": "[2a]",
        "page": 4,
        "review": "Đã đối chiếu bản PDF 739 trang",
        "tags": ""
      },
      "KT06": {
        "id": "KT06",
        "title": "Trăm người con",
        "text": "Phần chính kể hai người sinh một trăm con trai. Sách tách chi tiết sinh trăm trứng bằng hai chữ “tục truyền”.",
        "type": "Ghi chép sử liệu",
        "part": "Chính văn và lời tục truyền",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Lạc Long Quân",
        "leaf": "[2a]",
        "page": 4,
        "review": "Đã đối chiếu bản PDF 739 trang",
        "tags": "bọc trứng sinh học"
      },
      "KT07": {
        "id": "KT07",
        "title": "Rồng và Tiên",
        "text": "Trong lời kể được sử sách lưu lại, Lạc Long Quân nhận mình thuộc giống rồng, Âu Cơ thuộc giống tiên. Sự đối nghịch giữa nước và lửa được dùng để giải thích cuộc chia tay.",
        "type": "Truyền thuyết",
        "part": "Lời nhân vật trong truyện",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Lạc Long Quân",
        "leaf": "[2a]",
        "page": 4,
        "review": "Đã đối chiếu bản PDF 739 trang",
        "tags": "vì sao chia tay thủy hỏa"
      },
      "KT08": {
        "id": "KT08",
        "title": "Đường về núi",
        "text": "Theo câu chuyện được chép lại, năm mươi người con đi cùng mẹ về núi.",
        "type": "Ghi chép sử liệu",
        "part": "Chính văn",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Lạc Long Quân",
        "leaf": "[2a]",
        "page": 4,
        "review": "Đã đối chiếu bản PDF 739 trang",
        "tags": "theo mẹ 50 núi rừng"
      },
      "KT09": {
        "id": "KT09",
        "title": "Miền Nam và Nam Hải",
        "text": "Văn bản ghi năm mươi người theo cha về miền Nam và lưu ý một bản khác chép Nam Hải. “Xuống biển” là lối kể dân gian thường gặp. Khi dẫn sách, cần giữ cả hai cách ghi.",
        "type": "Ghi chép sử liệu",
        "part": "Chính văn và dị bản",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Lạc Long Quân",
        "leaf": "[2a]",
        "page": 4,
        "review": "Đã đối chiếu bản PDF 739 trang",
        "tags": "50 biển xuống biển dị bản"
      },
      "KT10": {
        "id": "KT10",
        "title": "Người kế tục",
        "text": "Theo sách, người con trưởng của Lạc Long Quân và Âu Cơ được phong làm Hùng Vương để nối ngôi.",
        "type": "Ghi chép sử liệu",
        "part": "Chính văn",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Lạc Long Quân",
        "leaf": "[2a]",
        "page": 4,
        "review": "Đã đối chiếu bản PDF 739 trang",
        "tags": ""
      },
      "KT11": {
        "id": "KT11",
        "title": "Góc nhìn sử thần Ngô Sĩ Liên",
        "text": "Sử thần liên hệ câu chuyện nguồn cội với nền móng cơ nghiệp nước Việt. Ông lý giải những điều khác thường bằng quan niệm âm dương và mệnh trời của thời mình.",
        "type": "Ghi chép sử liệu",
        "part": "Lời bình sử thần",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Lạc Long Quân",
        "leaf": "[2a]–[2b]",
        "page": 4,
        "review": "Đã đối chiếu bản PDF 739 trang",
        "tags": "lời bình tác giả"
      },
      "KT12": {
        "id": "KT12",
        "title": "Văn Lang và Phong Châu",
        "text": "Ở mục kế tiếp, sách cho biết Hùng Vương đóng đô tại Phong Châu và chọn Văn Lang làm quốc hiệu. Phần kể về Văn Lang tiếp tục ở trang 5.",
        "type": "Ghi chép sử liệu",
        "part": "Chính văn",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Hùng Vương",
        "leaf": "[3a]",
        "page": 4,
        "review": "Đã đối chiếu bản PDF 739 trang",
        "tags": ""
      },
      "KT13": {
        "id": "KT13",
        "title": "Đọc sử liệu thế nào?",
        "text": "Sách cho ta biết người xưa đã ghi và hiểu câu chuyện ra sao. Muốn kiểm chứng một sự kiện, cần đối chiếu thêm những chứng cứ độc lập, chẳng hạn tư liệu khảo cổ.",
        "type": "Diễn giải giáo dục",
        "part": "Phương pháp đọc sử",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Lạc Long Quân",
        "leaf": "[2a]–[2b]",
        "page": 4,
        "review": "Diễn giải dựa trên PDF đã đối chiếu",
        "tags": "kiểm chứng khoa học chứng cứ"
      },
      "EGG": {
        "id": "EGG",
        "title": "Bọc trăm trứng",
        "text": "Chuyện trăm trứng được chính văn bản giới thiệu là lời tục truyền. Đây là hình ảnh huyền thoại về nguồn gốc chung.",
        "type": "Truyền thuyết",
        "part": "Tục truyền",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Lạc Long Quân",
        "leaf": "[2a]",
        "page": 4,
        "review": "Đã đối chiếu bản PDF 739 trang",
        "tags": ""
      },
      "KIN": {
        "id": "KIN",
        "title": "Ý nghĩa đồng bào",
        "text": "Ta có thể hiểu hình tượng cùng một bọc như lời nhắc về tình thân và sự gắn bó giữa người ở núi với người ở biển. Đây là một cách đọc văn hóa.",
        "type": "Diễn giải giáo dục",
        "part": "Cách hiểu biểu tượng",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Lạc Long Quân",
        "leaf": "[2a]",
        "page": 4,
        "review": "Diễn giải dựa trên PDF đã đối chiếu",
        "tags": "đoàn kết nguồn cội"
      },
      "DATE": {
        "id": "DATE",
        "title": "Mốc 2879 TCN",
        "text": "Chú thích 7 giải thích rằng người biên soạn đã suy ra năm này bằng cách tính ngược. Chú thích không xác nhận một kết quả khảo cổ.",
        "type": "Ghi chép sử liệu",
        "part": "Chú thích 7",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Kinh Dương Vương",
        "leaf": "[1b] · chú thích 7",
        "page": 3,
        "review": "Đã đối chiếu bản PDF 739 trang",
        "tags": "năm niên đại suy đoán"
      },
      "BACH": {
        "id": "BACH",
        "title": "Bách Việt",
        "text": "Chú thích 4 giải thích cách gọi chung nhiều nhóm người trong thư tịch xưa. Không thể từ tên gọi này suy ra một quốc gia hay dân tộc hiện đại duy nhất.",
        "type": "Diễn giải giáo dục",
        "part": "Cách đọc chú thích 4",
        "book": "Đại Việt sử ký toàn thư",
        "volume": "Ngoại kỷ · Quyển I",
        "section": "Kỷ Hồng Bàng thị",
        "chapter": "Lời xét đầu quyển",
        "leaf": "[1a] · chú thích 4",
        "page": 3,
        "review": "Diễn giải dựa trên PDF đã đối chiếu",
        "tags": ""
      },
      "GAME": {
        "id": "GAME",
        "title": "Thế giới của người du hành",
        "text": "Người giữ ký ức, nhà lưu giữ sử liệu, đền, vật phẩm, trang phục và cảnh quan được tạo để dẫn dắt trò chơi. Các chi tiết này không có giá trị xác nhận khảo cổ.",
        "type": "Hư cấu gameplay",
        "part": "Thiết kế trò chơi",
        "book": "Temporal Odyssey",
        "volume": "Chương 01",
        "section": "Không gian trò chơi",
        "chapter": "Thiết kế Chương 01",
        "leaf": null,
        "page": null,
        "review": "Thiết kế trò chơi",
        "tags": ""
      }
    },
    "places": {
      "archive": {
        "id": "archive",
        "name": "Người giữ sử sách",
        "zone": "Nhà lưu giữ sử liệu",
        "at": [
          -4.65,
          -6.28
        ]
      },
      "temple": {
        "id": "temple",
        "name": "Đền ký ức nguồn cội",
        "zone": "Đền ký ức",
        "at": [
          0,
          -20
        ]
      }
    },
    "groups": [
      [
        "Nhân vật",
        25
      ],
      [
        "Trình tự",
        20
      ],
      [
        "Văn hóa",
        20
      ],
      [
        "Chứng cứ",
        25
      ],
      [
        "Tra cứu",
        10
      ]
    ],
    "plan": [
      {
        "id": "pre",
        "at": "keeper",
        "name": "Khởi hành",
        "note": "Trả lời theo điều bạn đã biết. Năm câu đầu giúp so sánh trước và sau bài học, không trừ XP.",
        "kind": "choice",
        "keys": [
          "p0",
          "p1",
          "p2",
          "p3",
          "p4"
        ]
      },
      {
        "id": "family",
        "at": "archive",
        "name": "Ghép gia phả",
        "note": "Chọn thẻ phù hợp cho từng mắt xích. Sau mỗi lần nối, hãy mở nguồn để kiểm tra quan hệ.",
        "kind": "match",
        "keys": [
          "f1",
          "f2",
          "f3",
          "f4"
        ]
      },
      {
        "id": "film",
        "at": "archive",
        "name": "Ký ức Rồng Tiên",
        "note": "Trước khi xem, hãy nghĩ về ba câu hỏi bên dưới.",
        "kind": "movie",
        "keys": []
      },
      {
        "id": "eggs",
        "at": "eggs",
        "name": "Bí ẩn bọc trăm trứng",
        "note": "Xếp từng thẻ theo cách văn bản trình bày hoặc theo vai trò của nó trong trò chơi.",
        "kind": "sort",
        "keys": [
          "e1",
          "e2",
          "e3",
          "e4"
        ]
      },
      {
        "id": "forest",
        "at": "forest",
        "name": "Theo mẹ về núi",
        "note": "Ta giữ ba thẻ bị thất lạc trên đường núi. Hãy ghép đúng nhân vật, số người và nơi đến.",
        "kind": "match",
        "keys": [
          "m1",
          "m2",
          "m3"
        ]
      },
      {
        "id": "sea",
        "at": "sea",
        "name": "Theo cha về miền Nam",
        "note": "Trên bến có hai lối kể. Hãy chọn câu phù hợp với từng nguồn.",
        "kind": "compare",
        "keys": [
          "s1",
          "s2",
          "s3"
        ]
      },
      {
        "id": "comment",
        "at": "archive",
        "name": "Góc nhìn sử thần Ngô Sĩ Liên",
        "note": "Đọc lời bình trong bối cảnh thời đại của người viết.",
        "kind": "reader",
        "keys": [
          "h1"
        ]
      },
      {
        "id": "order",
        "at": "archive",
        "name": "Xếp lại dòng chuyện",
        "note": "Chạm từng thẻ theo thứ tự từ đầu đến cuối. Chọn sai có thể thử lại ngay ở bước đó.",
        "kind": "sequence",
        "keys": [
          "t0",
          "t1",
          "t2",
          "t3",
          "t4",
          "t5"
        ]
      },
      {
        "id": "evidence",
        "at": "archive",
        "name": "Huyền thoại hay chính sử?",
        "note": "Chọn theo tiêu chí của từng thẻ. Với một khẳng định về bằng chứng, hãy xét xem nguồn có đủ để kết luận hay không.",
        "kind": "sort",
        "keys": [
          "v1",
          "v2",
          "v3",
          "v4",
          "v5",
          "v6"
        ]
      },
      {
        "id": "bridge",
        "at": "temple",
        "name": "Người kế tục",
        "note": "Đặt ba mảnh ký ức lên đài đồng và đọc phần mở đầu mục Hùng Vương.",
        "kind": "reader",
        "keys": [
          "b1"
        ]
      },
      {
        "id": "post",
        "at": "temple",
        "name": "Thử thách tại đền",
        "note": "Năm câu ứng dụng. Điểm lần đầu được lưu riêng. Bạn có thể sửa câu sai sau khi đọc giải thích.",
        "kind": "choice",
        "keys": [
          "a0",
          "a1",
          "a2",
          "a3",
          "a4"
        ]
      }
    ],
    "questions": {
      "p0": {
        "id": "p0",
        "prompt": "Theo sách, tên húy của Lạc Long Quân là gì?",
        "choices": [
          "Lộc Tục",
          "Sùng Lãm",
          "Đế Lai"
        ],
        "correct": 1,
        "source": "KT03",
        "hint": "",
        "group": 0
      },
      "p1": {
        "id": "p1",
        "prompt": "Chuyện nào được kể trước việc chia con?",
        "choices": [
          "Hùng Vương đặt quốc hiệu",
          "Người con trưởng nối ngôi",
          "Lạc Long Quân kết duyên với Âu Cơ"
        ],
        "correct": 2,
        "source": "KT05",
        "hint": "",
        "group": 1
      },
      "p2": {
        "id": "p2",
        "prompt": "Hình ảnh cùng sinh một bọc gợi cho bạn điều gì?",
        "choices": [
          "Gắn bó vì chung nguồn cội",
          "Biên giới quốc gia",
          "Thời điểm lập đô"
        ],
        "correct": 0,
        "source": "KIN",
        "hint": "",
        "group": 2
      },
      "p3": {
        "id": "p3",
        "prompt": "Sách dùng từ nào khi nhắc chuyện sinh trăm trứng?",
        "choices": [
          "Đã khai quật",
          "Tục truyền",
          "Đã chứng minh"
        ],
        "correct": 1,
        "source": "EGG",
        "hint": "",
        "group": 3
      },
      "p4": {
        "id": "p4",
        "prompt": "Đâu là thông tin giúp tìm lại một dòng trong sử liệu?",
        "choices": [
          "Màu áo của nhân vật",
          "Số XP",
          "Quyển, mục và tờ"
        ],
        "correct": 2,
        "source": "KT13",
        "hint": "Tờ cho biết vị trí trong bản cổ. Trang PDF giúp tìm nhanh trên bản đang đọc.",
        "group": 4
      },
      "f1": {
        "id": "f1",
        "prompt": "Ai là cha của Lạc Long Quân?",
        "choices": [
          "Kinh Dương Vương",
          "Lạc Long Quân",
          "Âu Cơ",
          "Đế Lai",
          "Hùng Vương"
        ],
        "correct": 0,
        "source": "KT04",
        "hint": "",
        "group": null
      },
      "f2": {
        "id": "f2",
        "prompt": "Ai là cha của Âu Cơ?",
        "choices": [
          "Kinh Dương Vương",
          "Lạc Long Quân",
          "Âu Cơ",
          "Đế Lai",
          "Hùng Vương"
        ],
        "correct": 3,
        "source": "KT05",
        "hint": "",
        "group": null
      },
      "f3": {
        "id": "f3",
        "prompt": "Ghép Âu Cơ với người cùng bà sinh trăm con theo sách.",
        "choices": [
          "Kinh Dương Vương",
          "Lạc Long Quân",
          "Âu Cơ",
          "Đế Lai",
          "Hùng Vương"
        ],
        "correct": 1,
        "source": "KT06",
        "hint": "",
        "group": null
      },
      "f4": {
        "id": "f4",
        "prompt": "Người con trưởng được phong làm ai?",
        "choices": [
          "Kinh Dương Vương",
          "Lạc Long Quân",
          "Âu Cơ",
          "Đế Lai",
          "Hùng Vương"
        ],
        "correct": 4,
        "source": "KT10",
        "hint": "",
        "group": null
      },
      "e1": {
        "id": "e1",
        "prompt": "Hai người sinh trăm con trai.",
        "choices": [
          "Lời kể chính trong sách",
          "Chi tiết có dấu “tục truyền”",
          "Vật phẩm hư cấu của game"
        ],
        "correct": 0,
        "source": "KT06",
        "hint": "",
        "group": null
      },
      "e2": {
        "id": "e2",
        "prompt": "Sinh trăm trứng.",
        "choices": [
          "Lời kể chính trong sách",
          "Chi tiết có dấu “tục truyền”",
          "Vật phẩm hư cấu của game"
        ],
        "correct": 1,
        "source": "EGG",
        "hint": "",
        "group": null
      },
      "e3": {
        "id": "e3",
        "prompt": "Mảnh ký ức biết phát sáng.",
        "choices": [
          "Lời kể chính trong sách",
          "Chi tiết có dấu “tục truyền”",
          "Vật phẩm hư cấu của game"
        ],
        "correct": 2,
        "source": "GAME",
        "hint": "",
        "group": null
      },
      "e4": {
        "id": "e4",
        "prompt": "Ý nghĩa nào phù hợp với hình tượng đồng bào?",
        "choices": [
          "Cùng cội nguồn, cùng gắn bó",
          "Một mốc thời gian chính xác",
          "Một kết luận sinh học"
        ],
        "correct": 0,
        "source": "KIN",
        "hint": "",
        "group": null
      },
      "m1": {
        "id": "m1",
        "prompt": "Theo ghi chép, Âu Cơ là con gái của ai?",
        "choices": [
          "Kinh Dương Vương",
          "Đế Lai",
          "Lạc Long Quân"
        ],
        "correct": 1,
        "source": "KT05",
        "hint": "",
        "group": null
      },
      "m2": {
        "id": "m2",
        "prompt": "Bao nhiêu người con theo mẹ?",
        "choices": [
          "Một trăm",
          "Một người",
          "Năm mươi"
        ],
        "correct": 2,
        "source": "KT08",
        "hint": "",
        "group": null
      },
      "m3": {
        "id": "m3",
        "prompt": "Họ theo mẹ đi đâu?",
        "choices": [
          "Về núi",
          "Đến Nam Hải",
          "Về kinh đô"
        ],
        "correct": 0,
        "source": "KT08",
        "hint": "",
        "group": null
      },
      "s1": {
        "id": "s1",
        "prompt": "Cách ghi nào giữ được cả chú dẫn dị bản trong sách?",
        "choices": [
          "Về miền Nam, có bản chép Nam Hải",
          "Theo cha xuống biển",
          "Theo cha lên núi"
        ],
        "correct": 0,
        "source": "KT09",
        "hint": "",
        "group": null
      },
      "s2": {
        "id": "s2",
        "prompt": "Trong truyện dân gian phổ biến, cách nói nào thường gặp?",
        "choices": [
          "Về miền Nam, có bản chép Nam Hải",
          "Theo cha xuống biển",
          "Theo cha lên núi"
        ],
        "correct": 1,
        "source": "KT09",
        "hint": "",
        "group": null
      },
      "s3": {
        "id": "s3",
        "prompt": "Vì sao nên nhắc tới cả miền Nam và Nam Hải khi dẫn sách?",
        "choices": [
          "Để phủ nhận mọi truyện dân gian",
          "Để xác định biên giới ngày nay",
          "Để người đọc biết sách lưu lại hai cách ghi"
        ],
        "correct": 2,
        "source": "KT09",
        "hint": "",
        "group": null
      },
      "h1": {
        "id": "h1",
        "prompt": "Đoạn lý giải cơ nghiệp nước Việt qua âm dương và mệnh trời thuộc phần nào?",
        "choices": [
          "Lời thoại của Lạc Long Quân",
          "Lời bình của sử thần",
          "Kết quả khai quật"
        ],
        "correct": 1,
        "source": "KT11",
        "hint": "Cần phân biệt giọng của người bình sử với lời nhân vật và chứng cứ độc lập.",
        "group": null
      },
      "t0": {
        "id": "t0",
        "prompt": "Chọn sự việc thứ 1 trong câu chuyện.",
        "choices": [
          "Kinh Dương Vương sinh Lạc Long Quân",
          "Lạc Long Quân lấy Âu Cơ",
          "Hai người sinh trăm con",
          "Cha mẹ quyết định chia con",
          "50 theo mẹ về núi, 50 theo cha về miền Nam",
          "Con trưởng được phong làm Hùng Vương"
        ],
        "correct": 0,
        "source": "KT04",
        "hint": "Bắt đầu từ thế hệ cha của Lạc Long Quân.",
        "group": null
      },
      "t1": {
        "id": "t1",
        "prompt": "Chọn sự việc thứ 2 trong câu chuyện.",
        "choices": [
          "Kinh Dương Vương sinh Lạc Long Quân",
          "Lạc Long Quân lấy Âu Cơ",
          "Hai người sinh trăm con",
          "Cha mẹ quyết định chia con",
          "50 theo mẹ về núi, 50 theo cha về miền Nam",
          "Con trưởng được phong làm Hùng Vương"
        ],
        "correct": 1,
        "source": "KT05",
        "hint": "Đến cuộc kết duyên của thế hệ tiếp theo.",
        "group": null
      },
      "t2": {
        "id": "t2",
        "prompt": "Chọn sự việc thứ 3 trong câu chuyện.",
        "choices": [
          "Kinh Dương Vương sinh Lạc Long Quân",
          "Lạc Long Quân lấy Âu Cơ",
          "Hai người sinh trăm con",
          "Cha mẹ quyết định chia con",
          "50 theo mẹ về núi, 50 theo cha về miền Nam",
          "Con trưởng được phong làm Hùng Vương"
        ],
        "correct": 2,
        "source": "KT06",
        "hint": "Trăm người con xuất hiện trước cuộc chia tay.",
        "group": null
      },
      "t3": {
        "id": "t3",
        "prompt": "Chọn sự việc thứ 4 trong câu chuyện.",
        "choices": [
          "Kinh Dương Vương sinh Lạc Long Quân",
          "Lạc Long Quân lấy Âu Cơ",
          "Hai người sinh trăm con",
          "Cha mẹ quyết định chia con",
          "50 theo mẹ về núi, 50 theo cha về miền Nam",
          "Con trưởng được phong làm Hùng Vương"
        ],
        "correct": 3,
        "source": "KT07",
        "hint": "Quyết định chia con có trước khi hai nhóm lên đường.",
        "group": null
      },
      "t4": {
        "id": "t4",
        "prompt": "Chọn sự việc thứ 5 trong câu chuyện.",
        "choices": [
          "Kinh Dương Vương sinh Lạc Long Quân",
          "Lạc Long Quân lấy Âu Cơ",
          "Hai người sinh trăm con",
          "Cha mẹ quyết định chia con",
          "50 theo mẹ về núi, 50 theo cha về miền Nam",
          "Con trưởng được phong làm Hùng Vương"
        ],
        "correct": 4,
        "source": "KT09",
        "hint": "Mỗi nhóm có năm mươi người con.",
        "group": null
      },
      "t5": {
        "id": "t5",
        "prompt": "Chọn sự việc thứ 6 trong câu chuyện.",
        "choices": [
          "Kinh Dương Vương sinh Lạc Long Quân",
          "Lạc Long Quân lấy Âu Cơ",
          "Hai người sinh trăm con",
          "Cha mẹ quyết định chia con",
          "50 theo mẹ về núi, 50 theo cha về miền Nam",
          "Con trưởng được phong làm Hùng Vương"
        ],
        "correct": 5,
        "source": "KT10",
        "hint": "Kết thúc bằng việc trao ngôi cho con trưởng.",
        "group": null
      },
      "v1": {
        "id": "v1",
        "prompt": "Sử sách chép tên húy Lạc Long Quân là Sùng Lãm.",
        "choices": [
          "Khớp với văn bản",
          "Suy diễn thiếu căn cứ",
          "Chi tiết do trò chơi tạo ra"
        ],
        "correct": 0,
        "source": "KT03",
        "hint": "",
        "group": null
      },
      "v2": {
        "id": "v2",
        "prompt": "Cụm từ “tục truyền” đi cùng chuyện sinh trăm trứng.",
        "choices": [
          "Khớp với văn bản",
          "Suy diễn thiếu căn cứ",
          "Chi tiết do trò chơi tạo ra"
        ],
        "correct": 0,
        "source": "KT06",
        "hint": "",
        "group": null
      },
      "v3": {
        "id": "v3",
        "prompt": "Mọi điều được chép trong sử sách đều đã được khoa học chứng minh.",
        "choices": [
          "Khớp với văn bản",
          "Suy diễn thiếu căn cứ",
          "Chi tiết do trò chơi tạo ra"
        ],
        "correct": 1,
        "source": "KT13",
        "hint": "",
        "group": null
      },
      "v4": {
        "id": "v4",
        "prompt": "Nhà lưu giữ sử liệu trong game là một di tích đã được khảo cổ xác nhận.",
        "choices": [
          "Khớp với văn bản",
          "Suy diễn thiếu căn cứ",
          "Chi tiết do trò chơi tạo ra"
        ],
        "correct": 1,
        "source": "GAME",
        "hint": "Khẳng định có bằng chứng khảo cổ là suy diễn. Chính công trình trong game là một sáng tạo.",
        "group": null
      },
      "v5": {
        "id": "v5",
        "prompt": "Chú thích 7 coi năm 2879 TCN là niên đại suy đoán.",
        "choices": [
          "Khớp với văn bản",
          "Suy diễn thiếu căn cứ",
          "Chi tiết do trò chơi tạo ra"
        ],
        "correct": 0,
        "source": "DATE",
        "hint": "",
        "group": null
      },
      "v6": {
        "id": "v6",
        "prompt": "Cánh cổng thời gian đưa người chơi vào làng.",
        "choices": [
          "Khớp với văn bản",
          "Suy diễn thiếu căn cứ",
          "Chi tiết do trò chơi tạo ra"
        ],
        "correct": 2,
        "source": "GAME",
        "hint": "",
        "group": null
      },
      "b1": {
        "id": "b1",
        "prompt": "Cặp quốc hiệu và nơi đóng đô nào được ghi ở phần tiếp theo?",
        "choices": [
          "Văn Lang và Phong Châu",
          "Xích Quỷ và Phong Châu",
          "Văn Lang và Nam Hải"
        ],
        "correct": 0,
        "source": "KT12",
        "hint": "",
        "group": null
      },
      "a0": {
        "id": "a0",
        "prompt": "Lộc Tục là tên húy của nhân vật nào được sách chép cai quản Xích Quỷ?",
        "choices": [
          "Đế Lai",
          "Lạc Long Quân",
          "Kinh Dương Vương"
        ],
        "correct": 2,
        "source": "KT01",
        "hint": "Kinh Dương Vương cai quản phương Nam, nước được gọi là Xích Quỷ.",
        "group": 0
      },
      "a1": {
        "id": "a1",
        "prompt": "Sau khi chia con, sách kể ai nối ngôi?",
        "choices": [
          "Người con trưởng làm Hùng Vương",
          "Đế Lai",
          "Kinh Dương Vương"
        ],
        "correct": 0,
        "source": "KT10",
        "hint": "",
        "group": 1
      },
      "a2": {
        "id": "a2",
        "prompt": "Một bạn kể chuyện trăm trứng để nói về tình thân. Bạn ấy đang làm gì?",
        "choices": [
          "Xác lập biên giới",
          "Diễn giải ý nghĩa văn hóa",
          "Công bố phát hiện sinh học"
        ],
        "correct": 1,
        "source": "KIN",
        "hint": "",
        "group": 2
      },
      "a3": {
        "id": "a3",
        "prompt": "Cần gì để kiểm chứng một sự việc trong lời bình của sử thần?",
        "choices": [
          "Hình ảnh trong game",
          "Số lần chuyện được kể lại",
          "Nguồn chứng cứ độc lập"
        ],
        "correct": 2,
        "source": "KT13",
        "hint": "",
        "group": 3
      },
      "a4": {
        "id": "a4",
        "prompt": "Muốn kiểm tra dị bản Nam Hải, bạn tra ở đâu trong Ngoại kỷ, Quyển I?",
        "choices": [
          "Mục Lạc Long Quân, tờ [2a]",
          "Mục Kinh Dương Vương, tờ [1b]",
          "Mục Hùng Vương, tờ [3a]"
        ],
        "correct": 0,
        "source": "KT09",
        "hint": "",
        "group": 4
      },
      "r10": {
        "id": "r10",
        "prompt": "Người được gọi là Sùng Lãm là ai?",
        "choices": [
          "Lạc Long Quân",
          "Kinh Dương Vương",
          "Đế Lai"
        ],
        "correct": 0,
        "source": "KT03",
        "hint": "",
        "group": null
      },
      "r11": {
        "id": "r11",
        "prompt": "Ghép cha của Âu Cơ với tên người con gái.",
        "choices": [
          "Đế Minh và Âu Cơ",
          "Đế Lai và Âu Cơ",
          "Lộc Tục và Âu Cơ"
        ],
        "correct": 1,
        "source": "KT05",
        "hint": "",
        "group": null
      },
      "r12": {
        "id": "r12",
        "prompt": "Sách gọi nước do Kinh Dương Vương cai quản là gì?",
        "choices": [
          "Văn Lang",
          "Nam Hải",
          "Xích Quỷ"
        ],
        "correct": 2,
        "source": "KT02",
        "hint": "",
        "group": null
      },
      "r30": {
        "id": "r30",
        "prompt": "Việc nào có sau cuộc kết duyên?",
        "choices": [
          "Trao quyền cho Kinh Dương Vương",
          "Sinh trăm người con",
          "Đế Minh đi tuần"
        ],
        "correct": 1,
        "source": "KT06",
        "hint": "",
        "group": null
      },
      "r31": {
        "id": "r31",
        "prompt": "Việc nào khép lại mục kể về các con?",
        "choices": [
          "Phong con trưởng nối ngôi",
          "Lấy Âu Cơ",
          "Đặt tên Xích Quỷ"
        ],
        "correct": 0,
        "source": "KT10",
        "hint": "",
        "group": null
      },
      "r32": {
        "id": "r32",
        "prompt": "Nhóm theo mẹ rời đi theo hướng nào?",
        "choices": [
          "Nam Hải",
          "Miền Nam",
          "Về núi"
        ],
        "correct": 2,
        "source": "KT08",
        "hint": "",
        "group": null
      },
      "r70": {
        "id": "r70",
        "prompt": "Vì sao phải giữ cụm “tục truyền”?",
        "choices": [
          "Để đánh dấu một lớp lời kể",
          "Để chỉ năm tháng",
          "Để tính khoảng cách"
        ],
        "correct": 0,
        "source": "EGG",
        "hint": "",
        "group": null
      },
      "r71": {
        "id": "r71",
        "prompt": "Đâu là một diễn giải văn hóa?",
        "choices": [
          "Số tờ của sách",
          "Chung một bọc gợi tình đồng bào",
          "Trang của chú thích 7"
        ],
        "correct": 1,
        "source": "KIN",
        "hint": "",
        "group": null
      },
      "r72": {
        "id": "r72",
        "prompt": "Muốn kiểm tra cách tính 2879 TCN, nên đọc đâu?",
        "choices": [
          "Hình ảnh trong game",
          "Lời người đánh cá",
          "Chú thích 7, trang 3"
        ],
        "correct": 2,
        "source": "DATE",
        "hint": "",
        "group": null
      }
    },
    "reviews": [
      {
        "day": 1,
        "keys": [
          "r10",
          "r11",
          "r12"
        ]
      },
      {
        "day": 3,
        "keys": [
          "r30",
          "r31",
          "r32"
        ]
      },
      {
        "day": 7,
        "keys": [
          "r70",
          "r71",
          "r72"
        ]
      }
    ]
  }
};
// Pure state transitions. This module is also embedded in the Sheets adapter.
function prepareStudy(s) {
  if (!s.study) {
    if (s.completed || s.found.length) {
      s.legacy = {
        completed: s.completed,
        found: s.found.slice(),
        cards: s.cards.slice(),
        earned: s.earned,
      };
      s.completed = false;
      s.found = [];
      s.cards = [];
      s.earned = 0;
      s.attempts = 0;
    }
    s.study = { answers: {}, finishedAt: 0, version: 2 };
  }
  return s.study;
}
function destination(c, id) {
  return [c.npc, ...c.items, ...Object.values(c.places)].find((o) => o.id === id);
}
function chapterStep(c, s) {
  if (s.completed) return { id: 'done', at: 'temple', name: 'Hành trình đã hoàn thành', keys: [] };
  if (!s.accepted) return { id: 'welcome', at: c.npc.id, name: 'Gặp Người giữ ký ức', keys: [] };
  const answers = s.study.answers;
  for (const step of c.plan) {
    if (step.kind === 'movie' && !s.viewed) return step;
    const key = step.keys.find(
      (k) => !answers[k] || (step.id !== 'pre' && answers[k].last !== c.questions[k].correct),
    );
    if (key) return { ...step, key };
  }
  return { id: 'final', at: 'temple', name: 'Lời hẹn núi biển', keys: [] };
}
function recordStudy(c, s, cmd, now) {
  const step = chapterStep(c, s);
  const q = c.questions[cmd.key],
    review = c.reviews.find((r) => r.keys.includes(cmd.key));
  const target = destination(c, step.at);
  if (!q || !Number.isInteger(cmd.choice) || cmd.choice < 0 || cmd.choice >= q.choices.length)
    throw Error('Lựa chọn không hợp lệ.');
  if (review) {
    if (!s.completed || now < s.study.finishedAt + 86400000 * review.day)
      throw Error('Chưa tới mốc ôn tập.');
  } else if (
    cmd.key !== step.key ||
    Math.hypot(s.pos[0] - target.at[0], s.pos[1] - target.at[1]) > c.reach + 0.02
  )
    throw Error('Hãy đến đúng điểm nhiệm vụ.');
  const log = s.study.answers;
  const item = log[q.id] || (log[q.id] = { first: cmd.choice, count: 0 });
  item.last = cmd.choice;
  item.count++;
  if (
    !review &&
    chapterStep(c, s).id !== step.id &&
    c.items.some((x) => x.id === step.id) &&
    !s.found.includes(step.id)
  ) {
    s.found.push(step.id);
    if (s.found.length === c.items.length) s.task = 4;
  }
}
function assessment(c, s) {
  const log = s.study.answers;
  function points(id, attempt) {
    return c.plan
      .find((x) => x.id === id)
      .keys.reduce((total, k) => {
        const q = c.questions[k];
        return total + (log[k]?.[attempt] === q.correct ? c.groups[q.group][1] : 0);
      }, 0);
  }
  const missed = Object.keys(log).filter((k) => log[k].first !== c.questions[k].correct);
  return {
    before: points('pre', 'first'),
    after: points('post', 'first'),
    practice: points('post', 'last'),
    missed,
  };
}
function inventory(c, s) {
  return [
    ...c.items.filter((o) => s.found.includes(o.id)).map((x) => ({ ...x, name: 'Mảnh · ' + x.name })),
    ...(s.completed ? [...c.cards, { name: 'Huy hiệu Nhà du hành nguồn cội', source: 'GAME' }] : []),
  ];
}
