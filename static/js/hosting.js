/* Static-host routing and transport only; no offline accounts or game state. */
(function () {
  'use strict';
  window.temporalRoutePath = function () {
    return window.TEMPORAL_STATIC_HOST ? (location.hash.replace(/^#/, '') || '/landing') : location.pathname;
  };
  const apiBase = String(window.TEMPORAL_API_BASE || '').replace(/\/$/, '');
  if (apiBase) {
    const nativeFetch = window.fetch.bind(window);
    window.fetch = function (input, options) {
      if (typeof input === 'string' && input.startsWith('/api/')) input = apiBase + input;
      return nativeFetch(input, options);
    };
  }
  window.addEventListener('hashchange', function () {
    if (!window.TEMPORAL_STATIC_HOST || typeof window._applyPathRoute !== 'function') return;
    window._applyPathRoute(false);
    if (typeof window._runPendingRouteIfReady === 'function') window._runPendingRouteIfReady();
  });
})();
