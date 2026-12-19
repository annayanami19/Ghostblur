/*
 * GhostBlur — service worker (MV3 background).
 *
 * Handles: first-run defaults, keyboard commands, context menus, toolbar badge,
 * and dynamic content-script registration/injection for opt-in custom sites.
 */
importScripts('../common/defaults.js');
importScripts('../common/i18n.js');

var D = self.GhostBlurDefaults;

var BADGE = {
  on: { text: 'ON', color: '#6d7cff' },
  panic: { text: '!!', color: '#f87171' },
  off: { text: '', color: '#8b91b4' }
};

var DYNAMIC_PREFIX = 'gb-custom:';
var PENDING_ENABLE_KEY = 'gbPendingEnable';
var PENDING_ENABLE_TTL_MS = 60000;
var ISOLATED_FILES = [
  'src/common/defaults.js',
  'src/common/i18n.js',
  'src/content/content.js',
  'src/content/picker.js'
];
var MAIN_FILES = ['src/content/main.js'];

/* ------------------------------------------------------------------ *
 * Small Chrome MV3 callback/promise bridge
 * ------------------------------------------------------------------ */

function callChrome(fn, ctx, args, cb) {
  var done = typeof cb === 'function' ? cb : function () {};
  if (typeof fn !== 'function') {
    done(null);
    return;
  }
  var settled = false;
  function finish(val) {
    if (settled) return;
    settled = true;
    done(val);
  }
  try {
    var ret = fn.apply(ctx, args.concat([function (res) {
      void (chrome.runtime && chrome.runtime.lastError);
      finish(res);
    }]));
    if (ret && typeof ret.then === 'function') {
      ret.then(finish, function () { finish(null); });
    }
  } catch (e) {
    try {
      var ret2 = fn.apply(ctx, args);
      if (ret2 && typeof ret2.then === 'function') {
        ret2.then(finish, function () { finish(null); });
        return;
      }
      finish(ret2);
    } catch (e2) {
      finish(null);
    }
  }
}

function scriptIdFor(siteId, world) {
  return DYNAMIC_PREFIX + (world === 'MAIN' ? 'main:' : 'iso:') + siteId;
}

function originMatchesGranted(pattern, grantedOrigins) {
  if (!pattern) return false;
  if (!Array.isArray(grantedOrigins)) return true;
  for (var i = 0; i < grantedOrigins.length; i++) {
    var g = grantedOrigins[i];
    if (g === pattern || g === '<all_urls>' || g === 'https://*/*' || g === 'http://*/*') {
      if (g === 'https://*/*' && pattern.indexOf('https://') !== 0) continue;
      if (g === 'http://*/*' && pattern.indexOf('http://') !== 0) continue;
      return true;
    }
  }
  return false;
}

/* ------------------------------------------------------------------ *
 * Dynamic content scripts for opt-in custom sites
 * ------------------------------------------------------------------ */

function buildDesiredDynamicScripts(settings, grantedOrigins) {
  var customSites = (settings && settings.customSites) || {};
  var desired = {};
  Object.keys(customSites).forEach(function (siteId) {
    var pattern = D.siteOriginPattern(siteId, settings);
    if (!pattern || !originMatchesGranted(pattern, grantedOrigins)) return;
    var isoId = scriptIdFor(siteId, 'ISOLATED');
    var mainId = scriptIdFor(siteId, 'MAIN');
    desired[isoId] = {
      id: isoId,
      matches: [pattern],
      js: ISOLATED_FILES.slice(),
      runAt: 'document_start',
      world: 'ISOLATED',
      persistAcrossSessions: true
    };
    desired[mainId] = {
      id: mainId,
      matches: [pattern],
      js: MAIN_FILES.slice(),
      runAt: 'document_start',
      world: 'MAIN',
      persistAcrossSessions: true
    };
  });
  return desired;
}

