/*
 * GhostBlur — MAIN world hook (runs in the page's own JS context).
 *
 * Content scripts live in an isolated world, so they cannot replace the
 * page's `Notification` constructor. This file is declared with
 * "world": "MAIN" and patches:
 *   - window.Notification          (WhatsApp Web / Telegram Web alerts)
 *   - ServiceWorkerRegistration.prototype.showNotification
 *
 * It only ever runs when the user enabled "Redact desktop notifications".
 */
(function () {
  'use strict';

  if (window.__ghostblurMainLoaded) return;
  window.__ghostblurMainLoaded = true;

  var cfg = {
    enabled: false,
    protectTitle: false,
    redactNotifications: false,
    titleText: 'Chat'
  };

  var notifyPatched = false;
  var OriginalNotification = null;

  function parseConfig(detail) {
    try {
      var parsed = JSON.parse(detail);
      if (parsed && typeof parsed === 'object') {
        cfg.enabled = parsed.enabled !== false;
        cfg.protectTitle = parsed.protectTitle === true;
        cfg.redactNotifications = parsed.redactNotifications === true;
        if (typeof parsed.titleText === 'string' && parsed.titleText) cfg.titleText = parsed.titleText;
      }
    } catch (e) {
      /* ignore malformed payloads */
    }
    sync();
  }

  function sync() {
    var active = cfg.enabled === true;
    if (active && cfg.redactNotifications) patchNotifications();
    else unpatchNotifications();
  }

  function redactedTitle() {
    return cfg.titleText || 'Chat';
  }

  function redactOptions(options) {
    if (!options || typeof options !== 'object') return options;
    var copy = {};
    for (var k in options) {
      if (Object.prototype.hasOwnProperty.call(options, k)) copy[k] = options[k];
    }
    copy.body = 'Message hidden by GhostBlur';
    copy.silent = true;
    return copy;
  }

  /* ---------------- Notification constructor ---------------- */

  function patchNotifications() {
    if (notifyPatched) return;
    if (typeof window.Notification !== 'function') return;

    OriginalNotification = window.Notification;

    function GhostBlurNotification(title, options) {
      if (cfg.enabled && cfg.redactNotifications) {
        return new OriginalNotification(redactedTitle(), redactOptions(options));
      }
      return new OriginalNotification(title, options);
    }

    GhostBlurNotification.prototype = OriginalNotification.prototype;
    try {
      ['permission', 'maxActions'].forEach(function (prop) {
        if (prop in OriginalNotification) {
          Object.defineProperty(GhostBlurNotification, prop, {
            get: function () {
              return OriginalNotification[prop];
            }
          });
        }
      });
    } catch (e) {
      /* ignore */
    }
    try {
      window.Notification = GhostBlurNotification;
      notifyPatched = true;
    } catch (e) {
      notifyPatched = false;
    }
  }

  function unpatchNotifications() {
    if (!notifyPatched || !OriginalNotification) return;
    try {
      window.Notification = OriginalNotification;
    } catch (e) {
      /* ignore */
    }
    notifyPatched = false;
  }

  /* ---------------- Service worker notifications ---------------- */

  function patchShowNotification() {
    try {
      if (typeof ServiceWorkerRegistration === 'undefined') return;
      var proto = ServiceWorkerRegistration.prototype;
      if (!proto || proto.__ghostblurPatched) return;
      var original = proto.showNotification;
      if (typeof original !== 'function') return;
      proto.showNotification = function (title, options) {
        if (cfg.enabled && cfg.redactNotifications) {
          return original.call(this, redactedTitle(), redactOptions(options));
        }
        return original.call(this, title, options);
      };
      proto.__ghostblurPatched = true;
    } catch (e) {
      /* ignore */
    }
  }

  /* ---------------- History SPA navigation hook ---------------- */

  function patchHistory() {
    try {
      if (!window.history || window.history.__ghostblurHistoryPatched) return;
      ['pushState', 'replaceState'].forEach(function (method) {
        var orig = window.history[method];
        if (typeof orig !== 'function') return;
        window.history[method] = function () {
          var result = orig.apply(this, arguments);
          try {
            window.dispatchEvent(new CustomEvent('ghostblur:urlchange'));
          } catch (e) {
            /* ignore */
          }
          return result;
        };
      });
      window.history.__ghostblurHistoryPatched = true;
    } catch (e) {
      /* ignore */
    }
  }

  /* ---------------- Title hook (second layer, best effort) ---------------- */

  function patchTitle() {
    try {
      var desc = Object.getOwnPropertyDescriptor(Document.prototype, 'title');
      if (!desc || !desc.set || desc.set.__ghostblurPatched) return;
      var originalSet = desc.set;
      var patchedSet = function (value) {
        if (cfg.enabled && cfg.protectTitle && value !== redactedTitle()) {
          return originalSet.call(this, redactedTitle());
        }
        return originalSet.call(this, value);
      };
      patchedSet.__ghostblurPatched = true;
      Object.defineProperty(Document.prototype, 'title', {
        get: desc.get,
        set: patchedSet,
        configurable: true,
        enumerable: desc.enumerable
      });
    } catch (e) {
      /* ignore */
    }
  }

  window.addEventListener('ghostblur:config', function (event) {
    parseConfig(event && event.detail);
  });

  patchTitle();
  patchHistory();
  patchShowNotification();

  /* ServiceWorkerRegistration may not exist yet at document_start — retry a
     couple of times until the global shows up. */
  var swTries = 0;
  var swTimer = setInterval(function () {
    swTries++;
    if (typeof ServiceWorkerRegistration !== 'undefined' || swTries >= 20) {
      clearInterval(swTimer);
      patchShowNotification();
    }
  }, 250);

  /* The ISOLATED-world script may have dispatched its config before this
     script registered its listener — announce readiness and ask again. */
  try {
    window.dispatchEvent(new CustomEvent('ghostblur:ready'));
  } catch (e) {
    /* ignore */
  }
})();
