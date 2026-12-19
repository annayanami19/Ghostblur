/*
 * GhostBlur — options page logic.
 * Plain classic script; settings are shared with the popup via defaults.js.
 */
(function () {
  'use strict';

  var D = window.GhostBlurDefaults;
  var I = window.GhostBlurI18N;
  var settings = null;
  var saveTimer = null;
  var statusTimer = null;
  var customFormTimer = null;
  var customPermissions = {}; // { [siteId]: boolean }
  var customPermsLoaded = false;
  var customOriginMissing = {}; // { [siteId]: boolean } — shows compact Regrant button in card header
  var expandedCustomSites = {}; // { [siteId]: boolean } — custom cards default collapsed
  var selectorSelections = {}; // { [scope]: { [lineNum]: true } }
  var selectorDrafts = {}; // { [scope]: string } — preserves unsaved add-input text across re-renders

  function $(id) {
    return document.getElementById(id);
  }

  function flash(message) {
    var el = $('dataStatus');
    if (!el) return;
    el.textContent = message;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(function () {
      el.textContent = '';
    }, 4000);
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
    clearTimeout(saveTimer);
    if (immediate) apply();
    else saveTimer = setTimeout(apply, 150);
  }

  /* ---------------- factories ---------------- */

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

  function makeRow(title, hint, control) {
    var row = document.createElement('div');
    row.className = 'gb-row';
    var label = document.createElement('div');
    label.className = 'gb-row-label';
    var b = document.createElement('b');
    b.textContent = title;
    label.appendChild(b);
    if (hint) {
      var small = document.createElement('small');
      small.textContent = hint;
      label.appendChild(small);
    }
    row.appendChild(label);
    if (control) row.appendChild(control);
    return row;
  }

  /* ---------------- render ---------------- */

  function render() {
    if (!settings) return;
    $('langSelect').value = I.getPref();

    $('enabled').checked = settings.enabled;
    $('strength').value = settings.blurStrength;
    $('strengthValue').textContent = settings.blurStrength + ' px';
    $('titleText').value = settings.privacy.titleText || '';

    var pill = $('statusPill');
    if (!settings.enabled) {
      pill.textContent = I.t('status.off');
      pill.className = 'gb-pill off';
    } else if (settings.panic) {
      pill.textContent = I.t('status.panic');
      pill.className = 'gb-pill danger';
    } else {
      pill.textContent = I.t('status.active');
      pill.className = 'gb-pill';
    }

    renderTargets();
    renderTargetsDiscord();
    renderBehaviors();
    renderSites();
    renderCustomSites();
    renderPreview();
  }

  function renderTargets() {
    var wrap = $('targets');
    wrap.textContent = '';
    D.TARGET_KEYS.forEach(function (key) {
      var control = makeSwitch(settings.targets[key], function (value) {
        var patch = { targets: {} };
        patch.targets[key] = value;
        save(patch, true);
      });
      wrap.appendChild(makeRow(I.t('target.' + key), I.t('hint.' + key) || '', control));
    });
    var allOn = D.TARGET_KEYS.every(function (k) {
      return !!settings.targets[k];
    });
    $('allOnBtn').textContent = allOn ? I.t('options.allOff') : I.t('options.allOn');
  }

  /* Discord grid — its own target registry (TARGET_KEYS_DISCORD) writing to
     settings.targetsDiscord; labels come from the targetD./hintD. catalogs. */
  function renderTargetsDiscord() {
    var wrap = $('targetsDiscord');
    if (!wrap) return;
    wrap.textContent = '';
    D.TARGET_KEYS_DISCORD.forEach(function (key) {
      var control = makeSwitch(settings.targetsDiscord[key], function (value) {
        var patch = { targetsDiscord: {} };
        patch.targetsDiscord[key] = value;
        save(patch, true);
      });
      wrap.appendChild(makeRow(I.t('targetD.' + key), I.t('hintD.' + key) || '', control));
    });
    var allOn = D.TARGET_KEYS_DISCORD.every(function (k) {
      return !!settings.targetsDiscord[k];
    });
    $('discordAllOnBtn').textContent = allOn ? I.t('options.allOff') : I.t('options.allOn');
  }

  function broadcastPanelSync() {
    try {
      if (!chrome.tabs || !chrome.tabs.query || !chrome.tabs.sendMessage) return;
      chrome.tabs.query({}, function (tabs) {
        if (chrome.runtime && chrome.runtime.lastError) return;
        (tabs || []).forEach(function (tab) {
          if (tab && tab.id != null && tab.url) {
            var resolved = typeof D.resolveSite === 'function'
              ? D.resolveSite(tab.url, settings)
              : { id: D.siteFromUrl(tab.url) };
            if (resolved && resolved.id) {
              chrome.tabs.sendMessage(tab.id, { type: 'ghostblur:sync-panel' }, function () {
                void (chrome.runtime && chrome.runtime.lastError);
              });
            }
          }
        });
      });
    } catch (e) {
      /* ignore */
    }
  }

  function renderBehaviors() {
    var wrap = $('behaviors');
    wrap.textContent = '';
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
      var row = makeRow(I.t('behavior.' + key), behaviorHint(key), control);
      if (key === 'pickerPanelDraggable') {
        row.classList.add('gb-subrow');
        row.hidden = !(settings.behavior && settings.behavior.pickerPanel);
        draggableRow = row;
      }
      wrap.appendChild(row);
    });
  }

  function behaviorHint(key) {
    var text = I.t('behaviorHint.' + key);
    return text === 'behaviorHint.' + key ? '' : text;
  }

  /* ---------------- interactive custom selector list ---------------- */

  function parseAllNonBlankLines(raw) {
    var lines = typeof raw === 'string' ? raw.split('\n') : [];
    var items = [];
    for (var i = 0; i < lines.length; i++) {
      var trimmed = lines[i].trim();
      if (!trimmed) continue;
      var parsed = typeof D.parseSelectorLine === 'function'
        ? D.parseSelectorLine(trimmed)
        : { raw: trimmed, urlPattern: '', selector: trimmed, formatted: trimmed, valid: true };
      items.push({
        line: i + 1,
        raw: trimmed,
        urlPattern: parsed.urlPattern || '',
        selector: parsed.selector || trimmed,
        formatted: parsed.formatted || trimmed,
        valid: parsed.valid !== false
      });
    }
    return items;
  }

  function removeLineNumbersFromText(raw, lineSet) {
    var lines = typeof raw === 'string' ? raw.split('\n') : [];
    var kept = [];
    for (var i = 0; i < lines.length; i++) {
      if (lineSet[i + 1]) continue;
      var trimmed = lines[i].trim();
      if (trimmed) kept.push(trimmed);
    }
    return kept.join('\n');
  }

  function makeChevronSvg() {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    var poly = document.createElementNS(ns, 'polyline');
    poly.setAttribute('points', '6 9 12 15 18 9');
    svg.appendChild(poly);
    return svg;
  }

  function renderSelectorList(mountEl, opts) {
    if (!mountEl) return;
    var scope = opts.scope;
    var siteId = opts.siteId;
    var raw = typeof opts.raw === 'string' ? opts.raw : '';
    var items = parseAllNonBlankLines(raw);
    var maxLen = D.MAX_EXTRA_SELECTORS || 4000;

    // Prune stale line selections so indices never point past the end.
    var selMap = selectorSelections[scope] || (selectorSelections[scope] = {});
    var validLineSet = {};
    for (var i = 0; i < items.length; i++) validLineSet[items[i].line] = true;
    Object.keys(selMap).forEach(function (k) {
      if (!validLineSet[k] || !selMap[k]) delete selMap[k];
    });

    function checkedLineNumbers() {
      return Object.keys(selMap).filter(function (k) { return !!selMap[k]; }).map(function (n) { return parseInt(n, 10); });
    }

    // Preserve active add-input focus & caret if already mounted.
    var existingInput = mountEl.querySelector('[data-sel-add-input]');
    var wasFocused = existingInput && document.activeElement === existingInput;
    var caretStart = wasFocused ? existingInput.selectionStart : null;
    var caretEnd = wasFocused ? existingInput.selectionEnd : null;

    mountEl.textContent = '';
    var wrap = document.createElement('div');
    wrap.className = 'gb-sel-list-wrap';
    if (siteId) wrap.setAttribute('data-custom-selectors', siteId);

    // 1) Bulk select & delete toolbar
    var toolbar = document.createElement('div');
    toolbar.className = 'gb-sel-toolbar';

    var checkAllLabel = document.createElement('label');
    checkAllLabel.className = 'gb-sel-checkall';
    var checkAllCb = document.createElement('input');
    checkAllCb.type = 'checkbox';
    checkAllCb.setAttribute('data-sel-select-all', siteId);
    checkAllCb.disabled = items.length === 0;
    var checkAllText = document.createElement('span');
    checkAllText.textContent = I.t('options.selectorSelectAll');
    checkAllLabel.appendChild(checkAllCb);
    checkAllLabel.appendChild(checkAllText);

    var toolbarRight = document.createElement('div');
    toolbarRight.className = 'gb-sel-toolbar-right';

    var countSpan = document.createElement('span');
    countSpan.className = 'gb-sel-selcount';

    var deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'gb-btn small danger';
    deleteBtn.setAttribute('data-sel-delete-selected', siteId);

    function syncSelectionUi() {
      var checkedCount = checkedLineNumbers().length;
      var total = items.length;
      checkAllCb.checked = total > 0 && checkedCount === total;
      checkAllCb.indeterminate = checkedCount > 0 && checkedCount < total;
      countSpan.textContent = I.t('options.selectorSelectedCount', { selected: checkedCount, total: total });
      deleteBtn.textContent = I.t('options.selectorDeleteSelected', { count: checkedCount });
      deleteBtn.disabled = checkedCount === 0;
      var rows = wrap.querySelectorAll('.gb-sel-row');
      for (var r = 0; r < rows.length; r++) {
        var ln = parseInt(rows[r].getAttribute('data-sel-row-line'), 10);
        var checked = !!selMap[ln];
        rows[r].classList.toggle('is-selected', checked);
        var cb = rows[r].querySelector('.gb-sel-cb');
        if (cb) cb.checked = checked;
      }
    }

    checkAllCb.addEventListener('change', function () {
      var check = checkAllCb.checked;
      for (var j = 0; j < items.length; j++) {
        if (check) selMap[items[j].line] = true;
        else delete selMap[items[j].line];
      }
      syncSelectionUi();
    });

    deleteBtn.addEventListener('click', function () {
      var nums = checkedLineNumbers();
      if (!nums.length) return;
      var lineSet = {};
      for (var j = 0; j < nums.length; j++) lineSet[nums[j]] = true;
      var nextText = removeLineNumbersFromText(raw, lineSet);
      selectorSelections[scope] = {};
      opts.onSaveText(nextText, 'ok', I.t('options.selectorDeleted', { count: nums.length }));
    });

    toolbarRight.appendChild(countSpan);
    toolbarRight.appendChild(deleteBtn);
    toolbar.appendChild(checkAllLabel);
    toolbar.appendChild(toolbarRight);
    wrap.appendChild(toolbar);

    // 2) Selector rows list
    var listDiv = document.createElement('div');
    listDiv.className = 'gb-sel-list';
    if (!items.length) {
      var emptyEl = document.createElement('p');
      emptyEl.className = 'gb-sel-empty';
      emptyEl.textContent = I.t('options.selectorEmpty');
      listDiv.appendChild(emptyEl);
    } else {
      items.forEach(function (item) {
        var row = document.createElement('div');
        row.className = 'gb-sel-row' + (item.valid ? '' : ' is-invalid');
        row.setAttribute('data-sel-row-line', String(item.line));

        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'gb-sel-cb';
        cb.checked = !!selMap[item.line];
        cb.setAttribute('data-sel-line', String(item.line));
        cb.setAttribute('data-sel-site', siteId);
        cb.setAttribute('aria-label', item.raw);
        cb.addEventListener('change', function () {
          if (cb.checked) selMap[item.line] = true;
          else delete selMap[item.line];
          syncSelectionUi();
        });

        row.appendChild(cb);
        if (item.urlPattern) {
          var urlTag = document.createElement('span');
          urlTag.className = 'gb-sel-url';
          urlTag.textContent = item.urlPattern;
          urlTag.title = item.raw;
          row.appendChild(urlTag);
        }
        var code = document.createElement('code');
        code.className = 'gb-sel-code';
        code.textContent = item.valid ? item.selector : item.raw;
        code.title = item.raw;
        row.appendChild(code);

        if (!item.valid) {
          var badTag = document.createElement('span');
          badTag.className = 'gb-sel-invalid-tag';
          badTag.textContent = I.t('options.selectorInvalidBadge');
          row.appendChild(badTag);
        }

        var rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'gb-sel-rm';
        rm.textContent = '×';
        rm.setAttribute('data-sel-remove', String(item.line));
        rm.setAttribute('data-sel-site', siteId);
        rm.setAttribute('title', I.t('popup.customRemoveSelector'));
        rm.setAttribute('aria-label', I.t('popup.customRemoveSelector'));
        rm.addEventListener('click', function () {
          var lineSet = {};
          lineSet[item.line] = true;
          delete selMap[item.line];
          var nextText = removeLineNumbersFromText(raw, lineSet);
          opts.onSaveText(nextText, 'ok', I.t('options.selectorDeleted', { count: 1 }));
        });
        row.appendChild(rm);
        listDiv.appendChild(row);
      });
    }
    wrap.appendChild(listDiv);

    // 3) Manual add selector row
    var addRow = document.createElement('div');
    addRow.className = 'gb-sel-add-row';

    var addInput = document.createElement('input');
    addInput.type = 'text';
    addInput.className = 'gb-input gb-sel-input';
    addInput.setAttribute('spellcheck', 'false');
    addInput.setAttribute('autocomplete', 'off');
    addInput.setAttribute('data-sel-add-input', siteId);
    addInput.placeholder = I.t('options.selectorAddPlaceholder');
    addInput.value = selectorDrafts[scope] || '';
    addInput.addEventListener('input', function () {
      selectorDrafts[scope] = addInput.value;
    });

    function submitManualSelector() {
      var text = addInput.value.trim();
      if (!text) return;
      var lines = text.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
      var parsedLines = [];
      for (var j = 0; j < lines.length; j++) {
        var check = typeof D.parseSelectorLine === 'function'
          ? D.parseSelectorLine(lines[j])
          : { valid: true, formatted: lines[j] };
        if (!check.valid) {
          opts.onFeedback('err', I.t('options.selectorInvalid'));
          return;
        }
        parsedLines.push(check.formatted);
      }
      var existing = String(raw || '')
        .split('\n')
        .map(function (l) { return l.trim(); })
        .filter(Boolean);
      var seen = {};
      for (var k = 0; k < existing.length; k++) {
        var norm = typeof D.parseSelectorLine === 'function' && D.parseSelectorLine(existing[k]).valid
          ? D.parseSelectorLine(existing[k]).formatted
          : existing[k];
        seen[norm] = true;
      }
      var toAdd = [];
      for (var m = 0; m < parsedLines.length; m++) {
        if (!seen[parsedLines[m]]) {
          seen[parsedLines[m]] = true;
          toAdd.push(parsedLines[m]);
        }
      }
      if (!toAdd.length) {
        opts.onFeedback('warn', I.t('options.selectorDuplicate'));
        return;
      }
      var nextText = existing.concat(toAdd).join('\n');
      if (nextText.length > maxLen) {
        opts.onFeedback('err', I.t('options.selectorLimit'));
        return;
      }
      selectorDrafts[scope] = '';
      addInput.value = '';
      opts.onSaveText(nextText, 'ok', I.t('options.selectorAdded'));
    }

    addInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitManualSelector();
      }
    });

    var addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'gb-btn small primary';
    addBtn.setAttribute('data-sel-add-btn', siteId);
    addBtn.textContent = I.t('options.selectorAddBtn');
    addBtn.addEventListener('click', submitManualSelector);

    addRow.appendChild(addInput);
    addRow.appendChild(addBtn);
    wrap.appendChild(addRow);

    mountEl.appendChild(wrap);
    syncSelectionUi();

    if (wasFocused && typeof addInput.setSelectionRange === 'function' && caretStart !== null && caretEnd !== null) {
      addInput.focus();
      try {
        addInput.setSelectionRange(caretStart, caretEnd);
      } catch (e) {
        /* ignore */
      }
    }
  }

  function renderSites() {
    Object.keys(D.SITES).forEach(function (site) {
      var cfg = settings.sites[site];
      if (!cfg) return;
      var enabledInput = $('site-' + site + '-enabled');
      if (!enabledInput) return; // section not present (e.g. preview page)
      enabledInput.checked = cfg.enabled !== false;
      /* Preview-caption switch for the same setting (popup's "Blur on this
         site") — both switches always show the same state. */
      var pvInput = $('pv-enabled-' + site);
      if (pvInput) pvInput.checked = cfg.enabled !== false;
      var slider = $('site-' + site + '-strength');
      slider.value = cfg.strength;
      $('site-' + site + '-value').textContent = cfg.strength > 0 ? cfg.strength + ' px' : 'global';

      var selMount = $('site-' + site + '-selectors');
      if (selMount) {
        var sectionEl = $('site' + site.charAt(0).toUpperCase() + site.slice(1));
        var statusHint = sectionEl ? sectionEl.querySelector('.gb-sel-feedback') : null;
        if (!statusHint && sectionEl) {
          statusHint = document.createElement('p');
          statusHint.className = 'gb-custom-validation gb-sel-feedback';
          selMount.parentNode.insertBefore(statusHint, selMount.nextSibling);
        }
        renderSelectorList(selMount, {
          scope: 'builtin:' + site,
          siteId: site,
          raw: cfg.extraSelectors || '',
          onFeedback: function (kind, msg) {
            if (!statusHint) return;
            statusHint.classList.remove('is-warn', 'is-err');
            if (kind === 'err') statusHint.classList.add('is-err');
            else if (kind === 'warn') statusHint.classList.add('is-warn');
            statusHint.textContent = msg || '';
          },
          onSaveText: function (nextText, kind, msg) {
            var patch = { sites: {} };
            patch.sites[site] = { extraSelectors: nextText };
            save(patch, true);
            if (statusHint) {
              statusHint.classList.remove('is-warn', 'is-err');
              if (kind === 'err') statusHint.classList.add('is-err');
              else if (kind === 'warn') statusHint.classList.add('is-warn');
              statusHint.textContent = msg || '';
            }
          }
        });
      }
    });
  }

  /* ---------------- custom sites manager ---------------- */

  function setCustomFormStatus(text, kind) {
    var el = $('customSiteStatus');
    if (!el) return;
    el.textContent = text || '';
    el.classList.remove('is-ok', 'is-err');
    if (!text) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    if (kind === 'ok') el.classList.add('is-ok');
    else if (kind === 'err') el.classList.add('is-err');
    clearTimeout(customFormTimer);
    customFormTimer = setTimeout(function () {
      if (el) {
        el.textContent = '';
        el.hidden = true;
        el.classList.remove('is-ok', 'is-err');
      }
    }, 6000);
  }

  function formatSiteValidationReason(reason, rawInput) {
    var sample = String(rawInput || '').trim();
    if (reason === 'empty') return I.t('options.customErrEmpty');
    if (reason === 'scheme') return I.t('options.customErrScheme');
    if (reason === 'blocked') return I.t('options.customErrBlocked');
    if (reason === 'builtin') return I.t('options.customErrBuiltin', { site: sample || 'site' });
    if (reason === 'duplicate') return I.t('options.customErrDuplicate', { site: sample || 'site' });
    if (reason === 'limit') return I.t('options.customErrLimit', { max: D.MAX_CUSTOM_SITES || 30 });
    return I.t('options.customErrInvalid');
  }

  function hasPermissionsApi() {
    return !!(
      typeof chrome !== 'undefined' &&
      chrome.permissions &&
      (typeof chrome.permissions.getAll === 'function' || typeof chrome.permissions.contains === 'function')
    );
  }

  function originListHasSite(grantedOrigins, siteId) {
    if (!Array.isArray(grantedOrigins) || !settings) return false;
    var pattern = D.siteOriginPattern(siteId, settings);
    if (!pattern) return false;
    return grantedOrigins.some(function (g) {
      return g === pattern || g === '<all_urls>' || g === '*://*/*' ||
        (g === 'https://*/*' && pattern.indexOf('https://') === 0) ||
        (g === 'http://*/*' && pattern.indexOf('http://') === 0);
    });
  }

  function checkPersistentOrigin(siteId, cb) {
    if (!hasPermissionsApi() || !chrome.permissions || typeof chrome.permissions.getAll !== 'function') {
      cb(true);
      return;
    }
    try {
      chrome.permissions.getAll(function (perms) {
        if (chrome.runtime && chrome.runtime.lastError) {
          cb(true);
          return;
        }
        var granted = perms && Array.isArray(perms.origins) ? perms.origins : [];
        cb(originListHasSite(granted, siteId));
      });
    } catch (e) {
      cb(true);
    }
  }

  function refreshCustomPermissions(onDone) {
    if (!settings || !settings.customSites) {
      if (typeof onDone === 'function') onDone();
      return;
    }
    Object.keys(settings.customSites).forEach(function (id) {
      if (customPermissions[id] !== false) customPermissions[id] = true;
    });
    customPermsLoaded = true;
    // Keep yellow warning banner hidden; only update visibility of the compact
    // header "Allow again" button when getAll().origins does not list the origin.
    if (hasPermissionsApi() && chrome.permissions && typeof chrome.permissions.getAll === 'function') {
      try {
        chrome.permissions.getAll(function (perms) {
          if (chrome.runtime && chrome.runtime.lastError) {
            updateCustomPermissionBadges();
            if (typeof onDone === 'function') onDone();
            return;
          }
          var granted = perms && Array.isArray(perms.origins) ? perms.origins : [];
          var nextMissing = {};
          Object.keys((settings && settings.customSites) || {}).forEach(function (id) {
            nextMissing[id] = !originListHasSite(granted, id);
          });
          customOriginMissing = nextMissing;
          updateCustomPermissionBadges();
          if (typeof onDone === 'function') onDone();
        });
        return;
      } catch (e) {
        /* ignore */
      }
    }
    updateCustomPermissionBadges();
    if (typeof onDone === 'function') onDone();
  }

  function isCustomSiteGranted(siteId) {
    if (!customPermsLoaded || !hasPermissionsApi()) return true;
    return customPermissions[siteId] !== false;
  }

  function updateCustomPermissionBadges() {
    var cards = document.querySelectorAll('#customSitesList [data-custom-site-card]');
    for (var i = 0; i < cards.length; i++) {
      var id = cards[i].getAttribute('data-custom-site-card');
      var warn = cards[i].querySelector('.gb-custom-warn');
      if (warn) warn.hidden = true;
      var regrantBtn = cards[i].querySelector('[data-custom-regrant]');
      if (regrantBtn) {
        var needsGrant = !!(customOriginMissing[id] || customPermissions[id] === false);
        regrantBtn.hidden = false;
        regrantBtn.classList.toggle('primary', needsGrant);
      }
    }
  }

  function updateCustomSiteCardValidation(card, siteId, rawText, siteEnabled) {
    var checked = typeof D.validateSelectorLines === 'function'
      ? D.validateSelectorLines(rawText)
      : { valid: [], invalid: [], total: 0 };
    var valEl = card.querySelector('.gb-custom-validation');
    var emptyEl = card.querySelector('.gb-custom-empty-warn');
    if (valEl) {
      valEl.classList.remove('is-warn', 'is-err');
      if (checked.total === 0) {
        valEl.textContent = I.t('options.customValidationEmpty');
      } else if (checked.invalid.length > 0) {
        var firstBad = checked.invalid[0];
        valEl.textContent = I.t('options.customValidationInvalid', {
          valid: checked.valid.length,
          invalid: checked.invalid.length,
          line: firstBad.line,
          sample: firstBad.selector.slice(0, 48)
        });
        valEl.classList.add('is-err');
      } else {
        valEl.textContent = I.t('options.customValidationValid', { count: checked.valid.length });
      }
    }
    if (emptyEl) {
      var showEmpty = !!(siteEnabled && checked.valid.length === 0);
      emptyEl.hidden = !showEmpty;
      if (showEmpty) emptyEl.textContent = I.t('options.customEmptyWarning');
    }
  }

  function requestOriginPermission(pattern, cb) {
    if (!chrome.permissions || typeof chrome.permissions.request !== 'function') {
      cb(true);
      return;
    }
    try {
      chrome.permissions.request({ origins: [pattern] }, function (granted) {
        if (chrome.runtime && chrome.runtime.lastError) {
          cb(false);
          return;
        }
        cb(!!granted);
      });
    } catch (e) {
      cb(false);
    }
  }

  function removeOriginPermission(pattern, cb) {
    if (!chrome.permissions || typeof chrome.permissions.remove !== 'function') {
      cb(true);
      return;
    }
    try {
      chrome.permissions.remove({ origins: [pattern] }, function (removed) {
        void (chrome.runtime && chrome.runtime.lastError);
        cb(removed !== false);
      });
    } catch (e) {
      cb(false);
    }
  }

  function notifySwSync(siteId, originPattern) {
    try {
      if (chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
        chrome.runtime.sendMessage({
          type: 'ghostblur:sync-scripts',
          siteId: siteId,
          originPattern: originPattern
        }, function () {
          void (chrome.runtime && chrome.runtime.lastError);
        });
      }
    } catch (e) {
      /* ignore */
    }
  }

  function notifySwTeardown(siteId, originPattern) {
    try {
      if (chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
        chrome.runtime.sendMessage({
          type: 'ghostblur:teardown-site',
          siteId: siteId,
          originPattern: originPattern
        }, function () {
          void (chrome.runtime && chrome.runtime.lastError);
        });
      }
    } catch (e) {
      /* ignore */
    }
  }

  function addCustomSiteFromForm() {
    var input = $('customSiteInput');
    if (!input || !settings) return;
    var raw = input.value;
    var check = D.validateSiteInput(raw, settings.customSites);
    if (!check.ok) {
      setCustomFormStatus(formatSiteValidationReason(check.reason, raw), 'err');
      return;
    }
    var site = check.site;
    requestOriginPermission(site.pattern, function (granted) {
      if (!granted) {
        setCustomFormStatus(I.t('options.customErrDenied', { site: site.id }), 'err');
        return;
      }
      customPermissions[site.id] = true;
      var patch = { customSites: {} };
      patch.customSites[site.id] = {
        origin: site.origin,
        enabled: true,
        strength: 0,
        extraSelectors: ''
      };
      input.value = '';
      save(patch, true);
      notifySwSync(site.id, site.pattern);
      setCustomFormStatus(I.t('options.customSiteAdded', { site: site.id }), 'ok');
    });
  }

  function regrantCustomSite(siteId) {
    if (!settings) return;
    var pattern = D.siteOriginPattern(siteId, settings);
    if (!pattern) return;
    requestOriginPermission(pattern, function (granted) {
      if (!granted) {
        setCustomFormStatus(I.t('options.customErrDenied', { site: siteId }), 'err');
        return;
      }
      customPermissions[siteId] = true;
      customOriginMissing[siteId] = false;
      notifySwSync(siteId, pattern);
      setCustomFormStatus(I.t('options.customRegrantOk', { site: siteId }), 'ok');
      renderCustomSites();
    });
  }

  function removeCustomSite(siteId) {
    if (!settings || !settings.customSites || !settings.customSites[siteId]) return;
    var cfg = settings.customSites[siteId];
    var count = D.validateSelectorLines(cfg.extraSelectors || '').total;
    if (!window.confirm(I.t('options.confirmRemoveCustomSite', { site: siteId, count: count }))) {
      return;
    }
    var pattern = D.siteOriginPattern(siteId, settings);
    delete customPermissions[siteId];
    delete customOriginMissing[siteId];
    delete expandedCustomSites[siteId];
    delete selectorSelections['custom:' + siteId];
    delete selectorDrafts['custom:' + siteId];
    D.updateSettings(function (s) {
      if (s.customSites && Object.prototype.hasOwnProperty.call(s.customSites, siteId)) {
        delete s.customSites[siteId];
      }
      return s;
    }, function (next) {
      settings = next;
      renderCustomSites();
      if (pattern) {
        removeOriginPermission(pattern, function () {
          notifySwTeardown(siteId, pattern);
        });
      }
      setCustomFormStatus(I.t('options.customSiteRemoved', { site: siteId }), 'ok');
    });
  }

  function renderCustomSites() {
    var listEl = $('customSitesList');
    var countEl = $('customSitesCount');
    if (!listEl || !settings) return;

    var map = settings.customSites || {};
    var ids = Object.keys(map);

    if (countEl) {
      countEl.textContent = I.t('options.customSitesCount', {
        count: ids.length,
        max: D.MAX_CUSTOM_SITES || 30
      });
    }

    // Preserve active add-input focus & caret across live re-renders.
    var activeEl = document.activeElement;
    var focusInfo = null;
    if (activeEl && activeEl.tagName === 'INPUT' && activeEl.hasAttribute('data-sel-add-input')) {
      focusInfo = {
        siteId: activeEl.getAttribute('data-sel-add-input'),
        start: activeEl.selectionStart,
        end: activeEl.selectionEnd
      };
    }

    listEl.textContent = '';
    if (!ids.length) {
      var empty = document.createElement('p');
      empty.className = 'gb-custom-empty';
      empty.textContent = I.t('options.customSitesEmpty');
      listEl.appendChild(empty);
      refreshCustomPermissions();
      return;
    }

    ids.forEach(function (siteId) {
      var cfg = map[siteId];
      var isExpanded = !!expandedCustomSites[siteId];
      var siteActive = !!(settings.enabled && cfg.enabled !== false);
      var parsedSel = typeof D.parseSelectorLines === 'function'
        ? D.parseSelectorLines(cfg.extraSelectors || '')
        : { entries: [], invalid: [], total: 0 };

      var card = document.createElement('div');
      card.className = 'gb-custom-site-card';
      card.setAttribute('data-custom-site-card', siteId);

      // Header: domain + count badge + origin + controls (switch, Regrant if missing, Remove, Collapse)
      var head = document.createElement('div');
      head.className = 'gb-custom-card-head';

      var titleWrap = document.createElement('div');
      titleWrap.className = 'gb-custom-card-title';
      var domainEl = document.createElement('span');
      domainEl.className = 'gb-custom-domain';
      domainEl.textContent = siteId;
      var selCountEl = document.createElement('span');
      selCountEl.className = 'gb-custom-sel-badge';
      selCountEl.textContent = I.t('options.selectorCountBadge', { count: parsedSel.entries.length });
      var originEl = document.createElement('span');
      originEl.className = 'gb-custom-origin';
      originEl.textContent = cfg.origin || '';
      titleWrap.appendChild(domainEl);
      titleWrap.appendChild(selCountEl);
      titleWrap.appendChild(originEl);

      var actionsWrap = document.createElement('div');
      actionsWrap.className = 'gb-custom-card-actions';

      var toggleLabel = makeSwitch(cfg.enabled !== false, function (val) {
        var patch = { customSites: {} };
        patch.customSites[siteId] = { enabled: val };
        save(patch, true);
      });
      var toggleInput = toggleLabel.querySelector('input');
      if (toggleInput) toggleInput.setAttribute('data-custom-enabled', siteId);

      // Always-visible Allow again button to the left of the enable switch
      // (highlighted as primary when permission is missing; yellow banner stays hidden).
      var needsGrant = !!(customOriginMissing[siteId] || customPermissions[siteId] === false);
      var regrantBtn = document.createElement('button');
      regrantBtn.type = 'button';
      regrantBtn.className = 'gb-btn small' + (needsGrant ? ' primary' : '');
      regrantBtn.setAttribute('data-custom-regrant', siteId);
      regrantBtn.textContent = I.t('options.regrantPermission');
      regrantBtn.addEventListener('click', function () {
        regrantCustomSite(siteId);
      });

      var removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'gb-btn small danger';
      removeBtn.setAttribute('data-custom-remove', siteId);
      removeBtn.textContent = I.t('options.removeCustomSite');
      removeBtn.addEventListener('click', function () {
        removeCustomSite(siteId);
      });

      var collapseBtn = document.createElement('button');
      collapseBtn.type = 'button';
      collapseBtn.className = 'gb-custom-collapse-btn';
      collapseBtn.setAttribute('data-custom-collapse', siteId);
      collapseBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
      collapseBtn.setAttribute('title', I.t(isExpanded ? 'options.collapseCard' : 'options.expandCard'));
      collapseBtn.setAttribute('aria-label', I.t(isExpanded ? 'options.collapseCard' : 'options.expandCard'));
      collapseBtn.appendChild(makeChevronSvg());

      actionsWrap.appendChild(regrantBtn);
      actionsWrap.appendChild(toggleLabel);
      actionsWrap.appendChild(removeBtn);
      actionsWrap.appendChild(collapseBtn);
      head.appendChild(titleWrap);
      head.appendChild(actionsWrap);
      card.appendChild(head);

      // Keep hidden banner placeholder so tests/tools querying .gb-custom-warn stay compatible
      // while the yellow box itself remains hidden as requested.
      var warn = document.createElement('div');
      warn.className = 'gb-custom-warn';
      warn.hidden = true;
      card.appendChild(warn);

      // Collapsible card body (collapsed by default)
      var body = document.createElement('div');
      body.className = 'gb-custom-card-body';
      body.setAttribute('data-custom-body', siteId);
      body.hidden = !isExpanded;

      collapseBtn.addEventListener('click', function () {
        var nextExpanded = !expandedCustomSites[siteId];
        if (nextExpanded) expandedCustomSites[siteId] = true;
        else delete expandedCustomSites[siteId];
        body.hidden = !nextExpanded;
        collapseBtn.setAttribute('aria-expanded', nextExpanded ? 'true' : 'false');
        var lbl = I.t(nextExpanded ? 'options.collapseCard' : 'options.expandCard');
        collapseBtn.setAttribute('title', lbl);
        collapseBtn.setAttribute('aria-label', lbl);
      });

      // Strength override row
      var strengthVal = document.createElement('span');
      strengthVal.className = 'gb-slider-value';
      strengthVal.textContent = cfg.strength > 0 ? cfg.strength + ' px' : 'global';
      body.appendChild(makeRow(I.t('options.strengthOverride'), I.t('options.strengthOverrideHint'), strengthVal));

      var sliderWrap = document.createElement('div');
      sliderWrap.className = 'gb-slider';
      var slider = document.createElement('input');
      slider.type = 'range';
      slider.min = '0';
      slider.max = '24';
      slider.step = '1';
      slider.value = String(cfg.strength || 0);
      slider.setAttribute('data-custom-strength', siteId);
      slider.addEventListener('input', function () {
        var val = parseInt(this.value, 10) || 0;
        strengthVal.textContent = val > 0 ? val + ' px' : 'global';
        var patch = { customSites: {} };
        patch.customSites[siteId] = { strength: val };
        save(patch);
      });
      sliderWrap.appendChild(slider);
      body.appendChild(sliderWrap);

      // Custom selectors header + Pick element button + status
      body.appendChild(makeRow(I.t('target.custom'), I.t('options.customSelectorsHint'), null));

      var pickerRow = document.createElement('div');
      pickerRow.className = 'gb-btn-row gb-picker-row';
      var pickBtn = document.createElement('button');
      pickBtn.type = 'button';
      pickBtn.className = 'gb-btn small' + (siteActive && !(cfg.extraSelectors || '').trim() ? ' primary' : '');
      pickBtn.setAttribute('data-custom-pick', siteId);
      pickBtn.textContent = I.t('options.pickElement');
      pickBtn.addEventListener('click', function () {
        launchPickerForCustomSite(siteId);
      });
      var pickStatus = document.createElement('span');
      pickStatus.className = 'gb-hint gb-picker-hint';
      pickStatus.id = 'custom-site-' + siteId + '-pick-status';
      pickStatus.setAttribute('role', 'status');
      pickerRow.appendChild(pickBtn);
      pickerRow.appendChild(pickStatus);
      body.appendChild(pickerRow);

      // Interactive selector list (select-all, multi-delete, single-delete, manual add)
      var selMount = document.createElement('div');
      selMount.className = 'gb-sel-mount';

      var valHint = document.createElement('p');
      valHint.className = 'gb-custom-validation';

      var emptyWarn = document.createElement('p');
      emptyWarn.className = 'gb-custom-validation gb-custom-empty-warn is-warn';

      function showValFeedback(kind, msg) {
        valHint.classList.remove('is-warn', 'is-err');
        if (kind === 'err') valHint.classList.add('is-err');
        else if (kind === 'warn') valHint.classList.add('is-warn');
        valHint.textContent = msg || '';
      }

      renderSelectorList(selMount, {
        scope: 'custom:' + siteId,
        siteId: siteId,
        raw: cfg.extraSelectors || '',
        onFeedback: showValFeedback,
        onSaveText: function (nextText, kind, msg) {
          updateCustomSiteCardValidation(card, siteId, nextText, siteActive);
          var patch = { customSites: {} };
          patch.customSites[siteId] = { extraSelectors: nextText };
          save(patch, true);
          if (msg) showValFeedback(kind || 'ok', msg);
        }
      });

      body.appendChild(selMount);
      body.appendChild(valHint);
      body.appendChild(emptyWarn);
      card.appendChild(body);
      updateCustomSiteCardValidation(card, siteId, cfg.extraSelectors || '', siteActive);

      listEl.appendChild(card);
    });

    if (focusInfo) {
      var targetInput = listEl.querySelector('[data-sel-add-input="' + focusInfo.siteId.replace(/"/g, '\\"') + '"]');
      if (targetInput) {
        targetInput.focus();
        try {
          targetInput.setSelectionRange(focusInfo.start, focusInfo.end);
        } catch (e) {
          /* ignore */
        }
      }
    }

    refreshCustomPermissions();
  }

  /* ---------------- live preview ----------------
   * Three previews — WhatsApp and Telegram in the "What to blur — WhatsApp &
   * Telegram" section, Discord in the Discord section — mirror content.js
   * apply() one-to-one. The REAL content.css is fetched at boot and every
   * `html.gb-` rule prefix is rewritten to `.gbpv.gb-`, scoping the engine
   * to the preview containers: each container carries its own engine
   * classes (WA/TG follow settings.targets, Discord settings.targetsDiscord)
   * and its own --gb-blur (per-site strength override). Nothing about the
   * blur is re-implemented here — if this drifts from content.js, the
   * preview test will catch it.
   */

  /* One entry per preview container, in DOM order. `mapName` selects the
     settings map that drives the gb-t-* classes, `keys` its registry, and
     `panes` the pane hooks excluded from click-reveal (same contract as
     content.js: clicking the sample must reveal a row, not a whole pane). */
  var PREVIEWS = [
    { el: 'preview-wa', site: 'whatsapp', mapName: 'targets', keys: D.TARGET_KEYS, panes: '.chatlist' },
    {
      el: 'preview-tg', site: 'telegram', mapName: 'targets', keys: D.TARGET_KEYS,
      panes: '.dialogs-container, .chats-container'
    },
    {
      el: 'preview-disc', site: 'discord', mapName: 'targetsDiscord', keys: D.TARGET_KEYS_DISCORD,
      panes: '[class*="sidebar"], [class*="chatContent"], [class*="guilds"]'
    }
  ];

  /* Revealable elements for click-reveal — mirrors the REVEALABLE_BASE hook
     list for all three sites. Kept here only for click-reveal; hover reveal
     is pure CSS. */
  var PREVIEW_REVEALABLE = [
    /* WhatsApp */
    '.message-in', '.message-out',
    'div:has(> [data-testid="msg-container"])',
    '[data-testid="msg-container"]',
    '[data-testid="conversation-info-header-chat-title"]',
    '[data-testid="cell-frame-title"]',
    '[data-testid="cell-frame-secondary"]',
    '[data-testid="last-msg-status"]',
    '[data-testid="msg-meta"]',
    '[data-testid="quoted-message"]',
    '[data-testid="icon-unread-count"]',
    '.selectable-text',
    '[data-testid="msg-text"]',
    '.avatar',
    '.badge',
    '.gb-avatar',
    'div[role="listitem"]',
    '[data-testid="cell-frame-container"]',
    /* Telegram Web K */
    '.bubble', '.chatlist-chat', '.peer-title', '.user-last-message',
    '.dialog-subtitle', '.dialog-avatar', '.time', '.reply',
    /* Discord */
    'li[class*="messageListItem"]',
    '[class*="username"]', '[class*="name_"]', '[class*="hiddenVisually"]',
    '[class*="timestamp"]', '[class*="lineContent"]', '[class*="imageWrapper"]',
    '[class*="embedTitle"]', '[class*="embedDescription"]', '[class*="embedAuthor"]',
    '[class*="repliedMessage"]',
    'img[class*="avatar"]',
    '[data-slate-editor="true"]',
    '[data-list-item-id^="channels___"]',
    '[data-list-item-id^="private-channels-uid"]',
    '[data-list-item-id^="guildsnav___"]'
  ];

  function previewSiteEnabled(site) {
    var cfg = settings.sites && settings.sites[site];
    return !!(settings.enabled && cfg && cfg.enabled !== false);
  }

  /* Fetch the engine stylesheet once and scope it to the containers. The
     rewrite is purely mechanical: every rule in content.css starts from
     `html.gb-*`, so replacing that prefix moves the rule anchor from <html>
     onto the preview container. */
  var pvCssReady = false;
  function injectPreviewCss() {
    var url = '../content/content.css';
    fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then(function (text) {
      var style = document.createElement('style');
      style.id = 'gb-pv-engine-css';
      style.textContent = text.replace(/html\.gb-/g, '.gbpv.gb-');
      document.head.appendChild(style);
      pvCssReady = true;
      renderPreview();
    }).catch(function () {
      /* Not expected on a real install (same-origin resource). Without the
         rules the previews cannot blur — warn loudly, fail visibly. */
      console.warn('[GhostBlur] options: content.css fetch failed — previews stay sharp.');
    });
  }

  function renderPreview() {
    if (!settings) return;
    var clickOn = !!(settings.behavior && settings.behavior.clickToReveal);
    PREVIEWS.forEach(function (p) {
      var el = document.getElementById(p.el);
      if (!el) return;
      var on = previewSiteEnabled(p.site);
      var map = settings[p.mapName] || {};

      el.classList.toggle('gb-on', on);
      el.classList.toggle('gb-panic', settings.panic === true);
      p.keys.forEach(function (key) {
        el.classList.toggle('gb-t-' + key, !!map[key]);
      });
      el.classList.toggle('gb-hover', !!(settings.behavior && settings.behavior.revealOnHover));
      el.classList.toggle('gb-click', clickOn);
      el.classList.toggle('gb-grayscale', !!(settings.behavior && settings.behavior.grayscale));

      var strength = D.effectiveStrength(settings, p.site);
      el.style.setProperty('--gb-blur', strength + 'px');
      el.style.setProperty('--gb-panic-blur', Math.min(24, strength + 4) + 'px');

      /* Reveals are page state, not settings: drop stale ones when this
         preview's engine (or click-reveal) is off. */
      if (!on || !clickOn) clearPreviewReveals(el);
    });
  }

  function clearPreviewReveals(scope) {
    var revealed = (scope || document).querySelectorAll('.gb-revealed');
    for (var i = 0; i < revealed.length; i++) revealed[i].classList.remove('gb-revealed');
  }

  /* Same click-reveal contract as content.js onClickReveal(): walk up from
     the click target inside the clicked preview, collect matching revealable
     ancestors (depth ≤ 14, panes excluded), toggle .gb-revealed on the
     OUTERMOST match. */
  function onPreviewClick(event) {
    if (!settings || !settings.behavior || !settings.behavior.clickToReveal) return;
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    var node = event.target;
    if (!node || node.nodeType !== 1) return;

    /* Which preview was clicked? */
    var box = null;
    var cfg = null;
    for (var i = 0; i < PREVIEWS.length; i++) {
      var el = document.getElementById(PREVIEWS[i].el);
      if (el && el.contains(node)) {
        box = el;
        cfg = PREVIEWS[i];
        break;
      }
    }
    if (!box || !previewSiteEnabled(cfg.site)) return;

    var chain = [];
    var cur = node;
    var depth = 0;
    while (cur && cur !== box && depth < 14) {
      try {
        if (cur.matches && cur.matches(PREVIEW_REVEALABLE.join(',')) && !cur.matches(cfg.panes)) {
          chain.push(cur);
        }
      } catch (e) {
        /* ignore */
      }
      cur = cur.parentElement;
      depth++;
    }
    if (!chain.length) return;

    var top = chain[chain.length - 1];
    if (top.classList.contains('gb-revealed')) {
      chain.forEach(function (el) {
        el.classList.remove('gb-revealed');
      });
    } else {
      top.classList.add('gb-revealed');
    }
  }

  function onPreviewEsc(event) {
    if (event.key !== 'Escape') return;
    clearPreviewReveals();
  }

  document.addEventListener('click', onPreviewClick, true);
  document.addEventListener('keydown', onPreviewEsc, true);

  /* ---------------- events: general ---------------- */

  $('enabled').addEventListener('change', function () {
    save({ enabled: this.checked, panic: false }, true);
  });

  $('strength').addEventListener('input', function () {
    $('strengthValue').textContent = this.value + ' px';
    save({ blurStrength: parseInt(this.value, 10) || 10 });
  });

  $('titleText').addEventListener('input', function () {
    save({ privacy: { titleText: this.value.trim() } });
  });

  $('allOnBtn').addEventListener('click', function () {
    var allOn = D.TARGET_KEYS.every(function (k) {
      return !!settings.targets[k];
    });
    var targets = {};
    D.TARGET_KEYS.forEach(function (k) {
      targets[k] = !allOn;
    });
    save({ targets: targets }, true);
  });

  $('discordAllOnBtn').addEventListener('click', function () {
    var allOn = D.TARGET_KEYS_DISCORD.every(function (k) {
      return !!settings.targetsDiscord[k];
    });
    var targetsDiscord = {};
    D.TARGET_KEYS_DISCORD.forEach(function (k) {
      targetsDiscord[k] = !allOn;
    });
    save({ targetsDiscord: targetsDiscord }, true);
  });

  document.querySelectorAll('[data-preset]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var preset = D.PRESETS[btn.getAttribute('data-preset')];
      if (!preset) return;
      var payload = {
        blurStrength: preset.blurStrength,
        targets: JSON.parse(JSON.stringify(preset.targets)),
        behavior: JSON.parse(JSON.stringify(preset.behavior))
      };
      // Presets cover both target groups so Discord stays consistent.
      if (preset.targetsDiscord) payload.targetsDiscord = JSON.parse(JSON.stringify(preset.targetsDiscord));
      save(payload, true);
      flash(I.t('options.presetApplied'));
    });
  });

  /* ---------------- events: per site ---------------- */

  Object.keys(D.SITES).forEach(function (site) {
    var enabledInput = $('site-' + site + '-enabled');
    if (!enabledInput) return; // section not present
    enabledInput.addEventListener('change', function () {
      var patch = { sites: {} };
      patch.sites[site] = { enabled: this.checked };
      save(patch, true);
    });

    /* Preview-caption twin of the same switch (same settings.sites.<site>.enabled). */
    var pvInput = $('pv-enabled-' + site);
    if (pvInput) {
      pvInput.addEventListener('change', function () {
        var patch = { sites: {} };
        patch.sites[site] = { enabled: this.checked };
        save(patch, true);
      });
    }

    $('site-' + site + '-strength').addEventListener('input', function () {
      var value = parseInt(this.value, 10) || 0;
      $('site-' + site + '-value').textContent = value > 0 ? value + ' px' : 'global';
      var patch = { sites: {} };
      patch.sites[site] = { strength: value };
      save(patch);
    });

    var pickBtn = $('site-' + site + '-pick');
    if (pickBtn) {
      pickBtn.addEventListener('click', function () {
        launchPickerForSite(site);
      });
    }
  });

  /* ---------------- element picker launch ---------------- */

  var pickTimers = {};

  function setPickStatus(site, text) {
    var el = $('site-' + site + '-pick-status') || $('custom-site-' + site + '-pick-status');
    if (!el) return;
    el.textContent = text || '';
    clearTimeout(pickTimers[site]);
    if (text) {
      pickTimers[site] = setTimeout(function () {
        if (el) el.textContent = '';
      }, 5000);
    }
  }

  function sendPickToTab(tabId, site, attempt, onUnreachable) {
    var tries = attempt || 0;
    var siteLabel = (D.SITES[site] && D.SITES[site].label) || site;
    try {
      chrome.tabs.sendMessage(tabId, { type: 'ghostblur:pick' }, function () {
        if (chrome.runtime && chrome.runtime.lastError) {
          if (tries < 4) {
            setTimeout(function () {
              sendPickToTab(tabId, site, tries + 1, onUnreachable);
            }, 300);
            return;
          }
          if (typeof onUnreachable === 'function') {
            onUnreachable();
          } else {
            setPickStatus(site, I.t('options.pickElementError'));
          }
          return;
        }
        setPickStatus(site, I.t('options.pickElementOpened', { site: siteLabel }));
      });
    } catch (e) {
      if (typeof onUnreachable === 'function') {
        onUnreachable();
      } else {
        setPickStatus(site, I.t('options.pickElementError'));
      }
    }
  }

  function launchPickerForCustomSite(siteId) {
    if (!settings || !settings.customSites || !settings.customSites[siteId]) return;
    if (!isCustomSiteGranted(siteId)) {
      setPickStatus(siteId, I.t('options.customNeedPermissionFirst', { site: siteId }));
      return;
    }

    function onCustomSiteUnreachable() {
      checkPersistentOrigin(siteId, function (stillHasOrigin) {
        if (!stillHasOrigin) {
          customOriginMissing[siteId] = true;
          customPermissions[siteId] = false;
          updateCustomPermissionBadges();
          setPickStatus(siteId, I.t('options.customNeedPermissionFirst', { site: siteId }));
        } else {
          setPickStatus(siteId, I.t('options.pickElementError'));
        }
      });
    }
    var origin = settings.customSites[siteId].origin;
    var urlPattern = D.siteOriginPattern(siteId, settings) || (origin.replace(/:\d+$/, '') + '/*');

    function handleExistingTabs(tabs) {
      if (tabs && tabs.length) {
        var target = tabs.find(function (t) { return t.active; }) || tabs[0];
        try {
          if (chrome.tabs && chrome.tabs.update) {
            chrome.tabs.update(target.id, { active: true }, function () {
              void (chrome.runtime && chrome.runtime.lastError);
            });
          }
          if (target.windowId != null && chrome.windows && chrome.windows.update) {
            chrome.windows.update(target.windowId, { focused: true }, function () {
              void (chrome.runtime && chrome.runtime.lastError);
            });
          }
        } catch (e) {
          /* ignore */
        }
        sendPickToTab(target.id, siteId, 0, onCustomSiteUnreachable);
        return;
      }

      try {
        chrome.tabs.create({ url: origin + '/', active: true }, function (created) {
          if (!created || created.id == null) {
            setPickStatus(siteId, I.t('options.pickElementError'));
            return;
          }
          var tabId = created.id;
          var done = false;
          var timeoutId = null;

          function finish() {
            if (done) return;
            done = true;
            clearTimeout(timeoutId);
            if (chrome.tabs && chrome.tabs.onUpdated && chrome.tabs.onUpdated.removeListener) {
              try {
                chrome.tabs.onUpdated.removeListener(onUpdated);
              } catch (e) {
                /* ignore */
              }
            }
            setTimeout(function () {
              sendPickToTab(tabId, siteId, 0, onCustomSiteUnreachable);
            }, 150);
          }

          function onUpdated(updatedId, changeInfo) {
            if (updatedId === tabId && changeInfo && changeInfo.status === 'complete') {
              finish();
            }
          }

          if (chrome.tabs && chrome.tabs.onUpdated && chrome.tabs.onUpdated.addListener) {
            chrome.tabs.onUpdated.addListener(onUpdated);
            timeoutId = setTimeout(finish, 20000);
          } else {
            finish();
          }
        });
      } catch (e) {
        setPickStatus(siteId, I.t('options.pickElementError'));
      }
    }

    try {
      chrome.tabs.query({ url: urlPattern }, function (tabs) {
        if (chrome.runtime && chrome.runtime.lastError) {
          handleExistingTabs([]);
          return;
        }
        handleExistingTabs(tabs);
      });
    } catch (e) {
      setPickStatus(siteId, I.t('options.pickElementError'));
    }
  }

  function launchPickerForSite(site) {
    var meta = D.SITES[site];
    if (!meta) return;
    var host = meta.host;
    var urlPattern = 'https://' + host + '/*';

    function handleExistingTabs(tabs) {
      if (tabs && tabs.length) {
        var target = tabs.find(function (t) { return t.active; }) || tabs[0];
        try {
          if (chrome.tabs && chrome.tabs.update) {
            chrome.tabs.update(target.id, { active: true }, function () {
              void (chrome.runtime && chrome.runtime.lastError);
            });
          }
          if (target.windowId != null && chrome.windows && chrome.windows.update) {
            chrome.windows.update(target.windowId, { focused: true }, function () {
              void (chrome.runtime && chrome.runtime.lastError);
            });
          }
        } catch (e) {
          /* focusing is best-effort */
        }
        sendPickToTab(target.id, site, 0);
        return;
      }

      // No open tab for this site — create one and wait until it completes loading.
      try {
        chrome.tabs.create({ url: 'https://' + host + '/', active: true }, function (created) {
          if (!created || created.id == null) {
            setPickStatus(site, I.t('options.pickElementError'));
            return;
          }
          var tabId = created.id;
          var done = false;
          var timeoutId = null;

          function finish() {
            if (done) return;
            done = true;
            clearTimeout(timeoutId);
            if (chrome.tabs && chrome.tabs.onUpdated && chrome.tabs.onUpdated.removeListener) {
              try {
                chrome.tabs.onUpdated.removeListener(onUpdated);
              } catch (e) {
                /* ignore */
              }
            }
            setTimeout(function () {
              sendPickToTab(tabId, site, 0);
            }, 150);
          }

          function onUpdated(updatedId, changeInfo) {
            if (updatedId === tabId && changeInfo && changeInfo.status === 'complete') {
              finish();
            }
          }

          if (chrome.tabs && chrome.tabs.onUpdated && chrome.tabs.onUpdated.addListener) {
            chrome.tabs.onUpdated.addListener(onUpdated);
            timeoutId = setTimeout(finish, 20000);
          } else {
            finish();
          }
        });
      } catch (e) {
        setPickStatus(site, I.t('options.pickElementError'));
      }
    }

    try {
      chrome.tabs.query({ url: urlPattern }, function (tabs) {
        if (chrome.runtime && chrome.runtime.lastError) {
          handleExistingTabs([]);
          return;
        }
        handleExistingTabs(tabs);
      });
    } catch (e) {
      setPickStatus(site, I.t('options.pickElementError'));
    }
  }

  /* ---------------- events: data ---------------- */

  $('exportBtn').addEventListener('click', function () {
    try {
      var blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'ghostblur-settings.json';
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1000);
      flash(I.t('options.exported'));
    } catch (e) {
      flash(I.t('options.exportFailed', { msg: e.message }));
    }
  });

  $('importBtn').addEventListener('click', function () {
    $('importFile').click();
  });

  $('importFile').addEventListener('change', function () {
    var file = this.files && this.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        D.setSettings(parsed, function (next) {
          settings = next;
          render();
          flash(I.t('options.imported'));
        });
      } catch (e) {
        flash(I.t('options.importFailed'));
      }
    };
    reader.readAsText(file);
    this.value = '';
  });

  var addCustomBtn = $('addCustomSiteBtn');
  if (addCustomBtn) {
    addCustomBtn.addEventListener('click', addCustomSiteFromForm);
  }
  var customInput = $('customSiteInput');
  if (customInput) {
    customInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        addCustomSiteFromForm();
      }
    });
  }

  $('resetBtn').addEventListener('click', function () {
    if (!window.confirm(I.t('confirm.reset'))) return;
    var prevPatterns = Object.keys((settings && settings.customSites) || {}).map(function (id) {
      return D.siteOriginPattern(id, settings);
    }).filter(Boolean);
    customPermissions = {};
    customOriginMissing = {};
    expandedCustomSites = {};
    selectorSelections = {};
    selectorDrafts = {};
    D.setSettings(D.defaultSettings(), function (next) {
      settings = next;
      render();
      flash(I.t('options.resetDone'));
      if (prevPatterns.length) {
        removeOriginPermission(prevPatterns, function () {
          prevPatterns.forEach(function (pat) { notifySwTeardown('', pat); });
        });
      }
    });
  });

  $('shortcutsBtn').addEventListener('click', function () {
    // chrome://extensions/shortcuts cannot be opened by scripts; offer a copyable URL.
    try {
      navigator.clipboard.writeText('chrome://extensions/shortcuts').then(
        function () {
          flash(I.t('options.linkCopied'));
        },
        function () {
          flash(I.t('options.openShortcuts'));
        }
      );
    } catch (e) {
      flash(I.t('options.openShortcuts'));
    }
  });

  /* ---------------- language switch ---------------- */

  $('langSelect').addEventListener('change', function () {
    I.setPref(this.value);
    I.apply(document);
    save({ language: this.value }, true);
  });

  /* ---------------- boot ---------------- */

  /* Version label comes from the manifest — never hardcoded, never stale. */
  try {
    var versionEl = $('versionLabel');
    if (versionEl) versionEl.textContent = chrome.runtime.getManifest().version;
  } catch (e) {
    /* ignore — leave the placeholder */
  }

  /* Kick off the scoped engine-CSS fetch before the first render; when it
     lands it re-runs renderPreview() so the previews blur immediately. */
  injectPreviewCss();

  /* Placeholder names in the previews are randomized on every page load —
     they are samples, not real contacts. Elements sharing a data-pv-group
     value (e.g. the WA chat-list row and its conversation header) get the
     SAME name, since they depict the same contact. */
  var PV_NAMES = [
    'Andini', 'Bayu', 'Citra', 'Dimas', 'Eka Putri', 'Fajar', 'Gita', 'Hendra',
    'Intan', 'Joko', 'Kirana', 'Lutfi', 'Maya', 'Nanda', 'Oscar', 'Putri',
    'Rizki', 'Salsa', 'Tariq', 'Umi', 'Vina', 'Wahyu', 'Yoga', 'Zahra'
  ];

  function randomizePreviewNames() {
    var slots = document.querySelectorAll('.gb-pv-name');
    if (!slots.length) return;
    var pool = PV_NAMES.slice();
    for (var i = pool.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    var assigned = {};
    var next = 0;
    for (var k = 0; k < slots.length; k++) {
      var group = slots[k].getAttribute('data-pv-group') || ('slot-' + k);
      if (!(group in assigned)) assigned[group] = pool[next++ % pool.length];
      slots[k].textContent = assigned[group];
    }
  }

  randomizePreviewNames();

  D.getSettings(function (stored) {
    settings = stored;
    I.setPref(settings.language);
    I.apply(document);
    render();
  });

  try {
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area !== 'sync' && area !== 'local') return;
      if (!changes.settings) return;
      settings = D.normalize(changes.settings.newValue);
      var before = I.getLang();
      I.setPref(settings.language);
      if (I.getLang() !== before) I.apply(document);
      render();
    });
  } catch (e) {
    /* ignore */
  }

  try {
    if (chrome.permissions) {
      if (chrome.permissions.onAdded && typeof chrome.permissions.onAdded.addListener === 'function') {
        chrome.permissions.onAdded.addListener(function (perms) {
          var origins = (perms && perms.origins) || [];
          Object.keys((settings && settings.customSites) || {}).forEach(function (id) {
            if (originListHasSite(origins, id)) {
              customPermissions[id] = true;
              customOriginMissing[id] = false;
            }
          });
          updateCustomPermissionBadges();
        });
      }
      if (chrome.permissions.onRemoved && typeof chrome.permissions.onRemoved.addListener === 'function') {
        chrome.permissions.onRemoved.addListener(function (perms) {
          var removed = (perms && perms.origins) || [];
          Object.keys((settings && settings.customSites) || {}).forEach(function (id) {
            if (originListHasSite(removed, id)) {
              customPermissions[id] = false;
              customOriginMissing[id] = true;
            }
          });
          updateCustomPermissionBadges();
        });
      }
    }
  } catch (e) {
    /* ignore */
  }
})();