function syncDynamicScripts(settings, callback) {
  var done = typeof callback === 'function' ? callback : function () {};
  if (!chrome.scripting || typeof chrome.scripting.getRegisteredContentScripts !== 'function') {
    done();
    return;
  }
  callChrome(chrome.permissions && chrome.permissions.getAll, chrome.permissions, [], function (perms) {
    var grantedOrigins = perms && Array.isArray(perms.origins) ? perms.origins : null;
    callChrome(chrome.scripting.getRegisteredContentScripts, chrome.scripting, [], function (existingList) {
      var existing = Array.isArray(existingList) ? existingList : [];
      var existingById = {};
      existing.forEach(function (item) {
        if (item && typeof item.id === 'string' && item.id.indexOf(DYNAMIC_PREFIX) === 0) {
          existingById[item.id] = item;
        }
      });

      var desired = buildDesiredDynamicScripts(settings, grantedOrigins);
      var toRemove = [];
      var toAdd = [];

      Object.keys(existingById).forEach(function (id) {
        if (!desired[id]) {
          toRemove.push(id);
        } else {
          var curMatches = (existingById[id].matches || []).join(',');
          var nextMatches = (desired[id].matches || []).join(',');
          if (curMatches !== nextMatches) {
            toRemove.push(id);
            toAdd.push(desired[id]);
          }
        }
      });

      Object.keys(desired).forEach(function (id) {
        if (!existingById[id] && toAdd.indexOf(desired[id]) === -1) {
          toAdd.push(desired[id]);
        }
      });

      function registerNext() {
        if (!toAdd.length || typeof chrome.scripting.registerContentScripts !== 'function') {
          done();
          return;
        }
        callChrome(chrome.scripting.registerContentScripts, chrome.scripting, [toAdd], function () {
          done();
        });
      }

      if (toRemove.length && typeof chrome.scripting.unregisterContentScripts === 'function') {
        callChrome(chrome.scripting.unregisterContentScripts, chrome.scripting, [{ ids: toRemove }], registerNext);
      } else {
        registerNext();
      }
    });
  });
}

function injectIntoTab(tabId, callback) {
  var done = typeof callback === 'function' ? callback : function () {};
  if (tabId == null || !chrome.scripting || typeof chrome.scripting.executeScript !== 'function') {
    done();
    return;
  }
  callChrome(
    chrome.scripting.executeScript,
    chrome.scripting,
    [{ target: { tabId: tabId }, files: ISOLATED_FILES }],
    function () {
      callChrome(
        chrome.scripting.executeScript,
        chrome.scripting,
        [{ target: { tabId: tabId }, world: 'MAIN', files: MAIN_FILES }],
        done
      );
    }
  );
}

function injectIntoMatchingTabs(originPattern, callback) {
  var done = typeof callback === 'function' ? callback : function () {};
  if (!originPattern || !chrome.scripting || typeof chrome.scripting.executeScript !== 'function') {
    done();
    return;
  }
  chrome.tabs.query({ url: originPattern }, function (tabs) {
    if (chrome.runtime && chrome.runtime.lastError) {
      done();
      return;
    }
    var list = Array.isArray(tabs) ? tabs.filter(function (t) { return t && t.id != null; }) : [];
    if (!list.length) {
      done();
      return;
    }
    var remaining = list.length;
    function stepDone() {
      remaining--;
      if (remaining <= 0) done();
    }
    list.forEach(function (tab) {
      injectIntoTab(tab.id, stepDone);
    });
  });
}

function teardownMatchingTabs(originPattern, callback) {
  var done = typeof callback === 'function' ? callback : function () {};
  if (!originPattern) {
    done();
    return;
  }
  chrome.tabs.query({ url: originPattern }, function (tabs) {
    if (chrome.runtime && chrome.runtime.lastError) {
      done();
      return;
    }
    var list = Array.isArray(tabs) ? tabs.filter(function (t) { return t && t.id != null; }) : [];
    if (!list.length) {
      done();
      return;
    }
    var remaining = list.length;
    function stepDone() {
      remaining--;
      if (remaining <= 0) done();
    }
    list.forEach(function (tab) {
      try {
        chrome.tabs.sendMessage(tab.id, { type: 'ghostblur:teardown' }, function () {
          void (chrome.runtime && chrome.runtime.lastError);
          stepDone();
        });
      } catch (e) {
        stepDone();
      }
    });
  });
}

function syncAndInjectSite(originPattern, callback) {
  D.getSettings(function (settings) {
    syncDynamicScripts(settings, function () {
      if (originPattern) injectIntoMatchingTabs(originPattern, callback);
      else if (typeof callback === 'function') callback();
    });
  });
}

function syncAndTeardownSite(originPattern, callback) {
  D.getSettings(function (settings) {
    syncDynamicScripts(settings, function () {
      if (originPattern) teardownMatchingTabs(originPattern, callback);
      else if (typeof callback === 'function') callback();
    });
  });
}

function sessionArea() {
  return chrome.storage && chrome.storage.session ? chrome.storage.session : null;
}

