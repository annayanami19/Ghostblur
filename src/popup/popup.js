/*
 * GhostBlur — popup logic.
 * Reads/writes the shared settings object; content scripts react via
 * chrome.storage.onChanged, so no message plumbing is needed for toggles.
 */
(function () {
  'use strict';

  var D = window.GhostBlurDefaults;
  var I = window.GhostBlurI18N;
  var settings = null;
  var siteMode = 'unsupported'; // 'builtin' | 'custom' | 'candidate' | 'unsupported'
  var currentSite = null;
  var currentIsBuiltIn = false;
  var currentTabUrl = null;
  var pendingCandidate = null;
  var currentPermissionGranted = true;
  var currentTabId = null;
  var activeTab = 'main';
  var saveTimer = null;

  /* Discord has its own target set (no direction toggles, plus the chat
     input). `custom` stays Options-only, like in the general list. */
  var POPUP_TARGETS_DISCORD = [
    'messagesIn',
    'media',
    'text',
    'names',
    'chatPreview',
    'avatars',
    'input',
    'badges',
    'timestamps',
    'quoted',
    'search'
  ];

  var PRESET_ORDER = ['light', 'standard', 'paranoid'];
  var PRESET_LABELS = { light: 'Light', standard: 'Standard', paranoid: 'Paranoid' };

  /* ---------------- helpers ---------------- */

  function $(id) {
    return document.getElementById(id);
  }

  function openOptions() {
    try {
      chrome.runtime.openOptionsPage();
      window.close();
    } catch (e) {
      /* ignore */
    }
  }

  function switchTab(name, moveFocus) {
    activeTab = name === 'behavior' ? 'behavior' : 'main';
    var tabs = [
      { key: 'main', btn: $('tab-main'), panel: $('panel-main') },
      { key: 'behavior', btn: $('tab-behavior'), panel: $('panel-behavior') }
    ];
    for (var i = 0; i < tabs.length; i++) {
      var selected = tabs[i].key === activeTab;
      if (tabs[i].btn) {
        tabs[i].btn.classList.toggle('is-active', selected);
        tabs[i].btn.setAttribute('aria-selected', selected ? 'true' : 'false');
        tabs[i].btn.setAttribute('tabindex', selected ? '0' : '-1');
        if (selected && moveFocus) tabs[i].btn.focus();
      }
      if (tabs[i].panel) {
        tabs[i].panel.hidden = !selected;
      }
    }
    var main = $('mainContent');
    if (main) main.scrollTop = 0;
  }

  function save(patch, immediate) {
    var apply = function () {
      D.updateSettings(function (s) {
        return D.merge(s, patch);
      }, function (next) {
        settings = next;
        render();
      });
    };
    if (immediate) {
      clearTimeout(saveTimer);
      apply();
      return;
    }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(apply, 120);
  }

  function makeSwitch(checked, onChange) {
    var label = document.createElement('label');
    label.className = 'gb-switch';
    var input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = !!checked;
    input.addEventListener('change', function () {
      onChange(input.checked);
    });
    var track = document.createElement('span');
    track.className = 'gb-track';
    label.appendChild(input);
    label.appendChild(track);
    return label;
  }

  function makeChip(labelText, hintText, checked, onChange) {
    var label = document.createElement('label');
    label.className = 'gb-chip';
    if (hintText) label.title = hintText;
    var input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = !!checked;
    input.addEventListener('change', function () {
      onChange(input.checked);
    });
    var span = document.createElement('span');
    span.textContent = labelText;
    label.appendChild(input);
    label.appendChild(span);
    return label;
  }

  function makeRow(title, hint, control) {
    var row = document.createElement('div');
    row.className = 'gb-row';
    if (hint) row.title = hint;
    var label = document.createElement('div');
    label.className = 'gb-row-label';
    var b = document.createElement('b');
    b.textContent = title;
    label.appendChild(b);
    row.appendChild(label);
    row.appendChild(control);
    return row;
  }

  function showOnboardError(text) {
    var statusEl = $('customOnboardStatus');
    if (!statusEl) return;
    statusEl.textContent = text || '';
    statusEl.hidden = !text;
  }

  function clearPendingSessionEnable() {
    try {
      if (chrome.storage && chrome.storage.session) {
        chrome.storage.session.remove('gbPendingEnable');
      }
    } catch (e) {
      /* ignore */
    }
  }

  function completeEnableCandidate(cand) {
    clearPendingSessionEnable();
    var patch = { customSites: {} };
    patch.customSites[cand.id] = {
      origin: cand.origin,
      enabled: true,
      strength: 0,
      extraSelectors: ''
    };
    save(patch, true);
    try {
      chrome.runtime.sendMessage({
        type: 'ghostblur:sync-scripts',
        siteId: cand.id,
        originPattern: cand.pattern
      }, function () {
        void (chrome.runtime && chrome.runtime.lastError);
      });
    } catch (e) {
      /* ignore */
    }
  }

  function requestEnableCandidate() {
    if (!pendingCandidate) return;
    var cand = pendingCandidate;
    showOnboardError('');

    // Store pending intent in session storage so if Chrome closes the popup
    // during the permission dialog, the service worker completes activation on grant.
    try {
      if (chrome.storage && chrome.storage.session) {
        var payload = {};
        payload.gbPendingEnable = {
          id: cand.id,
          origin: cand.origin,
          pattern: cand.pattern,
          tabId: currentTabId,
          ts: Date.now()
        };
        chrome.storage.session.set(payload);
      }
    } catch (e) {
      /* ignore */
    }

    if (!chrome.permissions || typeof chrome.permissions.request !== 'function') {
      completeEnableCandidate(cand);
      return;
    }
    try {
      chrome.permissions.request({ origins: [cand.pattern] }, function (granted) {
        if (chrome.runtime && chrome.runtime.lastError) {
          clearPendingSessionEnable();
          showOnboardError(I.t('popup.customPermissionDenied', { site: cand.id }));
          return;
        }
        if (!granted) {
          clearPendingSessionEnable();
          showOnboardError(I.t('popup.customPermissionDenied', { site: cand.id }));
          return;
        }
        completeEnableCandidate(cand);
      });
    } catch (e) {
      clearPendingSessionEnable();
      showOnboardError(I.t('popup.customPermissionDenied', { site: cand.id }));
    }
  }

  function regrantCustomPermission() {
    if (siteMode !== 'custom' || !currentSite) return;
    var pattern = D.siteOriginPattern(currentSite, settings);
    if (!pattern || !chrome.permissions || typeof chrome.permissions.request !== 'function') return;
    try {
      chrome.permissions.request({ origins: [pattern] }, function (granted) {
        if (granted) {
          currentPermissionGranted = true;
          try {
            chrome.runtime.sendMessage({
              type: 'ghostblur:sync-scripts',
              siteId: currentSite,
              originPattern: pattern
            }, function () {
              void (chrome.runtime && chrome.runtime.lastError);
            });
          } catch (e) {
            /* ignore */
          }
          render();
        }
      });
    } catch (e) {
      /* ignore */
    }
  }

  function removeCustomSelectorAt(index) {
    if (siteMode !== 'custom' || !currentSite) return;
    var targetSite = currentSite;
    D.updateSettings(function (s) {
      if (!s.customSites || !s.customSites[targetSite]) return s;
      var raw = String(s.customSites[targetSite].extraSelectors || '');
      var parsed = typeof D.parseSelectorLines === 'function'
        ? D.parseSelectorLines(raw)
        : {
            entries: raw.split('\n').map(function (l) { return l.trim(); }).filter(Boolean).map(function (l, i) {
              return { line: i + 1, selector: l, formatted: l, urlPattern: '' };
            })
          };
      if (index < 0 || index >= parsed.entries.length) return s;
      var targetLineNum = parsed.entries[index].line;
      var rawLines = raw.split('\n');
      if (targetLineNum >= 1 && targetLineNum <= rawLines.length) {
        rawLines.splice(targetLineNum - 1, 1);
        s.customSites[targetSite].extraSelectors = rawLines
          .map(function (l) { return l.trim(); })
          .filter(Boolean)
          .join('\n');
      }
      return s;
    }, function (next) {
      settings = next;
      render();
    });
  }

  function applyUnsupportedState() {
    var isCandidate = siteMode === 'candidate';
    var isUnsupported = siteMode === 'unsupported';
    var isCustom = siteMode === 'custom';
    var isRegistered = siteMode === 'builtin' || isCustom;
    var disabled = !isRegistered;

    var alertEl = $('unsupportedAlert');
    if (alertEl) alertEl.hidden = !isUnsupported;

    var onboardEl = $('customOnboard');
    if (onboardEl) onboardEl.hidden = !isCandidate;

    var tabsWrap = $('tabsWrap');
    if (tabsWrap) {
      tabsWrap.hidden = isCandidate;
      tabsWrap.classList.toggle('gb-disabled', disabled);
    }

    var mainEl = $('mainContent');
    if (mainEl) mainEl.classList.toggle('gb-disabled', disabled);

    var sheetEl = mainEl ? mainEl.querySelector('.gb-sheet') : null;
    if (sheetEl) sheetEl.hidden = isCandidate;

    var targetsSec = $('targetsSection');
    if (targetsSec) targetsSec.hidden = isCustom;

    var customSec = $('customSelectorsSection');
    if (customSec) customSec.hidden = !isCustom;

    var quickToggles = $('quickToggles');
    if (quickToggles) quickToggles.classList.toggle('single', isUnsupported);

    var actionBar = $('actionBar');
    if (actionBar) actionBar.classList.toggle('two-actions', isUnsupported);

    $('enabled').disabled = disabled;
    $('siteEnabled').disabled = disabled;
    $('panicBtn').disabled = disabled;
    $('revealAllBtn').disabled = disabled;
    $('strength').disabled = disabled;
    $('presetBtn').disabled = disabled;
    $('resetBtn').disabled = disabled;
    // Keep language switch and both Settings buttons active on unregistered or
    // unsupported pages so the user can always open Options or switch language.
    $('langSelect').disabled = isUnsupported;

    var pickBtn = $('pickElementBtn');
    if (pickBtn) {
      pickBtn.hidden = !isRegistered;
      pickBtn.disabled = disabled;
    }

    var inputs = document.querySelectorAll('#targets input, #behaviors input');
    for (var i = 0; i < inputs.length; i++) {
      inputs[i].disabled = disabled;
    }
  }

  function renderCustomSelectors() {
    var cfg = D.siteConfig(settings, currentSite) || {};
    var raw = cfg.extraSelectors || '';
    var entries = typeof D.parseSelectorLines === 'function'
      ? D.parseSelectorLines(raw).entries
      : (typeof D.validateSelectorLines === 'function'
          ? D.validateSelectorLines(raw).valid.map(function (sel, idx) {
              return { line: idx + 1, selector: sel, formatted: sel, urlPattern: '' };
            })
          : []);

    var titleEl = $('customSelectorsTitle');
    if (titleEl) {
      titleEl.textContent = I.t('popup.customSelectorsTitle', { site: currentSite });
    }
    var countEl = $('customSelectorsCount');
    if (countEl) {
      countEl.textContent = I.t('popup.customSelectorCount', { count: entries.length });
    }

    var permBanner = $('customPermissionBanner');
    var permText = $('customPermissionText');
    if (permBanner) {
      permBanner.hidden = currentPermissionGranted;
      if (permText && !currentPermissionGranted) {
        permText.textContent = I.t('popup.customPermissionRevoked');
      }
    }

    var emptyHint = $('customEmptyHint');
    var emptyText = $('customEmptyHintText');
    var siteActive = !!(settings.enabled && cfg.enabled !== false);
    if (emptyHint) {
      emptyHint.hidden = !(siteActive && entries.length === 0);
      if (emptyText) emptyText.textContent = I.t('popup.customSelectorsEmptyHint');
    }

    var pickBtn = $('pickElementBtn');
    if (pickBtn) {
      pickBtn.classList.toggle('primary', siteActive && entries.length === 0);
    }

    var chipsWrap = $('customSelectorChips');
    if (!chipsWrap) return;
    chipsWrap.textContent = '';
    entries.forEach(function (entry, idx) {
      var chip = document.createElement('span');
      chip.className = 'gb-sel-chip';
      if (entry.urlPattern) {
        var urlTag = document.createElement('span');
        urlTag.className = 'gb-sel-url';
        urlTag.textContent = entry.urlPattern;
        urlTag.title = entry.formatted;
        chip.appendChild(urlTag);
      }
      var code = document.createElement('code');
      code.textContent = entry.selector;
      code.title = entry.formatted;
      var rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'gb-sel-rm';
      rm.textContent = '×';
      rm.setAttribute('data-remove-selector', String(idx));
      rm.setAttribute('aria-label', I.t('popup.customRemoveSelector'));
      rm.setAttribute('title', I.t('popup.customRemoveSelector'));
      rm.addEventListener('click', function () {
        removeCustomSelectorAt(idx);
      });
      chip.appendChild(code);
      chip.appendChild(rm);
      chipsWrap.appendChild(chip);
    });
  }

  /* ---------------- render ---------------- */

  function originListCoversPattern(grantedOrigins, pattern) {
    if (!pattern || !Array.isArray(grantedOrigins)) return false;
    var scheme = pattern.indexOf('http://') === 0 ? 'http://' : (pattern.indexOf('https://') === 0 ? 'https://' : '');
    for (var i = 0; i < grantedOrigins.length; i++) {
      var g = grantedOrigins[i];
      if (g === pattern || g === '<all_urls>') return true;
      if (scheme && g === scheme + '*/*') return true;
    }
    return false;
  }

  function pingActiveTabScript(tabId, cb) {
    if (tabId == null || !chrome.tabs || typeof chrome.tabs.sendMessage !== 'function') {
      cb(false);
      return;
    }
    try {
      chrome.tabs.sendMessage(tabId, { type: 'ghostblur:ping' }, function (resp) {
        if (chrome.runtime && chrome.runtime.lastError) {
          cb(false);
          return;
        }
        cb(!!(resp && resp.ok));
      });
    } catch (e) {
      cb(false);
    }
  }

  function checkCustomSitePermission(siteId, pat, tabId, cb) {
    if (!pat || !chrome.permissions) {
      cb(true);
      return;
    }
    function fallbackPingOrResult(persistentGranted) {
      if (persistentGranted) {
        cb(true);
        return;
      }
      // If GhostBlur's content script is already running on this tab (e.g.
      // activeTab / Chrome "On click" site access), blur works normally —
      // do not flash a false "Permission revoked in Chrome" banner.
      pingActiveTabScript(tabId, function (alive) {
        cb(!!alive);
      });
    }
    try {
      if (typeof chrome.permissions.getAll === 'function') {
        chrome.permissions.getAll(function (perms) {
          if (chrome.runtime && chrome.runtime.lastError) {
            cb(true);
            return;
          }
          var origins = perms && Array.isArray(perms.origins) ? perms.origins : [];
          fallbackPingOrResult(originListCoversPattern(origins, pat));
        });
        return;
      }
      if (typeof chrome.permissions.contains === 'function') {
        chrome.permissions.contains({ origins: [pat] }, function (has) {
          if (chrome.runtime && chrome.runtime.lastError) {
            cb(true);
            return;
          }
          fallbackPingOrResult(has !== false);
        });
        return;
      }
    } catch (e) {
      cb(true);
      return;
    }
    cb(true);
  }

  function render() {
    if (!settings) return;
    $('langSelect').value = I.getPref();

    var resolved = currentTabUrl && typeof D.resolveSite === 'function'
      ? D.resolveSite(currentTabUrl, settings)
      : { id: null, isBuiltIn: false, meta: null, candidate: null };

    if (resolved.isBuiltIn && resolved.id) {
      siteMode = 'builtin';
      currentSite = resolved.id;
      currentIsBuiltIn = true;
      pendingCandidate = null;
      currentPermissionGranted = true;
    } else if (!resolved.isBuiltIn && resolved.id) {
      siteMode = 'custom';
      currentSite = resolved.id;
      currentIsBuiltIn = false;
      pendingCandidate = null;
      var pat = D.siteOriginPattern ? D.siteOriginPattern(currentSite, settings) : null;
      var checkSite = currentSite;
      var checkTabId = currentTabId;
      currentPermissionGranted = true;
      checkCustomSitePermission(checkSite, pat, checkTabId, function (granted) {
        if (siteMode !== 'custom' || currentSite !== checkSite) return;
        if (granted !== currentPermissionGranted) {
          currentPermissionGranted = granted;
          renderCustomSelectors();
        }
      });
    } else if (resolved.candidate) {
      siteMode = 'candidate';
      currentSite = null;
      currentIsBuiltIn = false;
      pendingCandidate = resolved.candidate;
      currentPermissionGranted = false;
    } else {
      siteMode = 'unsupported';
      currentSite = null;
      currentIsBuiltIn = false;
      pendingCandidate = null;
      currentPermissionGranted = false;
    }

    $('enabled').checked = settings.enabled;
    $('panicBtn').classList.toggle('active-danger', settings.panic);
    var panicLabel = settings.panic ? I.t('popup.panicOn') : I.t('popup.panic');
    $('panicBtn').textContent = panicLabel;
    $('panicBtn').title = panicLabel;

    var effStrength = currentSite ? D.effectiveStrength(settings, currentSite) : settings.blurStrength;
    $('strength').value = effStrength;
    $('strengthValue').textContent = effStrength + ' px'
      + (siteMode === 'custom' && resolved.meta && resolved.meta.strength > 0 ? ' *' : '');

    var siteCfg = currentSite ? D.siteConfig(settings, currentSite) : null;
    $('siteRow').hidden = !currentSite;
    if (currentSite) {
      var siteDisplayName = currentIsBuiltIn ? D.SITES[currentSite].label : currentSite;
      $('siteToggleLabel').textContent = I.t('popup.blurOnSite', { site: siteDisplayName });
      $('siteEnabled').checked = !siteCfg || siteCfg.enabled !== false;
    }

    if (siteMode === 'candidate' && pendingCandidate) {
      var host = pendingCandidate.host;
      $('siteLabel').textContent = host;
      var obTitle = $('customOnboardTitle');
      var obDesc = $('customOnboardDesc');
      var obBtn = $('enableCustomSiteBtn');
      var obNote = $('customPermissionNote');
      if (obTitle) obTitle.textContent = I.t('popup.customEnableTitle', { site: host });
      if (obDesc) obDesc.textContent = I.t('popup.customEnableDesc', { site: host });
      if (obBtn) obBtn.textContent = I.t('popup.customEnableBtn', { site: host });
      if (obNote) obNote.textContent = I.t('popup.customPermissionNote', { site: host });
    } else {
      var label = currentSite
        ? (currentIsBuiltIn ? D.SITES[currentSite].label : currentSite)
        : I.t('popup.siteUnsupported');
      $('siteLabel').textContent = label;
    }

    var pill = $('statusPill');
    if (siteMode === 'unsupported') {
      pill.textContent = I.t('status.unsupported');
      pill.className = 'gb-pill off';
    } else if (siteMode === 'candidate') {
      pill.textContent = I.t('status.unregistered');
      pill.className = 'gb-pill off';
    } else if (!settings.enabled) {
      pill.textContent = I.t('status.off');
      pill.className = 'gb-pill off';
    } else if (settings.panic) {
      pill.textContent = I.t('status.panic');
      pill.className = 'gb-pill danger';
    } else if (siteCfg && siteCfg.enabled === false) {
      pill.textContent = I.t('status.siteOff');
      pill.className = 'gb-pill off';
    } else {
      pill.textContent = I.t('status.active');
      pill.className = 'gb-pill';
    }

    renderTargets();
    renderBehaviors();
    applyUnsupportedState();
  }

  function renderTargets() {
    var wrap = $('targets');
    if (siteMode === 'custom') {
      wrap.textContent = '';
      renderCustomSelectors();
      return;
    }
    var isDiscord = currentSite === 'discord';
    var list = isDiscord ? POPUP_TARGETS_DISCORD : D.TARGET_KEYS;
    var map = isDiscord ? settings.targetsDiscord : settings.targets;

    var titleEl = $('targetsTitle');
    if (titleEl) {
      titleEl.textContent = isDiscord
        ? I.t('popup.whatToBlurSite', { site: D.SITES.discord.label })
        : I.t('popup.whatToBlur');
    }

    wrap.textContent = '';
    list.forEach(function (key) {
      var prefix = isDiscord ? 'targetD.' : 'target.';
      var hintPrefix = isDiscord ? 'hintD.' : 'hint.';
      var chip = makeChip(
        I.t(prefix + key),
        I.t(hintPrefix + key) || '',
        map[key],
        function (value) {
          var patch = {};
          patch[isDiscord ? 'targetsDiscord' : 'targets'] = {};
          patch[isDiscord ? 'targetsDiscord' : 'targets'][key] = value;
          save(patch, true);
        }
      );
      wrap.appendChild(chip);
    });
  }

  function broadcastPanelSync() {
    if (currentTabId == null || !currentSite) return;
    try {
      chrome.tabs.sendMessage(currentTabId, { type: 'ghostblur:sync-panel' }, function () {
        void chrome.runtime.lastError;
      });
    } catch (e) {
      /* ignore */
    }
  }

  function renderBehaviors() {
    var wrap = $('behaviors');
    wrap.textContent = '';
    var isCustom = siteMode === 'custom';
    var draggableRow = null;
    D.BEHAVIOR_KEYS.forEach(function (key) {
      var control = makeSwitch(settings.behavior[key], function (value) {
        var patch = { behavior: {} };
        patch.behavior[key] = value;
        if (key === 'pickerPanel' && draggableRow) {
          draggableRow.hidden = !value;
        }
        save(patch, true);
        if (key === 'pickerPanel' || key === 'pickerPanelDraggable') {
          broadcastPanelSync();
        }
      });
      var hint = I.t('behaviorHint.' + key);
      if (hint === 'behaviorHint.' + key) hint = '';
      var row = makeRow(I.t('behavior.' + key), hint, control);
      if (isCustom && key === 'redactNotifications') {
        row.hidden = true;
      }
      if (key === 'pickerPanelDraggable') {
        row.classList.add('gb-subrow');
        row.hidden = !(settings.behavior && settings.behavior.pickerPanel);
        draggableRow = row;
      }
      wrap.appendChild(row);
    });
  }

  /* ---------------- events ---------------- */

  var tabMainBtn = $('tab-main');
  var tabBehaviorBtn = $('tab-behavior');
  var tabButtons = [tabMainBtn, tabBehaviorBtn];

  if (tabMainBtn) {
    tabMainBtn.addEventListener('click', function () {
      switchTab('main', false);
    });
  }
  if (tabBehaviorBtn) {
    tabBehaviorBtn.addEventListener('click', function () {
      switchTab('behavior', false);
    });
  }

  var tabListEl = document.querySelector('.gb-tabs');
  if (tabListEl) {
    tabListEl.addEventListener('keydown', function (e) {
      var idx = tabButtons.indexOf(e.target);
      if (idx === -1) return;
      var nextIdx = idx;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabButtons.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabButtons.length) % tabButtons.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = tabButtons.length - 1;
      else return;
      e.preventDefault();
      switchTab(nextIdx === 1 ? 'behavior' : 'main', true);
    });
  }

  $('enabled').addEventListener('change', function () {
    save({ enabled: this.checked, panic: false }, true);
  });

  $('siteEnabled').addEventListener('change', function () {
    if (!currentSite) return;
    var patch = currentIsBuiltIn ? { sites: {} } : { customSites: {} };
    patch[currentIsBuiltIn ? 'sites' : 'customSites'][currentSite] = { enabled: this.checked };
    save(patch, true);
  });

  $('panicBtn').addEventListener('click', function () {
    save({ panic: !settings.panic, enabled: true }, true);
  });

  $('strength').addEventListener('input', function () {
    $('strengthValue').textContent = this.value + ' px';
    save({ blurStrength: parseInt(this.value, 10) || 10 });
  });

  $('revealAllBtn').addEventListener('click', function () {
    if (currentTabId == null) return;
    try {
      chrome.tabs.sendMessage(currentTabId, { type: 'ghostblur:rehide' }, function () {
        void chrome.runtime.lastError; // no content script on this tab — fine
      });
    } catch (e) {
      /* ignore */
    }
  });

  $('pickElementBtn').addEventListener('click', function () {
    if (currentTabId == null || !currentSite) return;
    try {
      chrome.tabs.sendMessage(currentTabId, { type: 'ghostblur:pick' }, function () {
        void chrome.runtime.lastError;
        window.close();
      });
    } catch (e) {
      window.close();
    }
  });

  $('presetBtn').addEventListener('click', function () {
    var current = detectPreset();
    var next = PRESET_ORDER[(PRESET_ORDER.indexOf(current) + 1) % PRESET_ORDER.length];
    var preset = D.PRESETS[next];
    var payload = {
      blurStrength: preset.blurStrength,
      targets: preset.targets,
      behavior: preset.behavior
    };
    // Presets cover both target groups so switching leaves Discord consistent.
    if (preset.targetsDiscord) payload.targetsDiscord = preset.targetsDiscord;
    save(JSON.parse(JSON.stringify(payload)), true);
    $('presetBtn').textContent = I.t('popup.preset', { name: PRESET_LABELS[next] });
  });

  var enableCustomBtn = $('enableCustomSiteBtn');
  if (enableCustomBtn) {
    enableCustomBtn.addEventListener('click', requestEnableCandidate);
  }
  var regrantBtn = $('regrantPermissionBtn');
  if (regrantBtn) {
    regrantBtn.addEventListener('click', regrantCustomPermission);
  }

  var headerOptionsBtn = $('headerOptionsBtn');
  if (headerOptionsBtn) {
    headerOptionsBtn.addEventListener('click', openOptions);
  }
  $('optionsBtn').addEventListener('click', openOptions);

  $('resetBtn').addEventListener('click', function () {
    if (!window.confirm(I.t('confirm.reset'))) return;
    var defaults = D.defaultSettings();
    D.setSettings(defaults, function (next) {
      settings = next;
      $('presetBtn').textContent = I.t('popup.cyclePreset');
      render();
    });
    // Also tear down any custom-site scripts & remove optional permissions.
    try {
      if (chrome.permissions && typeof chrome.permissions.getAll === 'function' && typeof chrome.permissions.remove === 'function') {
        chrome.permissions.getAll(function (perms) {
          var builtIn = Object.keys(D.SITES).map(function (k) { return 'https://' + D.SITES[k].host + '/*'; });
          var removable = (perms && Array.isArray(perms.origins) ? perms.origins : []).filter(function (o) {
            return builtIn.indexOf(o) === -1;
          });
          if (removable.length) {
            chrome.permissions.remove({ origins: removable }, function () {
              void (chrome.runtime && chrome.runtime.lastError);
            });
          }
        });
      }
    } catch (e) {
      /* ignore */
    }
  });

  function detectPreset() {
    var match = 'standard';
    PRESET_ORDER.forEach(function (name) {
      var p = D.PRESETS[name];
      if (
        p.blurStrength === settings.blurStrength &&
        sameTargets(p.targets, settings.targets, D.TARGET_KEYS) &&
        (!p.targetsDiscord || sameTargets(p.targetsDiscord, settings.targetsDiscord, D.TARGET_KEYS_DISCORD))
      ) {
        match = name;
      }
    });
    return match;
  }

  function sameTargets(a, b, keys) {
    return keys.every(function (k) {
      return !!a[k] === !!b[k];
    });
  }

  /* ---------------- language switch ---------------- */

  $('langSelect').addEventListener('change', function () {
    I.setPref(this.value);
    I.apply(document);
    render();
    save({ language: this.value }, true);
  });

  /* ---------------- boot ---------------- */

  switchTab(activeTab, false);

  try {
    if (chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if ((area === 'sync' || area === 'local') && changes.settings && changes.settings.newValue) {
          settings = D.normalize(changes.settings.newValue);
          I.setPref(settings.language);
          I.apply(document);
          render();
        }
      });
    }
  } catch (e) {
    /* ignore */
  }

  D.getSettings(function (stored) {
    settings = stored;
    I.setPref(settings.language);
    I.apply(document);
    try {
      chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
        if (chrome.runtime && chrome.runtime.lastError) {
          render();
          return;
        }
        var tab = tabs && tabs[0];
        if (tab) {
          currentTabId = tab.id;
          currentTabUrl = tab.url || tab.pendingUrl || null;
        }
        render();
      });
    } catch (e) {
      render();
    }
  });
})();
