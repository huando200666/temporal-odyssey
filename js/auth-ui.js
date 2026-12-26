/* Temporal Odyssey — Auth Screen UI Helpers */
(function () {
  'use strict';

  var REMEMBER_KEY = 'temporal_remember_user';

  var EYE_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_CLOSED = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.7 10.7 0 0 1 12 19.5C5.6 19.5 2 12 2 12a21.8 21.8 0 0 1 5.06-6.94"/><path d="M9.9 4.24A10.4 10.4 0 0 1 12 4.5C18.4 4.5 22 12 22 12a21.8 21.8 0 0 1-3.16 4.59"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="2" y1="2" x2="22" y2="22"/></svg>';

  window.toggleAuthPassword = function (inputId, btn) {
    var input = document.getElementById(inputId);
    if (!input || !btn) return;
    var showing = input.type === 'text';
    input.type = showing ? 'password' : 'text';
    btn.innerHTML = showing ? EYE_OPEN : EYE_CLOSED;
    btn.setAttribute('aria-label', showing ? 'Hiện mật khẩu' : 'Ẩn mật khẩu');
  };

  window.fillDemoAccount = function () {
    var u = document.getElementById('login-user');
    var p = document.getElementById('login-pass');
    if (typeof window.switchAuth === 'function') window.switchAuth('login');
    if (u) u.value = 'datascience';
    if (p) p.value = 'uneti';
    var err = document.getElementById('login-err');
    if (err) err.textContent = '';
    if (typeof window.toast === 'function') {
      window.toast('Đã điền tài khoản demo: datascience / uneti');
    }
  };

  window.showForgotPassword = function () {
    var msg = 'Bạn có thể dùng tài khoản demo (datascience / uneti) hoặc chuyển sang mục Đăng ký để tạo tài khoản mới.';
    if (typeof window.toast === 'function') window.toast(msg);
    else alert(msg);
  };

  function syncHeading(mode) {
    var heading = document.getElementById('auth-card-heading');
    if (heading) {
      heading.textContent = mode === 'register' ? 'ĐĂNG KÝ' : 'ĐĂNG NHẬP';
    }
  }

  function wrapSwitchAuth() {
    if (typeof window.switchAuth === 'function' && !window.switchAuth.__heritageWrapped) {
      var orig = window.switchAuth;
      var wrapped = function (mode) {
        var r = orig.apply(this, arguments);
        syncHeading(mode);
        return r;
      };
      wrapped.__heritageWrapped = true;
      window.switchAuth = wrapped;
    }
  }

  function initRememberUser() {
    var checkbox = document.getElementById('login-remember');
    var userInput = document.getElementById('login-user');
    if (!checkbox || !userInput) return;

    try {
      var saved = localStorage.getItem(REMEMBER_KEY);
      if (saved) {
        userInput.value = saved;
        checkbox.checked = true;
      }
    } catch (e) {}

    var persist = function () {
      try {
        if (checkbox.checked && userInput.value.trim()) {
          localStorage.setItem(REMEMBER_KEY, userInput.value.trim());
        } else if (!checkbox.checked) {
          localStorage.removeItem(REMEMBER_KEY);
        }
      } catch (e) {}
    };

    checkbox.addEventListener('change', persist);
    userInput.addEventListener('input', function () {
      if (checkbox.checked) persist();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    wrapSwitchAuth();
    initRememberUser();
    var regBox = document.getElementById('register-box');
    if (regBox && regBox.classList.contains('active')) syncHeading('register');
  });
})();