function savePendingEnable(candidate) {
  var area = sessionArea();
  if (!area || !candidate) return;
  try {
    var payload = {};
    payload[PENDING_ENABLE_KEY] = {
      id: candidate.id,
      origin: candidate.origin,
      pattern: candidate.pattern,
      ts: Date.now()
    };
    area.set(payload);
  } catch (e) {
    /* ignore */
  }
}

function clearPendingEnable() {
  var area = sessionArea();
  if (!area) return;
  try {
    area.remove(PENDING_ENABLE_KEY);
  } catch (e) {
    /* ignore */
  }
}

function consumePendingEnable(addedOrigins, callback) {
  var area = sessionArea();
  if (!area || !Array.isArray(addedOrigins) || !addedOrigins.length) {
    if (typeof callback === 'function') callback(null);
    return;
  }
  try {
    area.get(PENDING_ENABLE_KEY, function (res) {
      var pending = res && res[PENDING_ENABLE_KEY];
      if (!pending || (Date.now() - pending.ts) > PENDING_ENABLE_TTL_MS) {
        clearPendingEnable();
        if (typeof callback === 'function') callback(null);
        return;
      }
      if (addedOrigins.indexOf(pending.pattern) === -1 && addedOrigins.indexOf(pending.origin) === -1) {
        if (typeof callback === 'function') callback(null);
        return;
      }
      clearPendingEnable();
      D.updateSettings(function (s) {
        if (!s.customSites) s.customSites = {};
        if (!s.customSites[pending.id]) {
          s.customSites[pending.id] = {
            origin: pending.origin,
            enabled: true,
            strength: 0,
            extraSelectors: ''
          };
        }
        return s;
      }, function () {
        D.getSettings(function (latest) {
          syncDynamicScripts(latest, function () {
            injectIntoTab(pending.tabId, function () {
              injectIntoMatchingTabs(pending.pattern, function () {
                if (typeof callback === 'function') callback(pending);
              });
            });
          });
        });
      });
    });
  } catch (e) {
    if (typeof callback === 'function') callback(null);
  }
}

/* ------------------------------------------------------------------ *
 * Badge
 * ------------------------------------------------------------------ */

function refreshBadge() {
  D.getSettings(function (settings) {
    var state = !settings.enabled ? BADGE.off : settings.panic ? BADGE.panic : BADGE.on;
    GhostBlurI18N.setPref(settings.language);
    try {
      chrome.action.setBadgeText({ text: state.text });
      chrome.action.setBadgeBackgroundColor({ color: state.color });
      chrome.action.setTitle({
        title: !settings.enabled
          ? GhostBlurI18N.t('sw.titleDisabled')
          : settings.panic
            ? GhostBlurI18N.t('sw.titlePanic')
            : GhostBlurI18N.t('sw.titleActive')
      });
    } catch (e) {
      /* ignore */
    }
  });
}

/* Context menu titles follow the chosen UI language; rebuilt when it changes. */
function refreshMenus() {
  try {
    chrome.contextMenus.removeAll(function () {
      chrome.contextMenus.create({ id: 'gb-toggle-site', title: GhostBlurI18N.t('sw.menuSite'), contexts: ['page', 'action'] });
      chrome.contextMenus.create({ id: 'gb-toggle-global', title: GhostBlurI18N.t('sw.menuGlobal'), contexts: ['page', 'action'] });
      chrome.contextMenus.create({ id: 'gb-toggle-panic', title: GhostBlurI18N.t('sw.menuPanic'), contexts: ['page', 'action'] });
    });
  } catch (e) {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ *
 * Toggles shared by commands, menus and (indirectly) the popup
 * ------------------------------------------------------------------ */

function toggleGlobal() {
  D.updateSettings(function (s) {
    s.enabled = !s.enabled;
    if (!s.enabled) s.panic = false;
    return s;
  }, refreshBadge);
}

function togglePanic() {
  D.updateSettings(function (s) {
    s.panic = !s.panic;
    if (s.panic) s.enabled = true;
    return s;
  }, refreshBadge);
}

function withActiveTab(callback) {
  try {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      if (chrome.runtime.lastError) return;
      var tab = tabs && tabs[0];
      if (!tab || !tab.url) return;
      callback(tab, D.siteFromUrl(tab.url));
    });
  } catch (e) {
    /* ignore */
  }
}

