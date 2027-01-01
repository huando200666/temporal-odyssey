/* User-provided soundtrack, kept quiet and separate from video playback. */
(function () {
  'use strict';
  var audio = document.getElementById('background-music');
  var button = document.getElementById('music-toggle');
  if (!audio || !button) return;
  var KEY = 'temporal_background_music';
  var enabled = true;
  var unlocked = false;
  var fadeFrame;
  var starting = false;
  var volume = 0.12;
  try { enabled = localStorage.getItem(KEY) !== 'off'; } catch (_) {}
  audio.volume = volume;

  function render() {
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', enabled ? 'Tắt nhạc nền' : 'Bật nhạc nền');
    button.title = enabled ? 'Tắt nhạc nền' : 'Bật nhạc nền';
    button.querySelector('span').textContent = enabled ? 'Nhạc: Bật' : 'Nhạc: Tắt';
  }
  function videoPlaying() {
    if (document.body.classList.contains('adventure-film') || document.querySelector('#vmodal.open')) return true;
    return Array.from(document.querySelectorAll('video')).some(function (video) { return !video.paused && !video.ended; });
  }
  function shouldPlay() { return enabled && unlocked && !document.hidden && !videoPlaying(); }
  function pause() {
    cancelAnimationFrame(fadeFrame);
    audio.pause();
    audio.volume = volume;
  }
  function fadeIn() {
    var start = performance.now();
    function frame(now) {
      if (!shouldPlay() || audio.paused) return;
      audio.volume = volume * Math.min(1, (now - start) / 700);
      if (audio.volume < volume) fadeFrame = requestAnimationFrame(frame);
    }
    fadeFrame = requestAnimationFrame(frame);
  }
  function sync() {
    if (!shouldPlay()) { pause(); return; }
    if (!audio.paused || starting) return;
    starting = true;
    audio.volume = 0;
    audio.play().then(function () {
      starting = false;
      if (shouldPlay()) fadeIn(); else pause();
    }).catch(function (error) {
      starting = false;
      // Closing a video can race a play request that its opening interrupted.
      if (error && error.name === 'AbortError' && shouldPlay()) sync();
      // A later user gesture can retry when the browser permits playback.
    });
  }
  button.addEventListener('click', function () {
    enabled = !enabled;
    unlocked = true;
    try { localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch (_) {}
    render();
    sync();
  });
  function unlock(event) {
    if (!event.isTrusted || button.contains(event.target)) return;
    unlocked = true;
    sync();
  }
  document.addEventListener('click', unlock);
  document.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('play', function (event) { if (event.target.tagName === 'VIDEO') sync(); }, true);
  document.addEventListener('pause', function (event) { if (event.target.tagName === 'VIDEO') sync(); }, true);
  document.addEventListener('ended', function (event) { if (event.target.tagName === 'VIDEO') sync(); }, true);
  var modal = document.getElementById('vmodal');
  if (modal) new MutationObserver(sync).observe(modal, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('pagehide', pause);
  window.addEventListener('pageshow', sync);
  window.addEventListener('adventure-audio', sync);
  render();
})();
