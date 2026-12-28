/*
  TelemetryDeck "appstore-click" signal for token-board.app (same mechanism as
  kidstimer.app and visual-schedule.app).

  Loads the TelemetryDeck JavaScript SDK (@telemetrydeck/sdk, ES module, no
  dependencies) from this site (assets/vendor/, self-hosted since S1,
  2026-11-14) at runtime and sends one signal per click on an
  own App Store link (app id 6752328327):  type "appstore-click",
  payload { page, position, source, path, referrer }.

  - source mirrors the Web SDK's "combinedSource" so clicks can be compared
    with pageviews by source: the utm_source query parameter if present (e.g.
    "chatgpt.com"), else the host of an external referrer (e.g.
    "www.google.com"), else "none". path is the page path, referrer the raw
    referrer host (may be token-board.app for internal navigation). No query
    strings, no full URLs, nothing personal.
  - position comes from the link's data-td-position attribute (nav, hero,
    demo, download, faq, cta, footer, guide-cta, guide-list).
  - Second signal, "crosslink-click": one per click on a link to one of our
    other sites. Such a link carries data-out (first-then | visual-schedule |
    kidstimer | keepquiet) and data-td-position. Payload { page, position, target, source,
    path, referrer }. It never changes "appstore-click": App Store links have
    no data-out, and a data-out link is never an App Store link.
  - Third signal, "printable-download" (2026-12-28): one per click on the
    download link of a printable PDF (guides/printable-token-board.html). Such
    a link carries data-printable with a fixed name from PRINTABLES; any other
    name sends nothing. Payload { file, page }, two fixed values.
  - Pageviews are still sent by the separate Web SDK tag in <head>; this file
    does not touch them.
  - Navigation is never blocked or delayed: the click handler only fires a
    keepalive POST and returns. If the SDK fails to load, nothing is sent and
    the links keep working as plain links.
  - Cookieless: clientUser is a random value per page load, never stored.
  - Test mode (signals flagged as test data): ?test=1 in the URL,
    body[data-td-test="1"], or localhost / file: (added 2026-10-19, T4).
*/
(function () {
  var APP_ID = 'C2A6027C-00E1-4CC9-9FD5-C7A238880FF4';
  var SDK_URL = './vendor/telemetrydeck-sdk-2.0.4.js'; // relative to THIS module (assets/), so it works from / and /guides/
  var CROSSLINK_TARGETS = { 'first-then': 1, 'visual-schedule': 1, 'kidstimer': 1, 'keepquiet': 1 };
  var PRINTABLES = { 'token-board-5': 1, 'token-board-10': 1 };
  var td = null;

  function pageSlug() {
    var explicit = document.body && document.body.getAttribute('data-td-page');
    if (explicit) return explicit;
    var path = location.pathname.replace(/\/index\.html$/, '/');
    if (path === '' || path === '/') return 'home';
    var guide = path.match(/\/guides\/([^\/]+)\.html$/);
    if (guide) return 'guide-' + guide[1];
    var name = path.replace(/^.*\//, '').replace(/\.html$/, '');
    return name || 'home';
  }

  function referrerHost() {
    try {
      return document.referrer ? new URL(document.referrer).hostname : '';
    } catch (e) { return ''; }
  }

  function source() {
    var utm = '';
    try { utm = new URLSearchParams(location.search).get('utm_source') || ''; } catch (e) {}
    if (utm) return utm.toLowerCase().slice(0, 100);
    var host = referrerHost();
    if (host && host !== location.hostname) return host;
    return 'none';
  }

  function randomId() {
    try {
      if (crypto && crypto.randomUUID) return crypto.randomUUID();
    } catch (e) {}
    return String(Date.now()) + '-' + Math.random().toString(36).slice(2);
  }

  function isTestMode() {
    // Same rule as assets/tool-signals.js: ?test=1, body[data-td-test="1"], localhost / file:.
    try { if (new URLSearchParams(location.search).get('test') === '1') return true; } catch (e) {}
    try { if (document.body && document.body.getAttribute('data-td-test') === '1') return true; } catch (e) {}
    return /^localhost$|^127(\.\d+){0,2}\.\d+$|^\[::1?]$/.test(location.hostname) ||
      location.protocol === 'file:';
  }

  try {
    import(SDK_URL).then(function (mod) {
      var TelemetryDeck = mod.default;
      var instance = new TelemetryDeck({
        appID: APP_ID,
        clientUser: randomId(),
        testMode: isTestMode()
      });
      // Same request as the SDK's own _post (pinned 2.0.4), plus keepalive so
      // the browser finishes the POST even while it navigates to the App Store.
      instance._post = function (body) {
        return fetch(instance.target, {
          method: 'POST',
          mode: 'cors',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
      };
      td = instance;
    }).catch(function () { /* SDK unavailable: links still work, no signal */ });
  } catch (e) { /* dynamic import unsupported: same fallback */ }

  document.addEventListener('click', function (ev) {
    var target = ev.target;
    if (!target || !target.closest || !td) return;
    var cross = target.closest('a[data-out]');
    if (cross) {
      var out = cross.getAttribute('data-out');
      if (!CROSSLINK_TARGETS[out]) return;
      try {
        td.signal('crosslink-click', {
          page: pageSlug(),
          position: cross.getAttribute('data-td-position') || 'other',
          target: out,
          source: source(),
          path: location.pathname,
          referrer: referrerHost() || 'none'
        }).catch(function () {});
      } catch (e) {}
      return;
    }
    var printable = target.closest('a[data-printable]');
    if (printable) {
      var file = printable.getAttribute('data-printable');
      if (!Object.prototype.hasOwnProperty.call(PRINTABLES, file)) return;
      try { td.signal('printable-download', { file: file, page: pageSlug() }).catch(function () {}); } catch (e) {}
      return;
    }
    var link = target.closest('a[href*="id6752328327"]');
    if (!link) return;
    var position = link.getAttribute('data-td-position') || 'other';
    try {
      td.signal('appstore-click', {
        page: pageSlug(),
        position: position,
        source: source(),
        path: location.pathname,
        referrer: referrerHost() || 'none'
      }).catch(function () {});
    } catch (e) {}
  });
})();