function toggleSite() {
  withActiveTab(function (tab) {
    D.updateSettings(function (s) {
      var resolved = D.resolveSite(tab.url, s);
      if (!resolved || !resolved.id) return s;
      var site = resolved.id;
      if (resolved.isBuiltIn) {
        if (!s.sites) s.sites = {};
        var cfg = s.sites[site] || { enabled: true, strength: 0, extraSelectors: '' };
        cfg.enabled = cfg.enabled === false;
        s.sites[site] = cfg;
      } else {
        if (!s.customSites) s.customSites = {};
        var cCfg = s.customSites[site] || { origin: resolved.meta.origin, enabled: true, strength: 0, extraSelectors: '' };
        cCfg.enabled = cCfg.enabled === false;
        s.customSites[site] = cCfg;
      }
      return s;
    }, refreshBadge);
  });
}

/* ------------------------------------------------------------------ *
 * Runtime messages (popup / options -> SW script sync & teardown)
 * ------------------------------------------------------------------ */

try {
  chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
    if (!message || !message.type) return;
    if (message.type === 'ghostblur:sync-scripts') {
      syncAndInjectSite(message.originPattern || null, function () {
        try {
          if (typeof sendResponse === 'function') sendResponse({ ok: true });
        } catch (e) {
          /* ignore */
        }
      });
      return true;
    }
    if (message.type === 'ghostblur:teardown-site') {
      syncAndTeardownSite(message.originPattern || null, function () {
        try {
          if (typeof sendResponse === 'function') sendResponse({ ok: true });
        } catch (e) {
          /* ignore */
        }
      });
      return true;
    }
  });
} catch (e) {
  /* ignore */
}

/* ------------------------------------------------------------------ *
 * Optional permission lifecycle
 * ------------------------------------------------------------------ */

try {
  if (chrome.permissions && chrome.permissions.onAdded) {
    chrome.permissions.onAdded.addListener(function (perms) {
      var origins = (perms && perms.origins) || [];
      consumePendingEnable(origins, function (pending) {
        if (!pending) {
          D.getSettings(function (settings) {
            syncDynamicScripts(settings, function () {
              origins.forEach(function (origin) {
                injectIntoMatchingTabs(origin);
              });
            });
          });
        }
      });
    });
  }
} catch (e) {
  /* ignore */
}

try {
  if (chrome.permissions && chrome.permissions.onRemoved) {
    chrome.permissions.onRemoved.addListener(function () {
      D.getSettings(function (settings) {
        syncDynamicScripts(settings);
      });
    });
  }
} catch (e) {
  /* ignore */
}

/* ------------------------------------------------------------------ *
 * Lifecycle
 * ------------------------------------------------------------------ */

chrome.runtime.onInstalled.addListener(function (details) {
  D.getSettings(function (settings) {
    GhostBlurI18N.setPref(settings.language);
    if (details.reason === 'install') {
      D.setSettings(D.defaultSettings(), function (saved) {
        refreshBadge();
        syncDynamicScripts(saved);
      });
    } else {
      D.setSettings(settings, function (saved) {
        refreshBadge();
        syncDynamicScripts(saved);
      }); // normalizes after updates
    }
    refreshMenus();
  });
});

try {
  chrome.contextMenus.onClicked.addListener(function (info) {
    if (info.menuItemId === 'gb-toggle-site') toggleSite();
    else if (info.menuItemId === 'gb-toggle-global') toggleGlobal();
    else if (info.menuItemId === 'gb-toggle-panic') togglePanic();
  });
} catch (e) {
  /* ignore */
}

try {
  chrome.commands.onCommand.addListener(function (command) {
    if (command === 'toggle-global') toggleGlobal();
    else if (command === 'toggle-site') toggleSite();
    else if (command === 'toggle-panic') togglePanic();
  });
} catch (e) {
  /* ignore */
}

try {
  chrome.storage.onChanged.addListener(function (changes, area) {
    if ((area === 'sync' || area === 'local') && changes.settings) {
      var oldLang = changes.settings.oldValue && changes.settings.oldValue.language;
      var nextVal = changes.settings.newValue;
      var newLang = nextVal && nextVal.language;
      if (oldLang !== newLang) {
        GhostBlurI18N.setPref(newLang);
        refreshMenus();
      }
      refreshBadge();
      if (nextVal && nextVal.customSites) {
        syncDynamicScripts(D.normalize(nextVal));
      }
    }
  });
} catch (e) {
  /* ignore */
}

try {
  chrome.runtime.onStartup.addListener(function () {
    D.getSettings(function (settings) {
      GhostBlurI18N.setPref(settings.language);
      refreshBadge();
      refreshMenus();
      syncDynamicScripts(settings);
    });
  });
} catch (e) {
  /* ignore */
}

D.getSettings(function (settings) {
  refreshBadge();
  syncDynamicScripts(settings);
});