/*
 * Sidebar nav — smooth scroll + scroll-spy highlight.
 *
 * The nav lists one item per section; clicking scrolls to it, and while the
 * page scrolls the item for the section currently in view gets `.active`
 * (chrome://settings style). Scroll-to-bottom always activates the last item
 * so "About" is reachable even when it cannot reach the viewport top.
 */
(function () {
  'use strict';

  var nav = document.querySelector('.gb-nav');
  if (!nav) return;

  var links = Array.prototype.slice.call(nav.querySelectorAll('.gb-nav-item'));
  var sections = links
    .map(function (a) {
      var href = a.getAttribute('href') || '';
      return href.charAt(0) === '#' ? document.getElementById(href.slice(1)) : null;
    })
    .filter(Boolean);
  if (!sections.length) return;

  /* Clicking a nav item: activate immediately, flash the section title, and
     PIN the choice for a short window so the scroll-spy does not fight the
     smooth scroll. Without the pin, sections near the page bottom (which can
     never reach the viewport top) lose the active mark mid-animation. */
  var pinUntil = 0;
  links.forEach(function (a) {
    a.addEventListener('click', function (e) {
      var href = a.getAttribute('href') || '';
      var target = href.charAt(0) === '#' ? document.getElementById(href.slice(1)) : null;
      if (!target) return;
      e.preventDefault();
      pinUntil = Date.now() + 900;
      applyActive(target.id);
      flashSection(target);
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  function applyActive(id) {
    var i;
    for (i = 0; i < links.length; i++) {
      links[i].classList.toggle('active', links[i].getAttribute('href') === '#' + id);
    }
    /* Persistent marker: the section the user is currently in gets
       `.gb-current`, which options.css renders as a highlighter ("stabilo")
       stroke on its title. */
    for (i = 0; i < sections.length; i++) {
      sections[i].classList.toggle('gb-current', sections[i].id === id);
    }
  }

  /* Brief glow on the freshly navigated section title — the user asked for a
     visible cue of which section the click landed on. Restart-safe: the
     class is removed and re-added (forced reflow) on rapid re-clicks. */
  function flashSection(target) {
    target.classList.remove('flash');
    void target.offsetWidth;
    target.classList.add('flash');
  }

  var lastActiveId = null;
  function setActive() {
    if (Date.now() < pinUntil) return;
    var current = null;
    var i;
    var top;
    for (i = 0; i < sections.length; i++) {
      top = sections[i].getBoundingClientRect().top;
      if (top <= 96) current = sections[i];
    }
    /* Page capped at the bottom (use an 8px tolerance to absorb fractional
       Windows DPI scrollY values without oscillating between the last two
       sections). Only fall back to the topmost visible section when the
       current section has scrolled past the upper viewport. */
    var doc = document.documentElement;
    var atBottom = Math.ceil(window.innerHeight + window.scrollY) >= doc.scrollHeight - 8;
    if (atBottom && (!current || current.getBoundingClientRect().bottom <= 140)) {
      var best = null;
      var bestTop = Infinity;
      for (i = 0; i < sections.length; i++) {
        top = sections[i].getBoundingClientRect().top;
        if (top >= -8 && top < window.innerHeight - 40 && top < bestTop) {
          bestTop = top;
          best = sections[i];
        }
      }
      if (best) current = best;
    }
    if (current && current.id !== lastActiveId) {
      lastActiveId = current.id;
      applyActive(current.id);
    }
  }

  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      setActive();
      ticking = false;
    });
  }, { passive: true });
  setActive();
})();
