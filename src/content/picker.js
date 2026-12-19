/*
 * GhostBlur — visual element picker (ISOLATED world).
 *
 * Loaded after defaults.js, i18n.js and content.js via manifest.json.
 * Self-contained classic script (no build step, CSP-proof):
 *   - exposes window.GhostBlurPicker (including pure buildSelector() for tests)
 *   - listens for { type: 'ghostblur:pick' } on chrome.runtime.onMessage
 *   - adds `gb-picking` on <html> so content.js skips click-to-reveal
 *   - renders a fixed hover outline + selector/match label + bottom toolbar
 *     via createElement/addEventListener and a constructable CSSStyleSheet
 *   - saves picked selectors directly into sites[site].extraSelectors via
 *     GhostBlurDefaults.updateSettings() (deduped per line)
 */
(function () {
  'use strict';

  if (typeof window !== 'undefined' && window.__ghostblurPickerLoaded) return;
  if (typeof window !== 'undefined') window.__ghostblurPickerLoaded = true;

  var D = (typeof window !== 'undefined' && window.GhostBlurDefaults) ||
          (typeof self !== 'undefined' && self.GhostBlurDefaults) || null;
  var I = (typeof window !== 'undefined' && window.GhostBlurI18N) ||
          (typeof self !== 'undefined' && self.GhostBlurI18N) || null;

  /* Minimal English fallback when picker.js runs without i18n.js (e.g. unit tests). */
  var FALLBACK_EN = {
    'picker.add': 'Add',
    'picker.parent': 'Parent',
    'picker.done': 'Done',
    'picker.cancel': 'Cancel',
    'picker.matches': '{count} matches',
    'picker.saved': 'Saved: {selector}',
    'picker.duplicate': 'Already in list: {selector}',
    'picker.tooBroad': 'Too broad — pick a smaller element or use Panic mode.',
    'picker.limitReached': 'Selector limit (4000 chars) reached — remove old selectors first.',
    'picker.savedInactive': 'Saved: {selector} (enable GhostBlur/site to see blur)',
    'picker.invalidSelector': 'Invalid selector — try selecting a child or parent element.',
    'picker.hint': 'Click multiple elements to queue · Click again to undo · Set optional URL filter · Save all at once · Esc exits',
    'picker.urlPlaceholder': 'Optional URL filter (empty = all pages, e.g. /channels/123/*)',
    'picker.urlLabel': 'URL',
    'picker.useCurrentUrl': 'Current URL',
    'picker.useCurrentUrlTitle': 'Fill with current page path',
    'picker.urlSubpath': '/*',
    'picker.urlSubpathTitle': 'Include sub-pages under this URL (append /*)',
    'picker.saveQueue': 'Save ({count})',
    'picker.queued': 'Queued #{index}: {selector} ({count} total)',
    'picker.unqueued': 'Removed from queue: {selector} ({count} left)',
    'picker.savedBatch': 'Saved {saved} selector(s)',
    'picker.savedBatchDetail': 'Saved {saved}, skipped {skipped} duplicate',
    'picker.savedBatchLimit': 'Saved {saved}, {skipped} skipped (4000-char limit)',
    'picker.allDuplicates': 'All selected elements are already saved.',
    'picker.queueParentEmpty': 'Click an element first before moving to Parent.',
    'pickerPanel.launch': 'Pick element',
    'pickerPanel.title': 'Custom selectors',
    'pickerPanel.empty': 'No custom selectors yet. Click Pick element to add one.',
    'pickerPanel.dismiss': 'Hide panel for this tab',
    'pickerPanel.remove': 'Remove selector',
    'pickerPanel.count': '{count} saved',
    'pickerPanel.dragTitle': 'Drag to move panel'
  };

  function t(key, vars) {
    var text = I && typeof I.t === 'function' ? I.t(key, vars) : (FALLBACK_EN[key] || key);
    if (vars) {
      for (var k in vars) {
        if (Object.prototype.hasOwnProperty.call(vars, k)) {
          text = text.split('{' + k + '}').join(String(vars[k]));
        }
      }
    }
    return text;
  }

  function applyLang(langPref) {
    if (I && typeof I.setPref === 'function') {
      I.setPref(langPref || 'auto');
    }
    renderPanel();
  }

  /* ------------------------------------------------------------------ *
   * Pure selector generator helpers (testable without a real browser)
   * ------------------------------------------------------------------ */

  /* CSSOM CSS.escape() polyfill for environments without global CSS (Node vm). */
  function cssEscape(value) {
    var str = String(value);
    if (typeof CSS !== 'undefined' && CSS && typeof CSS.escape === 'function') {
      return CSS.escape(str);
    }
    var out = '';
    var len = str.length;
    for (var i = 0; i < len; i++) {
      var ch = str.charAt(i);
      var code = str.charCodeAt(i);
      if (code === 0x0000) {
        out += '\uFFFD';
      } else if (
        (code >= 0x0001 && code <= 0x001F) ||
        code === 0x007F ||
        (i === 0 && code >= 0x0030 && code <= 0x0039) ||
        (i === 1 && code >= 0x0030 && code <= 0x0039 && str.charCodeAt(0) === 0x002D)
      ) {
        out += '\\' + code.toString(16) + ' ';
      } else if (i === 0 && code === 0x002D && len === 1) {
        out += '\\' + ch;
      } else if (
        code >= 0x0080 ||
        code === 0x002D ||
        code === 0x005F ||
        (code >= 0x0030 && code <= 0x0039) ||
        (code >= 0x0041 && code <= 0x005A) ||
        (code >= 0x0061 && code <= 0x007A)
      ) {
        out += ch;
      } else {
        out += '\\' + ch;
      }
    }
    return out;
  }

  function escapeAttrValue(val) {
    return String(val).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
  }

  /* Structural #id check: accepts readable, stable ids; rejects autogenerated
     ids carrying long numbers, UUIDs, hex hashes, or framework counters. */
  var DYNAMIC_ID_RE = /^(?:ember|mui|react-select|radix|headlessui|uid|guid|el|node|comp|auto|gen|rc-tabs|downshift|popover|menu|tooltip|listbox|option)[-_:]?\d+$/i;
  var UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  var LONG_DIGITS_RE = /\d{4,}/;
  var LONG_HEX_RE = /^[0-9a-f]{6,}$/i;
  var MIXED_HASH_ID_RE = /^[a-zA-Z]{1,4}[_-]?[0-9a-f]{6,}$/i;

  function isStructuralId(id) {
    if (!id || typeof id !== 'string') return false;
    var trimmed = id.trim();
    if (!trimmed || trimmed.length > 64) return false;
    if (/\s/.test(trimmed)) return false;
    if (/^\d+$/.test(trimmed)) return false;
    if (DYNAMIC_ID_RE.test(trimmed)) return false;
    if (UUID_RE.test(trimmed)) return false;
    if (LONG_DIGITS_RE.test(trimmed)) return false;
    if (LONG_HEX_RE.test(trimmed)) return false;
    if (MIXED_HASH_ID_RE.test(trimmed)) return false;
    return /^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(trimmed);
  }

  /* Obfuscated class detector: rejects WhatsApp short/StyleX hashes, CSS-in-JS
     hashes, Tailwind arbitrary/state variants, pure random hashes, and internal
     GhostBlur state classes (`gb-*`). */
  var WA_SHORT_OBF_RE = /^_[a-zA-Z0-9]{3,6}$/;             /* _ak8h, _amk4, _11JPr */
  var WA_STYLEX_RE = /^x[a-z0-9]{5,11}$/;                  /* x1abc2d3, x78zum5, xl56j7k */
  var CSSINJS_RE = /^(?:css|sc|jss|jsx|ng|svelte|styled)-[a-zA-Z0-9]{4,}$/i;
  var PURE_HEX_CLASS_RE = /^[a-f0-9]{6,}$/i;
  var MANY_DIGITS_CLASS_RE = /\d{6,}/;
  var TAILWIND_VARIANT_RE = /^[a-z0-9-]+:.*$|.*\[.*\].*$/;
  var DISCORD_HASHED_RE = /^([a-zA-Z][a-zA-Z0-9]{3,})[-_]([a-zA-Z0-9]{5,8})$/;

  function looksRandomToken(token) {
    if (token.length < 5 || /[-_]/.test(token)) return false;
    var hasUpper = /[A-Z]/.test(token);
    var hasLower = /[a-z]/.test(token);
    var hasDigit = /\d/.test(token);
    /* Mixed-case + digit with no separators (e.g. aB3xY9z, d9K2mP4q). */
    if (hasUpper && hasLower && hasDigit) return true;
    /* Lowercase + multiple digits scattered across characters (e.g. a9f8e7d6). */
    if (hasLower && !hasUpper && (token.match(/\d/g) || []).length >= 3) return true;
    return false;
  }

  function isHashSuffix(str) {
    if (!str || str.length < 5) return false;
    var hasDigit = /\d/.test(str);
    var hasUpper = /[A-Z]/.test(str);
    var hasLower = /[a-z]/.test(str);
    /* e.g. ZZ7v6g, 1tnWFu, a7d2e9, d1a2b3 */
    if (hasDigit && (hasUpper || hasLower)) return true;
    if (hasUpper && hasLower && /[A-Z].*[a-z]|[a-z].*[A-Z]/.test(str) && !/^[a-z]+[A-Z][a-z]+$/.test(str)) return true;
    return false;
  }

  function isObfuscatedClass(cls) {
    if (!cls || typeof cls !== 'string') return true;
    if (cls.indexOf('gb-') === 0) return true; // internal GhostBlur state class
    if (cls.length > 64) return true;
    if (WA_SHORT_OBF_RE.test(cls)) return true;
    if (WA_STYLEX_RE.test(cls) && /\d/.test(cls) && /[a-z]/.test(cls)) return true;
    if (CSSINJS_RE.test(cls)) return true;
    if (PURE_HEX_CLASS_RE.test(cls)) return true;
    if (MANY_DIGITS_CLASS_RE.test(cls)) return true;
    if (TAILWIND_VARIANT_RE.test(cls)) return true;
    if (UUID_RE.test(cls)) return true;
    if (looksRandomToken(cls)) return true;
    return false;
  }

  function isSemanticClass(cls) {
    if (isObfuscatedClass(cls)) return false;
    return /^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(cls);
  }

  /* For CSS-modules classes like Discord's `messageListItem-ZZ7v6g`, return the
     stable prefix (`messageListItem`) so we emit `[class*="messageListItem"]`.
     Returns null for ordinary semantic classes or obfuscated hashes. */
  function modulePrefix(cls) {
    if (!cls || isObfuscatedClass(cls)) return null;
    var m = DISCORD_HASHED_RE.exec(cls);
    if (!m) return null;
    var prefix = m[1];
    var suffix = m[2];
    if (isObfuscatedClass(prefix)) return null;
    if (!isHashSuffix(suffix)) return null;
    return prefix;
  }

  function getClassList(el) {
    if (!el) return [];
    if (el.classList && typeof el.classList.length === 'number') {
      var arr = [];
      for (var i = 0; i < el.classList.length; i++) arr.push(el.classList[i]);
      return arr;
    }
    var raw = typeof el.className === 'string' ? el.className : (el.getAttribute ? el.getAttribute('class') : '');
    if (!raw) return [];
    return raw.trim().split(/\s+/).filter(Boolean);
  }

  function getAttr(el, name) {
    if (!el || typeof el.getAttribute !== 'function') return null;
    var val = el.getAttribute(name);
    return val === null || val === undefined ? null : String(val);
  }

  function isStableAttrValue(val) {
    if (!val || typeof val !== 'string') return false;
    var trimmed = val.trim();
    if (!trimmed || trimmed.length > 100) return false;
    if (/[\r\n]/.test(trimmed)) return false;
    if (UUID_RE.test(trimmed)) return false;
    if (/^\d{6,}$/.test(trimmed)) return false;
    if (/^[0-9a-f]{16,}$/i.test(trimmed)) return false;
    if (/^\{.*\}$/.test(trimmed)) return false; // serialized JSON
    return true;
  }

  function isPickerElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (typeof el.hasAttribute === 'function' && el.hasAttribute('data-ghostblur-picker')) return true;
    if (typeof el.closest === 'function') {
      try {
        if (el.closest('[data-ghostblur-picker]')) return true;
      } catch (e) {
        /* ignore */
      }
    }
    return false;
  }

  /* Build a compact single-element token using stable hooks only (no chain). */
  function stableHookFor(el) {
    if (!el || el.nodeType !== 1) return null;
    var tag = (el.tagName || '').toLowerCase();

    // 1) data-testid
    var testId = getAttr(el, 'data-testid');
    if (testId && isStableAttrValue(testId)) {
      return '[data-testid="' + escapeAttrValue(testId.trim()) + '"]';
    }

    // 2) Structural #id
    var id = el.id || getAttr(el, 'id');
    if (id && isStructuralId(id)) {
      return '#' + cssEscape(id.trim());
    }

    // 3) Semantic attributes: aria-label, role, stable data-*
    var ariaLabel = getAttr(el, 'aria-label');
    if (ariaLabel && isStableAttrValue(ariaLabel)) {
      return '[aria-label="' + escapeAttrValue(ariaLabel.trim()) + '"]';
    }

    if (typeof el.attributes === 'object' && el.attributes && typeof el.attributes.length === 'number') {
      for (var a = 0; a < el.attributes.length; a++) {
        var attr = el.attributes[a];
        var name = attr && attr.name;
        if (!name || name.indexOf('data-') !== 0) continue;
        if (name === 'data-testid' || name.indexOf('data-ghostblur') === 0) continue;
        if (name === 'data-reactid' || name.indexOf('data-v-') === 0) continue;
        var val = String(attr.value || '').trim();
        if (!isStableAttrValue(val)) continue;
        // Discord list items carry snowflake suffixes: keep the stable prefix.
        if (name === 'data-list-item-id') {
          var dm = /^([a-zA-Z0-9_-]+___)\d{6,}/.exec(val);
          if (dm) return '[' + name + '^="' + escapeAttrValue(dm[1]) + '"]';
        }
        return '[' + name + '="' + escapeAttrValue(val) + '"]';
      }
    }

    var role = getAttr(el, 'role');
    if (role && isStableAttrValue(role) && tag) {
      return tag + '[role="' + escapeAttrValue(role.trim()) + '"]';
    }

    // 4) Stable CSS-module prefix (e.g. Discord's `messageListItem-ZZ7v6g`)
    //    checked before literal semantic classes so hashed suffixes never leak
    //    into saved selectors; then semantic classes.
    var classes = getClassList(el);
    var sem = [];
    var modPrefix = null;
    for (var c = 0; c < classes.length; c++) {
      var cls = classes[c];
      if (!modPrefix) {
        var pref = modulePrefix(cls);
        if (pref) {
          modPrefix = pref;
          continue;
        }
      }
      if (isSemanticClass(cls) && sem.length < 2) {
        sem.push(cls);
      }
    }
    if (modPrefix) {
      return '[class*="' + escapeAttrValue(modPrefix) + '"]';
    }
    if (sem.length) {
      return '.' + sem.map(cssEscape).join('.');
    }

    return null;
  }

  /**
   * Generate a stable CSS selector for `el`.
   * Priority:
   *   1. [data-testid="..."]
   *   2. #id (structural only)
   *   3. Semantic attributes (aria-label, data-*, tag[role="..."])
   *   4. Semantic classes (obfuscated WA/utility classes rejected)
   *   5. Fallback: parent chain (1–2 levels) + tag
   */
  function buildSelector(el) {
    if (!el || el.nodeType !== 1) return null;
    if (isPickerElement(el)) return null;

    var direct = stableHookFor(el);
    if (direct) return direct;

    // 5) Fallback: tag + parent chain (1–2 levels)
    var tag = (el.tagName || 'div').toLowerCase();
    var chain = [tag];
    var cur = el.parentElement || el.parentNode || null;
    var depth = 0;

    while (cur && cur.nodeType === 1 && depth < 2) {
      var pTag = (cur.tagName || '').toLowerCase();
      if (pTag === 'body' || pTag === 'html') break;
      if (isPickerElement(cur)) break;

      var pHook = stableHookFor(cur);
      if (pHook) {
        chain.unshift(pHook);
        return chain.join(' > ');
      }
      chain.unshift(pTag);
      cur = cur.parentElement || cur.parentNode || null;
      depth++;
    }

    return chain.join(' > ');
  }

  function countMatches(selector) {
    if (!selector || typeof document === 'undefined' || !document.querySelectorAll) return 0;
    try {
      return document.querySelectorAll(selector).length;
    } catch (e) {
      return 0;
    }
  }

  /* ------------------------------------------------------------------ *
   * Runtime state & CSP-proof stylesheet
   * ------------------------------------------------------------------ */

  var active = false;
  var hoveredEl = null;
  var selectedEl = null;
  var currentSelector = null;
  var multiQueue = []; // [{ el, selector }]
  var boxEl = null;
  var labelEl = null;
  var marksEl = null;
  var barEl = null;
  var statusEl = null;
  var addBtn = null;
  var parentBtn = null;
  var cancelBtn = null;
  var urlInputEl = null;
  var urlSubBtn = null;
  var pickerSheet = null;
  var pickerStyleEl = null;
  var savedTimer = null;
  var boundHandlers = null;

  var PICKER_CSS = [
    'html.gb-picking, html.gb-picking * {',
    '  cursor: crosshair !important;',
    '}',
    'html.gb-picking [data-ghostblur-picker="bar"],',
    'html.gb-picking [data-ghostblur-picker="bar"] * {',
    '  cursor: default !important;',
    '}',
    'html.gb-picking #gb-picker-url {',
    '  cursor: text !important;',
    '}',
    '[data-ghostblur-picker="marks"] {',
    '  position: fixed;',
    '  inset: 0;',
    '  z-index: 2147483644;',
    '  pointer-events: none;',
    '}',
    '.gb-pk-mark {',
    '  position: fixed;',
    '  box-sizing: border-box;',
    '  border: 2px solid #22c55e;',
    '  background: rgba(34, 197, 94, 0.14);',
    '  border-radius: 3px;',
    '  pointer-events: none;',
    '}',
    '.gb-pk-mark-num {',
    '  position: absolute;',
    '  top: -10px;',
    '  right: -10px;',
    '  min-width: 18px;',
    '  height: 18px;',
    '  padding: 0 4px;',
    '  border-radius: 999px;',
    '  background: #16a34a;',
    '  color: #ffffff;',
    '  font-family: "Segoe UI", system-ui, -apple-system, Roboto, sans-serif;',
    '  font-size: 10px;',
    '  font-weight: 700;',
    '  line-height: 18px;',
    '  text-align: center;',
    '  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);',
    '}',
    'html.gb-picking [data-ghostblur-picker="bar"] button:not(:disabled) {',
    '  cursor: pointer !important;',
    '}',
    '#gb-picker-box {',
    '  position: fixed;',
    '  z-index: 2147483646;',
    '  pointer-events: none;',
    '  box-sizing: border-box;',
    '  border: 2px solid #6d7cff;',
    '  background: rgba(109, 124, 255, 0.14);',
    '  border-radius: 4px;',
    '  transition: top 0.04s linear, left 0.04s linear, width 0.04s linear, height 0.04s linear;',
    '}',
    '#gb-picker-box[hidden] { display: none !important; }',
    '#gb-picker-label {',
    '  position: fixed;',
    '  z-index: 2147483647;',
    '  pointer-events: none;',
    '  display: flex;',
    '  align-items: center;',
    '  gap: 8px;',
    '  max-width: min(460px, calc(100vw - 16px));',
    '  padding: 5px 9px;',
    '  border-radius: 7px;',
    '  background: #171a2e;',
    '  color: #eef1ff;',
    '  border: 1px solid #3c4478;',
    '  box-shadow: 0 6px 20px rgba(5, 7, 20, 0.55);',
    '  font-family: "Segoe UI", system-ui, -apple-system, Roboto, sans-serif;',
    '  font-size: 12px;',
    '  line-height: 1.35;',
    '}',
    '#gb-picker-label[hidden] { display: none !important; }',
    '#gb-picker-label .gb-pk-sel {',
    '  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;',
    '  font-size: 11.5px;',
    '  color: #c7d2fe;',
    '  overflow: hidden;',
    '  text-overflow: ellipsis;',
    '  white-space: nowrap;',
    '}',
    '#gb-picker-label .gb-pk-count {',
    '  flex: 0 0 auto;',
    '  padding: 1px 7px;',
    '  border-radius: 999px;',
    '  background: rgba(109, 124, 255, 0.24);',
    '  color: #eef1ff;',
    '  font-size: 11px;',
    '  font-weight: 700;',
    '}',
    '#gb-picker-bar {',
    '  position: fixed;',
    '  bottom: 16px;',
    '  left: 50%;',
    '  transform: translateX(-50%);',
    '  z-index: 2147483647;',
    '  pointer-events: auto;',
    '  display: flex;',
    '  flex-direction: column;',
    '  gap: 7px;',
    '  width: max-content;',
    '  max-width: calc(100vw - 24px);',
    '  padding: 8px 12px;',
    '  border-radius: 11px;',
    '  background: #171a2e;',
    '  color: #eef1ff;',
    '  border: 1px solid #2c3260;',
    '  box-shadow: 0 10px 30px rgba(5, 7, 20, 0.65);',
    '  font-family: "Segoe UI", system-ui, -apple-system, Roboto, sans-serif;',
    '  font-size: 12px;',
    '  line-height: 1.3;',
    '}',
    '#gb-picker-bar .gb-pk-url-row {',
    '  display: flex;',
    '  align-items: center;',
    '  gap: 6px;',
    '  padding-bottom: 6px;',
    '  border-bottom: 1px solid #262c52;',
    '  min-width: 0;',
    '}',
    '#gb-picker-bar .gb-pk-url-label {',
    '  flex: 0 0 auto;',
    '  font-size: 11px;',
    '  font-weight: 700;',
    '  color: #9aa2cd;',
    '  letter-spacing: 0.03em;',
    '}',
    '#gb-picker-bar .gb-pk-url-input {',
    '  flex: 1 1 220px;',
    '  min-width: 120px;',
    '  padding: 4px 8px;',
    '  border-radius: 6px;',
    '  border: 1px solid #2c3260;',
    '  background: #0f1224;',
    '  color: #eef1ff;',
    '  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;',
    '  font-size: 11.5px;',
    '  line-height: 1.3;',
    '  outline: none;',
    '}',
    '#gb-picker-bar .gb-pk-url-input:focus {',
    '  border-color: #6d7cff;',
    '}',
    '#gb-picker-bar .gb-pk-url-input::placeholder {',
    '  color: #6b73a0;',
    '}',
    '#gb-picker-bar .gb-pk-btn.gb-pk-active {',
    '  border-color: #6d7cff;',
    '  background: rgba(109, 124, 255, 0.28);',
    '  color: #dbe3ff;',
    '}',
    '#gb-picker-bar .gb-pk-main-row {',
    '  display: flex;',
    '  align-items: center;',
    '  gap: 10px;',
    '  min-width: 0;',
    '}',
    '#gb-picker-bar .gb-pk-status {',
    '  color: #c5caeb;',
    '  max-width: 340px;',
    '  overflow: hidden;',
    '  text-overflow: ellipsis;',
    '  white-space: nowrap;',
    '}',
    '#gb-picker-bar .gb-pk-status.gb-pk-saved {',
    '  color: #34d399;',
    '  font-weight: 600;',
    '}',
    '#gb-picker-bar .gb-pk-actions {',
    '  display: flex;',
    '  align-items: center;',
    '  gap: 6px;',
    '  flex: 0 0 auto;',
    '}',
    '#gb-picker-bar .gb-pk-btn {',
    '  appearance: none;',
    '  border: 1px solid #2c3260;',
    '  background: #242a4e;',
    '  color: #eef1ff;',
    '  border-radius: 7px;',
    '  padding: 5px 10px;',
    '  font-family: inherit;',
    '  font-size: 12px;',
    '  font-weight: 600;',
    '}',
    '#gb-picker-bar .gb-pk-btn:hover:not(:disabled) {',
    '  background: #2f3766;',
    '}',
    '#gb-picker-bar .gb-pk-btn:disabled {',
    '  opacity: 0.45;',
    '  cursor: not-allowed;',
    '}',
    '#gb-picker-bar .gb-pk-primary {',
    '  border-color: transparent;',
    '  background: linear-gradient(135deg, #6d7cff, #8b5cf6);',
    '  color: #ffffff;',
    '}',
    '#gb-picker-bar .gb-pk-primary:hover:not(:disabled) {',
    '  background: linear-gradient(135deg, #7c8aff, #976df8);',
    '}',
    '#gb-picker-bar .gb-pk-cancel {',
    '  border-color: rgba(248, 113, 113, 0.45);',
    '  color: #fca5a5;',
    '}',
    '#gb-picker-panel {',
    '  position: fixed;',
    '  right: 16px;',
    '  bottom: 16px;',
    '  z-index: 2147483645;',
    '  display: flex;',
    '  flex-direction: column;',
    '  align-items: flex-end;',
    '  gap: 6px;',
    '  pointer-events: none;',
    '  font-family: "Segoe UI", system-ui, -apple-system, Roboto, sans-serif;',
    '  font-size: 12px;',
    '  line-height: 1.3;',
    '}',
    '#gb-picker-panel[hidden] { display: none !important; }',
    '#gb-picker-panel[data-panel-anchor="left"] {',
    '  align-items: flex-start;',
    '}',
    '#gb-picker-panel.gb-pkp-drawer-below {',
    '  flex-direction: column-reverse;',
    '}',
    '#gb-picker-panel .gb-pkp-dock, #gb-picker-panel .gb-pkp-drawer {',
    '  pointer-events: auto;',
    '}',
    '#gb-picker-panel .gb-pkp-dock {',
    '  display: flex;',
    '  align-items: center;',
    '  gap: 4px;',
    '  padding: 5px 6px;',
    '  border-radius: 999px;',
    '  background: #171a2e;',
    '  color: #eef1ff;',
    '  border: 1px solid #2c3260;',
    '  box-shadow: 0 8px 24px rgba(5, 7, 20, 0.55);',
    '  user-select: none;',
    '}',
    '#gb-picker-panel.gb-pkp-draggable .gb-pkp-dock {',
    '  cursor: grab;',
    '}',
    '#gb-picker-panel.gb-pkp-draggable.gb-pkp-dragging .gb-pkp-dock {',
    '  cursor: grabbing;',
    '}',
    '#gb-picker-panel .gb-pkp-grip {',
    '  display: none;',
    '  padding: 0 3px 0 5px;',
    '  color: #9aa2cd;',
    '  font-size: 12px;',
    '  letter-spacing: -1px;',
    '  line-height: 1;',
    '}',
    '#gb-picker-panel.gb-pkp-draggable .gb-pkp-grip {',
    '  display: inline-block;',
    '}',
    '#gb-picker-panel .gb-pkp-btn {',
    '  appearance: none;',
    '  border: none;',
    '  background: transparent;',
    '  color: #eef1ff;',
    '  border-radius: 999px;',
    '  padding: 4px 8px;',
    '  font-family: inherit;',
    '  font-size: 12px;',
    '  font-weight: 600;',
    '  display: inline-flex;',
    '  align-items: center;',
    '  gap: 5px;',
    '  cursor: pointer;',
    '}',
    '#gb-picker-panel.gb-pkp-draggable .gb-pkp-btn {',
    '  cursor: grab;',
    '}',
    '#gb-picker-panel.gb-pkp-draggable.gb-pkp-dragging .gb-pkp-btn {',
    '  cursor: grabbing;',
    '}',
    '#gb-picker-panel .gb-pkp-btn:hover {',
    '  background: #242a4e;',
    '}',
    '#gb-picker-panel .gb-pkp-launch {',
    '  background: linear-gradient(135deg, #6d7cff, #8b5cf6);',
    '  color: #ffffff;',
    '  padding: 5px 11px;',
    '}',
    '#gb-picker-panel .gb-pkp-launch:hover {',
    '  background: linear-gradient(135deg, #7c8aff, #976df8);',
    '}',
    '#gb-picker-panel .gb-pkp-count {',
    '  background: rgba(109, 124, 255, 0.22);',
    '  color: #c7d2fe;',
    '  padding: 3px 8px;',
    '  font-variant-numeric: tabular-nums;',
    '}',
    '#gb-picker-panel .gb-pkp-dismiss {',
    '  padding: 3px 7px;',
    '  color: #9aa2cd;',
    '}',
    '#gb-picker-panel .gb-pkp-drawer {',
    '  width: min(300px, calc(100vw - 32px));',
    '  border-radius: 11px;',
    '  background: #171a2e;',
    '  color: #eef1ff;',
    '  border: 1px solid #2c3260;',
    '  box-shadow: 0 10px 30px rgba(5, 7, 20, 0.65);',
    '  overflow: hidden;',
    '}',
    '#gb-picker-panel .gb-pkp-drawer[hidden] { display: none !important; }',
    '#gb-picker-panel .gb-pkp-head {',
    '  display: flex;',
    '  align-items: center;',
    '  justify-content: space-between;',
    '  padding: 8px 11px;',
    '  border-bottom: 1px solid #2c3260;',
    '  font-weight: 700;',
    '  color: #c5caeb;',
    '}',
    '#gb-picker-panel .gb-pkp-list {',
    '  max-height: 200px;',
    '  overflow-y: auto;',
    '  padding: 6px;',
    '  display: flex;',
    '  flex-direction: column;',
    '  gap: 4px;',
    '}',
    '#gb-picker-panel .gb-pkp-empty {',
    '  padding: 8px 6px;',
    '  color: #9aa2cd;',
    '  font-size: 11.5px;',
    '}',
    '#gb-picker-panel .gb-pkp-item {',
    '  display: flex;',
    '  align-items: center;',
    '  gap: 6px;',
    '  padding: 5px 7px;',
    '  border-radius: 6px;',
    '  background: #1d2140;',
    '}',
    '#gb-picker-panel .gb-pkp-url {',
    '  flex: 0 0 auto;',
    '  max-width: 96px;',
    '  overflow: hidden;',
    '  text-overflow: ellipsis;',
    '  white-space: nowrap;',
    '  padding: 1px 5px;',
    '  border-radius: 4px;',
    '  background: rgba(109, 124, 255, 0.24);',
    '  color: #c7d2fe;',
    '  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;',
    '  font-size: 10px;',
    '}',
    '#gb-picker-panel .gb-pkp-code {',
    '  flex: 1 1 auto;',
    '  min-width: 0;',
    '  overflow: hidden;',
    '  text-overflow: ellipsis;',
    '  white-space: nowrap;',
    '  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;',
    '  font-size: 11px;',
    '  color: #c7d2fe;',
    '}',
    '#gb-picker-panel .gb-pkp-rm {',
    '  flex: 0 0 auto;',
    '  appearance: none;',
    '  border: 1px solid rgba(248, 113, 113, 0.4);',
    '  background: transparent;',
    '  color: #fca5a5;',
    '  border-radius: 5px;',
    '  padding: 1px 6px;',
    '  cursor: pointer;',
    '  font-size: 12px;',
    '  line-height: 1.2;',
    '}',
    '#gb-picker-panel .gb-pkp-rm:hover {',
    '  background: rgba(248, 113, 113, 0.16);',
    '}'
  ].join('\n');

  function injectPickerStyles() {
    try {
      if (typeof CSSStyleSheet === 'function' && document.adoptedStyleSheets) {
        if (!pickerSheet) pickerSheet = new CSSStyleSheet();
        if (document.adoptedStyleSheets.indexOf(pickerSheet) === -1) {
          document.adoptedStyleSheets = document.adoptedStyleSheets.concat([pickerSheet]);
        }
        pickerSheet.replaceSync(PICKER_CSS);
        removePickerStyleEl();
        return;
      }
    } catch (e) {
      /* fall through to <style> */
    }
    if (!pickerStyleEl) {
      pickerStyleEl = document.createElement('style');
      pickerStyleEl.setAttribute('data-ghostblur-picker', 'style');
    }
    pickerStyleEl.textContent = PICKER_CSS;
    if (!pickerStyleEl.parentNode) {
      (document.head || document.documentElement).appendChild(pickerStyleEl);
    }
  }

  function removePickerStyleEl() {
    if (pickerStyleEl && pickerStyleEl.parentNode) {
      pickerStyleEl.parentNode.removeChild(pickerStyleEl);
    }
    pickerStyleEl = null;
  }

  function removePickerStyles(force) {
    if (!force && (active || panelEl)) return;
    if (pickerSheet && document.adoptedStyleSheets) {
      try {
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter(function (s) {
          return s !== pickerSheet;
        });
      } catch (e) {
        /* ignore */
      }
    }
    removePickerStyleEl();
  }

  /* ------------------------------------------------------------------ *
   * Overlay & toolbar DOM
   * ------------------------------------------------------------------ */

  function currentPathForFilter() {
    try {
      var path = location.pathname || '/';
      if (path === '/' && location.hash) return location.hash;
      return path + (location.search || '');
    } catch (e) {
      return '/';
    }
  }

  function currentUrlFilterValue() {
    if (!urlInputEl) return '';
    return typeof D !== 'undefined' && D && typeof D.normalizeUrlPattern === 'function'
      ? D.normalizeUrlPattern(urlInputEl.value)
      : String(urlInputEl.value || '').trim();
  }

  function syncUrlSubButton() {
    if (!urlSubBtn || !urlInputEl) return;
    var val = String(urlInputEl.value || '').trim();
    urlSubBtn.classList.toggle('gb-pk-active', val.slice(-2) === '/*');
  }

  function createOverlayElements() {
    boxEl = document.createElement('div');
    boxEl.id = 'gb-picker-box';
    boxEl.setAttribute('data-ghostblur-picker', 'box');
    boxEl.hidden = true;

    labelEl = document.createElement('div');
    labelEl.id = 'gb-picker-label';
    labelEl.setAttribute('data-ghostblur-picker', 'label');
    labelEl.hidden = true;

    var selSpan = document.createElement('span');
    selSpan.className = 'gb-pk-sel';
    var countSpan = document.createElement('span');
    countSpan.className = 'gb-pk-count';
    labelEl.appendChild(selSpan);
    labelEl.appendChild(countSpan);

    marksEl = document.createElement('div');
    marksEl.setAttribute('data-ghostblur-picker', 'marks');

    barEl = document.createElement('div');
    barEl.id = 'gb-picker-bar';
    barEl.setAttribute('data-ghostblur-picker', 'bar');
    barEl.setAttribute('role', 'toolbar');

    // Optional URL filter row
    var urlRow = document.createElement('div');
    urlRow.className = 'gb-pk-url-row';

    var urlLabel = document.createElement('span');
    urlLabel.className = 'gb-pk-url-label';
    urlLabel.textContent = t('picker.urlLabel');

    urlInputEl = document.createElement('input');
    urlInputEl.type = 'text';
    urlInputEl.id = 'gb-picker-url';
    urlInputEl.className = 'gb-pk-url-input';
    urlInputEl.setAttribute('spellcheck', 'false');
    urlInputEl.setAttribute('autocomplete', 'off');
    urlInputEl.setAttribute('placeholder', t('picker.urlPlaceholder'));
    urlInputEl.addEventListener('input', syncUrlSubButton);
    urlInputEl.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        urlInputEl.blur();
      }
    });

    var useUrlBtn = document.createElement('button');
    useUrlBtn.type = 'button';
    useUrlBtn.className = 'gb-pk-btn';
    useUrlBtn.setAttribute('data-picker-action', 'use-url');
    useUrlBtn.textContent = t('picker.useCurrentUrl');
    useUrlBtn.setAttribute('title', t('picker.useCurrentUrlTitle'));

    urlSubBtn = document.createElement('button');
    urlSubBtn.type = 'button';
    urlSubBtn.className = 'gb-pk-btn';
    urlSubBtn.setAttribute('data-picker-action', 'url-sub');
    urlSubBtn.textContent = t('picker.urlSubpath');
    urlSubBtn.setAttribute('title', t('picker.urlSubpathTitle'));

    urlRow.appendChild(urlLabel);
    urlRow.appendChild(urlInputEl);
    urlRow.appendChild(useUrlBtn);
    urlRow.appendChild(urlSubBtn);

    // Main status & action row
    var mainRow = document.createElement('div');
    mainRow.className = 'gb-pk-main-row';

    statusEl = document.createElement('span');
    statusEl.className = 'gb-pk-status';
    statusEl.textContent = t('picker.hint');

    var actions = document.createElement('div');
    actions.className = 'gb-pk-actions';

    addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'gb-pk-btn gb-pk-primary';
    addBtn.setAttribute('data-picker-action', 'add');
    addBtn.textContent = t('picker.add');
    addBtn.disabled = true;

    parentBtn = document.createElement('button');
    parentBtn.type = 'button';
    parentBtn.className = 'gb-pk-btn';
    parentBtn.setAttribute('data-picker-action', 'parent');
    parentBtn.textContent = t('picker.parent');
    parentBtn.disabled = true;

    var doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'gb-pk-btn';
    doneBtn.setAttribute('data-picker-action', 'done');
    doneBtn.textContent = t('picker.done');

    cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'gb-pk-btn gb-pk-cancel';
    cancelBtn.setAttribute('data-picker-action', 'cancel');
    cancelBtn.textContent = t('picker.cancel');

    actions.appendChild(addBtn);
    actions.appendChild(parentBtn);
    actions.appendChild(doneBtn);
    actions.appendChild(cancelBtn);
    mainRow.appendChild(statusEl);
    mainRow.appendChild(actions);

    barEl.appendChild(urlRow);
    barEl.appendChild(mainRow);

    // Prevent toolbar interactions & typing from bubbling up to the host page
    // (bubble phase so clicks still reach the toolbar buttons first).
    var stopBar = function (e) {
      e.stopPropagation();
    };
    barEl.addEventListener('pointerdown', stopBar, false);
    barEl.addEventListener('mousedown', stopBar, false);
    barEl.addEventListener('mouseup', stopBar, false);
    barEl.addEventListener('click', stopBar, false);
    barEl.addEventListener('keyup', stopBar, false);
    barEl.addEventListener('keypress', stopBar, false);

    useUrlBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (urlInputEl) {
        urlInputEl.value = currentPathForFilter();
        syncUrlSubButton();
      }
    });
    urlSubBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (!urlInputEl) return;
      var cur = String(urlInputEl.value || '').trim();
      if (!cur) cur = currentPathForFilter();
      if (cur.slice(-2) === '/*') {
        urlInputEl.value = cur.slice(0, -2);
      } else if (cur.slice(-1) === '/') {
        urlInputEl.value = cur + '*';
      } else {
        urlInputEl.value = cur + '/*';
      }
      syncUrlSubButton();
    });
    addBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      addCurrent();
    });
    parentBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      selectParent();
    });
    doneBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      stop();
    });
    cancelBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      stop();
    });

    var host = document.body || document.documentElement;
    host.appendChild(marksEl);
    host.appendChild(boxEl);
    host.appendChild(labelEl);
    host.appendChild(barEl);
  }

  function destroyOverlayElements() {
    if (boxEl && boxEl.parentNode) boxEl.parentNode.removeChild(boxEl);
    if (labelEl && labelEl.parentNode) labelEl.parentNode.removeChild(labelEl);
    if (marksEl && marksEl.parentNode) marksEl.parentNode.removeChild(marksEl);
    if (barEl && barEl.parentNode) barEl.parentNode.removeChild(barEl);
    boxEl = null;
    labelEl = null;
    marksEl = null;
    barEl = null;
    statusEl = null;
    addBtn = null;
    parentBtn = null;
    cancelBtn = null;
    urlInputEl = null;
    urlSubBtn = null;
  }

  function renderQueueMarks() {
    if (!marksEl) return;
    marksEl.textContent = '';
    for (var i = 0; i < multiQueue.length; i++) {
      var item = multiQueue[i];
      if (!item || !item.el || !item.el.isConnected || !item.el.getBoundingClientRect) continue;
      var rect = item.el.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) continue;
      var box = document.createElement('div');
      box.className = 'gb-pk-mark';
      box.style.top = rect.top + 'px';
      box.style.left = rect.left + 'px';
      box.style.width = rect.width + 'px';
      box.style.height = rect.height + 'px';
      var badge = document.createElement('span');
      badge.className = 'gb-pk-mark-num';
      badge.textContent = String(i + 1);
      box.appendChild(badge);
      marksEl.appendChild(box);
    }
  }

  /* ------------------------------------------------------------------ *
   * Target resolution & UI updates
   * ------------------------------------------------------------------ */

  function activeElement() {
    return selectedEl || hoveredEl;
  }

  function canSelect(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el === document.documentElement || el === document.body) return false;
    if (isPickerElement(el)) return false;
    return true;
  }

  function canMoveToParent(el) {
    if (!el) return false;
    var p = el.parentElement;
    return canSelect(p);
  }

  function findTargetAt(clientX, clientY, fallbackTarget) {
    var el = null;
    if (typeof document.elementFromPoint === 'function' && typeof clientX === 'number' && typeof clientY === 'number') {
      el = document.elementFromPoint(clientX, clientY);
    }
    if (!el) el = fallbackTarget;
    while (el && el.nodeType !== 1) {
      el = el.parentElement;
    }
    return canSelect(el) ? el : null;
  }

  function positionOverlay(el) {
    if (!boxEl || !labelEl) return;
    if (!el || !el.getBoundingClientRect) {
      boxEl.hidden = true;
      labelEl.hidden = true;
      return;
    }
    var rect = el.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      boxEl.hidden = true;
      labelEl.hidden = true;
      return;
    }

    boxEl.hidden = false;
    boxEl.style.top = rect.top + 'px';
    boxEl.style.left = rect.left + 'px';
    boxEl.style.width = rect.width + 'px';
    boxEl.style.height = rect.height + 'px';

    var selSpan = labelEl.querySelector('.gb-pk-sel');
    var countSpan = labelEl.querySelector('.gb-pk-count');
    var matches = countMatches(currentSelector);
    if (selSpan) selSpan.textContent = currentSelector || '';
    if (countSpan) countSpan.textContent = t('picker.matches', { count: matches });

    labelEl.hidden = false;
    var lw = labelEl.offsetWidth || 180;
    var lh = labelEl.offsetHeight || 26;
    var top = rect.top - lh - 6;
    if (top < 8) top = rect.bottom + 6;
    var left = rect.left;
    if (left + lw > window.innerWidth - 8) left = window.innerWidth - lw - 8;
    if (left < 8) left = 8;

    labelEl.style.top = Math.round(top) + 'px';
    labelEl.style.left = Math.round(left) + 'px';
  }

  function updateSelectionUI() {
    var hasQueue = multiQueue.length > 0;
    var el = activeElement();
    currentSelector = el ? buildSelector(el) : null;
    positionOverlay(el);
    renderQueueMarks();
    if (addBtn) {
      addBtn.textContent = hasQueue ? t('picker.saveQueue', { count: multiQueue.length }) : t('picker.add');
      addBtn.disabled = hasQueue ? false : !currentSelector;
    }
    if (parentBtn) {
      var parentTarget = hasQueue ? multiQueue[multiQueue.length - 1].el : el;
      parentBtn.disabled = !canMoveToParent(parentTarget);
    }
    syncUrlSubButton();
  }

  function flashStatus(text) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.classList.add('gb-pk-saved');
    clearTimeout(savedTimer);
    savedTimer = setTimeout(function () {
      if (statusEl) {
        statusEl.textContent = t('picker.hint');
        statusEl.classList.remove('gb-pk-saved');
      }
    }, 3000);
  }

  /* ------------------------------------------------------------------ *
   * Save selector into built-in sites or customSites (deduped + validated)
   * ------------------------------------------------------------------ */

  function currentSiteInfo() {
    if (!D) return null;
    try {
      if (typeof D.resolveSite === 'function') {
        var resolved = D.resolveSite(location.href, latestSettings);
        if (resolved && resolved.id) {
          return { id: resolved.id, isBuiltIn: !!resolved.isBuiltIn, meta: resolved.meta };
        }
        if (resolved && resolved.candidate) {
          return { id: resolved.candidate.id, isBuiltIn: false, meta: null };
        }
      }
      if (typeof D.siteFromUrl === 'function') {
        var builtIn = D.siteFromUrl(location.href);
        if (builtIn) return { id: builtIn, isBuiltIn: true, meta: D.SITES && D.SITES[builtIn] };
      }
      if (typeof D.parseSiteInput === 'function') {
        var parsed = D.parseSiteInput(location.href);
        if (parsed) return { id: parsed.id, isBuiltIn: false, meta: null };
      }
    } catch (e) {
      return null;
    }
    return null;
  }

  function currentSite() {
    var info = currentSiteInfo();
    return info ? info.id : null;
  }

  function isTooBroadSelector(selector) {
    var s = String(selector || '').trim().toLowerCase();
    if (!s || s === 'html' || s === 'body' || s === '*' || s === ':root') return true;
    if (typeof document === 'undefined' || !document.body) return false;
    var matches = countMatches(selector);
    if (matches <= 0) return false;
    // Exclude GhostBlur's own picker overlay/panel nodes from the denominator
    // so full-page SPA wrappers (#root, #__next, main) are accurately detected.
    var all = document.body.querySelectorAll('*');
    var pageTotal = 0;
    for (var i = 0; i < all.length; i++) {
      var node = all[i];
      if (node.closest && node.closest('[data-ghostblur-picker]')) continue;
      pageTotal++;
    }
    if (pageTotal >= 10 && matches / pageTotal >= 0.85) return true;
    // Also reject a sole top-level app wrapper child of <body>.
    if (matches === 1) {
      try {
        var el = document.querySelector(selector);
        if (el && el.parentElement === document.body) {
          var nonPickerChildren = 0;
          for (var j = 0; j < document.body.children.length; j++) {
            var ch = document.body.children[j];
            if (ch.tagName === 'SCRIPT' || ch.tagName === 'STYLE') continue;
            if (ch.hasAttribute && ch.hasAttribute('data-ghostblur-picker')) continue;
            nonPickerChildren++;
          }
          if (nonPickerChildren === 1) return true;
        }
      } catch (e) {
        /* ignore */
      }
    }
    return false;
  }

  function isValidCssSelector(selector) {
    if (!selector || typeof selector !== 'string') return false;
    if (typeof D !== 'undefined' && D && typeof D.parseSelectorLine === 'function') {
      return D.parseSelectorLine(selector).valid;
    }
    if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
      try {
        document.querySelector(selector);
        return true;
      } catch (e) {
        return false;
      }
    }
    return true;
  }

  function formatEntryLine(selector, urlPattern) {
    if (typeof D !== 'undefined' && D && typeof D.formatSelectorLine === 'function') {
      return D.formatSelectorLine(selector, urlPattern);
    }
    return selector;
  }

  function normalizeEntryKey(line) {
    if (typeof D !== 'undefined' && D && typeof D.parseSelectorLine === 'function') {
      var parsed = D.parseSelectorLine(line);
      return parsed.valid ? parsed.formatted : line;
    }
    return line;
  }

  function saveBatchToSite(items, urlPattern, callback) {
    var info = currentSiteInfo();
    var site = info ? info.id : null;
    if (!site || !D || typeof D.updateSettings !== 'function') {
      if (typeof callback === 'function') callback(null, { added: false, reason: 'no-site', savedCount: 0, duplicateCount: 0, limitSkipped: 0 });
      return;
    }
    var maxLen = D.MAX_EXTRA_SELECTORS || 4000;
    var formattedItems = [];
    for (var i = 0; i < items.length; i++) {
      var sel = items[i] && items[i].selector;
      if (!sel) continue;
      formattedItems.push({
        selector: sel,
        formatted: formatEntryLine(sel, urlPattern)
      });
    }
    if (!formattedItems.length) {
      if (typeof callback === 'function') callback(null, { added: false, reason: 'invalid', savedCount: 0, duplicateCount: 0, limitSkipped: 0 });
      return;
    }

    var outcome = {
      added: false,
      reason: 'duplicate',
      inactive: false,
      savedCount: 0,
      duplicateCount: 0,
      limitSkipped: 0,
      savedSelectors: []
    };

    D.updateSettings(function (s) {
      var isBuiltIn = info.isBuiltIn || (typeof D.isBuiltInSite === 'function' && D.isBuiltInSite(site));
      var container = isBuiltIn ? (s.sites || (s.sites = {})) : (s.customSites || (s.customSites = {}));
      var fallbackOrigin = (typeof location !== 'undefined' && location.origin && location.origin !== 'null')
        ? location.origin
        : ('https://' + site);
      if (!container[site]) {
        container[site] = isBuiltIn
          ? { enabled: true, strength: 0, extraSelectors: '' }
          : { origin: (info.meta && info.meta.origin) || fallbackOrigin, enabled: true, strength: 0, extraSelectors: '' };
      }
      var existing = String(container[site].extraSelectors || '')
        .split('\n')
        .map(function (line) { return line.trim(); })
        .filter(Boolean);
      var seen = {};
      for (var j = 0; j < existing.length; j++) {
        seen[normalizeEntryKey(existing[j])] = true;
      }

      var nextLines = existing.slice();
      var savedCount = 0;
      var duplicateCount = 0;
      var limitSkipped = 0;
      var savedSelectors = [];

      for (var k = 0; k < formattedItems.length; k++) {
        var entry = formattedItems[k];
        var key = normalizeEntryKey(entry.formatted);
        if (seen[key]) {
          duplicateCount++;
          continue;
        }
        var candidateText = nextLines.concat([entry.formatted]).join('\n');
        if (candidateText.length > maxLen) {
          limitSkipped++;
          continue;
        }
        nextLines.push(entry.formatted);
        seen[key] = true;
        savedCount++;
        savedSelectors.push(entry.formatted);
      }

      if (savedCount > 0) {
        container[site].extraSelectors = nextLines.join('\n');
      }
      var siteActive = !!(s.enabled && container[site].enabled !== false);
      outcome = {
        added: savedCount > 0,
        reason: savedCount > 0 ? 'added' : (limitSkipped > 0 ? 'limit' : 'duplicate'),
        inactive: !siteActive,
        savedCount: savedCount,
        duplicateCount: duplicateCount,
        limitSkipped: limitSkipped,
        savedSelectors: savedSelectors
      };
      return s;
    }, function (saved) {
      if (typeof callback === 'function') callback(saved, outcome);
    });
  }

  function addSelectorToSite(selector, callback) {
    if (isTooBroadSelector(selector)) {
      if (typeof callback === 'function') callback(null, { added: false, reason: 'too-broad' });
      return;
    }
    if (!isValidCssSelector(selector)) {
      if (typeof callback === 'function') callback(null, { added: false, reason: 'invalid' });
      return;
    }
    saveBatchToSite([{ el: null, selector: selector }], '', callback);
  }

  /* ------------------------------------------------------------------ *
   * Public actions: start / stop / selectParent / addCurrent
   * ------------------------------------------------------------------ */

  function addCurrent(callback) {
    var batchItems = [];
    if (multiQueue.length > 0) {
      for (var i = 0; i < multiQueue.length; i++) {
        if (multiQueue[i] && multiQueue[i].selector) {
          batchItems.push({ el: multiQueue[i].el, selector: multiQueue[i].selector });
        }
      }
    } else {
      var el = activeElement();
      var sel = el ? buildSelector(el) : currentSelector;
      if (!sel) return null;
      if (isTooBroadSelector(sel)) {
        flashStatus(t('picker.tooBroad'));
        if (typeof callback === 'function') callback(null, { added: false, reason: 'too-broad' });
        return sel;
      }
      if (!isValidCssSelector(sel)) {
        flashStatus(t('picker.invalidSelector'));
        if (typeof callback === 'function') callback(null, { added: false, reason: 'invalid' });
        return sel;
      }
      currentSelector = sel;
      batchItems.push({ el: el, selector: sel });
    }

    if (!batchItems.length) return null;
    var firstSelector = batchItems[0].selector;
    var urlPattern = currentUrlFilterValue();

    saveBatchToSite(batchItems, urlPattern, function (saved, result) {
      if (result && result.added) {
        multiQueue = [];
        selectedEl = null;
        var labelSel = (result.savedSelectors && result.savedSelectors[0]) || firstSelector;
        if (batchItems.length > 1) {
          if (result.limitSkipped > 0) {
            flashStatus(t('picker.savedBatchLimit', { saved: result.savedCount, skipped: result.limitSkipped }));
          } else if (result.duplicateCount > 0) {
            flashStatus(t('picker.savedBatchDetail', { saved: result.savedCount, skipped: result.duplicateCount }));
          } else {
            flashStatus(t('picker.savedBatch', { saved: result.savedCount }));
          }
        } else if (result.inactive) {
          flashStatus(t('picker.savedInactive', { selector: labelSel }));
        } else {
          flashStatus(t('picker.saved', { selector: labelSel }));
        }
      } else if (result && result.reason === 'limit') {
        flashStatus(t('picker.limitReached'));
      } else if (result && result.reason === 'duplicate') {
        if (batchItems.length > 1) {
          flashStatus(t('picker.allDuplicates'));
        } else {
          flashStatus(t('picker.duplicate', { selector: firstSelector }));
        }
      } else if (result && result.reason === 'invalid') {
        flashStatus(t('picker.invalidSelector'));
      }
      updateSelectionUI();
      if (typeof callback === 'function') callback(firstSelector, saved, result);
    });
    return firstSelector;
  }

  function selectParent() {
    if (multiQueue.length > 0) {
      var last = multiQueue[multiQueue.length - 1];
      if (!last || !canMoveToParent(last.el)) return null;
      var parentEl = last.el.parentElement;
      var nextSel = buildSelector(parentEl);
      if (!nextSel || isTooBroadSelector(nextSel)) {
        flashStatus(t('picker.tooBroad'));
        return null;
      }
      last.el = parentEl;
      last.selector = nextSel;
      selectedEl = parentEl;
      updateSelectionUI();
      flashStatus(t('picker.queued', { index: multiQueue.length, selector: nextSel, count: multiQueue.length }));
      return parentEl;
    }
    var el = activeElement();
    if (!canMoveToParent(el)) return null;
    selectedEl = el.parentElement;
    updateSelectionUI();
    return selectedEl;
  }

  function onMouseMove(e) {
    var target = findTargetAt(e.clientX, e.clientY, e.target);
    if (!target || target === hoveredEl) return;
    hoveredEl = target;
    if (!selectedEl) {
      updateSelectionUI();
    }
  }

  function onClick(e) {
    if (barEl && barEl.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    var target = findTargetAt(e.clientX, e.clientY, e.target);
    if (!target) return;

    // Toggle off if the clicked element is already in the multi-pick queue.
    for (var i = 0; i < multiQueue.length; i++) {
      if (multiQueue[i].el === target) {
        var removed = multiQueue.splice(i, 1)[0];
        selectedEl = null;
        updateSelectionUI();
        flashStatus(t('picker.unqueued', { selector: removed.selector, count: multiQueue.length }));
        return;
      }
    }

    var sel = buildSelector(target);
    if (!sel) return;
    if (isTooBroadSelector(sel)) {
      flashStatus(t('picker.tooBroad'));
      return;
    }
    if (!isValidCssSelector(sel)) {
      flashStatus(t('picker.invalidSelector'));
      return;
    }

    multiQueue.push({ el: target, selector: sel });
    currentSelector = sel;
    // Keep selectedEl unlocked so user can immediately move & click the next element.
    selectedEl = null;
    updateSelectionUI();
    flashStatus(t('picker.queued', { index: multiQueue.length, selector: sel, count: multiQueue.length }));
  }

  function onKeyDown(e) {
    if (e.target === urlInputEl) {
      e.stopPropagation();
      return;
    }
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    stop();
  }

  function onViewportChange() {
    if (!active) return;
    positionOverlay(activeElement());
    renderQueueMarks();
  }

  function bindEvents() {
    boundHandlers = {
      mousemove: onMouseMove,
      click: onClick,
      keydown: onKeyDown,
      scroll: onViewportChange,
      resize: onViewportChange
    };
    document.addEventListener('mousemove', onMouseMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onViewportChange, true);
    window.addEventListener('resize', onViewportChange, true);
  }

  function unbindEvents() {
    if (!boundHandlers) return;
    document.removeEventListener('mousemove', boundHandlers.mousemove, true);
    document.removeEventListener('click', boundHandlers.click, true);
    document.removeEventListener('keydown', boundHandlers.keydown, true);
    window.removeEventListener('scroll', boundHandlers.scroll, true);
    window.removeEventListener('resize', boundHandlers.resize, true);
    boundHandlers = null;
  }

  /* ------------------------------------------------------------------ *
   * Floating Custom Selector Panel (opt-in via behavior.pickerPanel)
   * ------------------------------------------------------------------ */

  var latestSettings = null;
  var panelEl = null;
  var panelDockEl = null;
  var panelDrawerEl = null;
  var panelListEl = null;
  var panelCountEl = null;
  var panelLaunchLabelEl = null;
  var panelTitleEl = null;
  var panelDismissBtn = null;
  var panelGripEl = null;
  var panelListOpen = false;
  var panelDismissed = false;
  var panelPosition = null; // { left, top } when moved via drag
  var dragState = null;
  var suppressPanelClick = false;

  function siteExtraSelectorEntries() {
    var site = currentSite();
    if (!site || !latestSettings) return [];
    var cfg = typeof D.siteConfig === 'function'
      ? D.siteConfig(latestSettings, site)
      : (latestSettings.sites && latestSettings.sites[site]);
    if (!cfg) return [];
    var raw = String(cfg.extraSelectors || '');
    if (typeof D !== 'undefined' && D && typeof D.parseSelectorLines === 'function') {
      return D.parseSelectorLines(raw).entries;
    }
    return raw
      .split('\n')
      .map(function (line) { return line.trim(); })
      .filter(Boolean)
      .map(function (line, idx) {
        return { line: idx + 1, raw: line, urlPattern: '', selector: line, formatted: line };
      });
  }

  function panelDraggableEnabled() {
    return !!(latestSettings && latestSettings.behavior && latestSettings.behavior.pickerPanelDraggable === true);
  }

  function panelWanted() {
    if (panelDismissed) return false;
    if (!latestSettings) return false;
    var site = currentSite();
    if (!site) return false;
    var siteCfg = typeof D.siteConfig === 'function'
      ? D.siteConfig(latestSettings, site)
      : (latestSettings.sites && latestSettings.sites[site]);
    var siteOn = !!(latestSettings.enabled && (!siteCfg || siteCfg.enabled !== false));
    return !!(siteOn && latestSettings.behavior && latestSettings.behavior.pickerPanel === true);
  }

  /* Clamp a dock position into the viewport using the dock's own dimensions
     (never the drawer's), and anchor to the nearest horizontal & vertical edges
     so opening/closing the 300px drawer never shifts the dock or clips off any
     viewport edge. */
  function clampPanelPos(left, top, dockW, dockH) {
    var w = dockW || (panelDockEl ? panelDockEl.offsetWidth : 0) || 180;
    var h = dockH || (panelDockEl ? panelDockEl.offsetHeight : 0) || 40;
    var maxLeft = Math.max(8, window.innerWidth - w - 8);
    var maxTop = Math.max(8, window.innerHeight - h - 8);
    var clampedLeft = Math.round(Math.min(maxLeft, Math.max(8, left)));
    var clampedTop = Math.round(Math.min(maxTop, Math.max(8, top)));
    var useRight = clampedLeft + w / 2 > window.innerWidth / 2;
    var useBottom = clampedTop + h / 2 > window.innerHeight / 2;
    return {
      left: clampedLeft,
      right: Math.max(8, Math.round(window.innerWidth - (clampedLeft + w))),
      top: clampedTop,
      bottom: Math.max(8, Math.round(window.innerHeight - (clampedTop + h))),
      anchorX: useRight ? 'right' : 'left',
      anchorY: useBottom ? 'bottom' : 'top'
    };
  }

  function applyPanelPosition() {
    if (!panelEl) return;
    if (panelDraggableEnabled() && panelPosition) {
      // Preserve the user's dragged coordinates — never overwrite panelPosition
      // on drawer open/close.
      if (panelPosition.anchorX === 'right') {
        panelEl.style.left = 'auto';
        panelEl.style.right = panelPosition.right + 'px';
        panelEl.setAttribute('data-panel-anchor', 'right');
      } else {
        panelEl.style.left = panelPosition.left + 'px';
        panelEl.style.right = 'auto';
        panelEl.setAttribute('data-panel-anchor', 'left');
      }
      if (panelPosition.anchorY === 'bottom') {
        panelEl.style.top = 'auto';
        panelEl.style.bottom = panelPosition.bottom + 'px';
      } else {
        panelEl.style.top = panelPosition.top + 'px';
        panelEl.style.bottom = 'auto';
      }
      var flipBelow = panelPosition.anchorY === 'top' && panelPosition.top < 224;
      panelEl.classList.toggle('gb-pkp-drawer-below', flipBelow);
      panelEl.setAttribute('data-panel-moved', '1');
    } else {
      panelEl.style.left = '';
      panelEl.style.top = '';
      panelEl.style.right = '';
      panelEl.style.bottom = '';
      panelEl.classList.remove('gb-pkp-drawer-below');
      panelEl.removeAttribute('data-panel-moved');
      panelEl.removeAttribute('data-panel-anchor');
    }
  }

  function onPanelPointerMove(e) {
    if (!dragState) return;
    var dx = e.clientX - dragState.startX;
    var dy = e.clientY - dragState.startY;
    if (!dragState.moved) {
      if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      dragState.moved = true;
      if (panelEl) panelEl.classList.add('gb-pkp-dragging');
    }
    panelPosition = clampPanelPos(
      dragState.origLeft + dx,
      dragState.origTop + dy,
      dragState.dockW,
      dragState.dockH
    );
    applyPanelPosition();
  }

  function onPanelPointerUp() {
    if (!dragState) return;
    var wasMoved = dragState.moved;
    dragState = null;
    if (panelEl) panelEl.classList.remove('gb-pkp-dragging');
    window.removeEventListener('pointermove', onPanelPointerMove, true);
    window.removeEventListener('pointerup', onPanelPointerUp, true);
    window.removeEventListener('pointercancel', onPanelPointerUp, true);
    if (wasMoved) {
      suppressPanelClick = true;
      setTimeout(function () { suppressPanelClick = false; }, 0);
    }
  }

  function onPanelPointerDown(e) {
    if (!panelDraggableEnabled() || !panelEl) return;
    if (e.button !== 0) return;
    var dockRect = (panelDockEl || panelEl).getBoundingClientRect();
    dragState = {
      startX: e.clientX,
      startY: e.clientY,
      origLeft: Math.round(dockRect.left),
      origTop: Math.round(dockRect.top),
      dockW: Math.round(dockRect.width) || 180,
      dockH: Math.round(dockRect.height) || 40,
      moved: false
    };
    window.addEventListener('pointermove', onPanelPointerMove, true);
    window.addEventListener('pointerup', onPanelPointerUp, true);
    window.addEventListener('pointercancel', onPanelPointerUp, true);
  }

  function onWindowResizePanel() {
    if (panelEl && panelDraggableEnabled() && panelPosition) {
      applyPanelPosition();
    }
  }

  function removeSelectorAt(index) {
    var info = currentSiteInfo();
    var site = info ? info.id : null;
    if (!site || !D || typeof D.updateSettings !== 'function') return;
    D.updateSettings(function (s) {
      var isBuiltIn = info.isBuiltIn || (typeof D.isBuiltInSite === 'function' && D.isBuiltInSite(site));
      var container = isBuiltIn ? s.sites : s.customSites;
      if (!container || !container[site]) return s;
      var lines = String(container[site].extraSelectors || '')
        .split('\n')
        .map(function (line) { return line.trim(); })
        .filter(Boolean);
      if (index >= 0 && index < lines.length) {
        lines.splice(index, 1);
      }
      container[site].extraSelectors = lines.join('\n');
      return s;
    });
  }

  function createPanelElements() {
    if (panelEl || typeof document === 'undefined') return;
    injectPickerStyles();

    panelEl = document.createElement('div');
    panelEl.id = 'gb-picker-panel';
    panelEl.setAttribute('data-ghostblur-picker', 'panel');

    panelDrawerEl = document.createElement('div');
    panelDrawerEl.className = 'gb-pkp-drawer';
    panelDrawerEl.hidden = true;

    var head = document.createElement('div');
    head.className = 'gb-pkp-head';
    panelTitleEl = document.createElement('span');
    panelTitleEl.textContent = t('pickerPanel.title');
    head.appendChild(panelTitleEl);
    panelDrawerEl.appendChild(head);

    panelListEl = document.createElement('div');
    panelListEl.className = 'gb-pkp-list';
    panelDrawerEl.appendChild(panelListEl);

    var dock = document.createElement('div');
    dock.className = 'gb-pkp-dock';
    panelDockEl = dock;

    panelGripEl = document.createElement('span');
    panelGripEl.className = 'gb-pkp-grip';
    panelGripEl.setAttribute('aria-hidden', 'true');
    panelGripEl.setAttribute('title', t('pickerPanel.dragTitle'));
    panelGripEl.textContent = '⋮⋮';

    var launchBtn = document.createElement('button');
    launchBtn.type = 'button';
    launchBtn.className = 'gb-pkp-btn gb-pkp-launch';
    launchBtn.setAttribute('data-picker-panel-action', 'pick');
    var iconSpan = document.createElement('span');
    iconSpan.setAttribute('aria-hidden', 'true');
    iconSpan.textContent = '◐';
    panelLaunchLabelEl = document.createElement('span');
    panelLaunchLabelEl.textContent = t('pickerPanel.launch');
    launchBtn.appendChild(iconSpan);
    launchBtn.appendChild(panelLaunchLabelEl);

    panelCountEl = document.createElement('button');
    panelCountEl.type = 'button';
    panelCountEl.className = 'gb-pkp-btn gb-pkp-count';
    panelCountEl.setAttribute('data-picker-panel-action', 'toggle');
    panelCountEl.textContent = '0';

    panelDismissBtn = document.createElement('button');
    panelDismissBtn.type = 'button';
    panelDismissBtn.className = 'gb-pkp-btn gb-pkp-dismiss';
    panelDismissBtn.setAttribute('data-picker-panel-action', 'dismiss');
    panelDismissBtn.setAttribute('title', t('pickerPanel.dismiss'));
    panelDismissBtn.setAttribute('aria-label', t('pickerPanel.dismiss'));
    panelDismissBtn.textContent = '×';

    dock.appendChild(panelGripEl);
    dock.appendChild(launchBtn);
    dock.appendChild(panelCountEl);
    dock.appendChild(panelDismissBtn);
    panelEl.appendChild(panelDrawerEl);
    panelEl.appendChild(dock);

    var stopPanel = function (e) {
      e.stopPropagation();
    };
    panelEl.addEventListener('pointerdown', stopPanel, false);
    panelEl.addEventListener('mousedown', stopPanel, false);
    panelEl.addEventListener('mouseup', stopPanel, false);
    panelEl.addEventListener('click', function (e) {
      e.stopPropagation();
      if (suppressPanelClick) {
        e.preventDefault();
        e.stopImmediatePropagation();
        suppressPanelClick = false;
      }
    }, false);

    dock.addEventListener('pointerdown', onPanelPointerDown, false);

    launchBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (suppressPanelClick) return;
      panelListOpen = false;
      start();
    });

    panelCountEl.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (suppressPanelClick) return;
      panelListOpen = !panelListOpen;
      renderPanel();
    });

    panelDismissBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (suppressPanelClick) return;
      panelDismissed = true;
      panelListOpen = false;
      renderPanel();
    });

    var host = document.body || document.documentElement;
    if (host) host.appendChild(panelEl);
  }

  function destroyPanelElements() {
    onPanelPointerUp();
    if (panelEl && panelEl.parentNode) panelEl.parentNode.removeChild(panelEl);
    panelEl = null;
    panelDockEl = null;
    panelDrawerEl = null;
    panelListEl = null;
    panelCountEl = null;
    panelLaunchLabelEl = null;
    panelTitleEl = null;
    panelDismissBtn = null;
    panelGripEl = null;
    panelListOpen = false;
  }

  function destroyPanel() {
    stop();
    panelPosition = null;
    destroyPanelElements();
    removePickerStyles(false);
  }

  function renderPanel() {
    if (typeof document === 'undefined') return;
    if (!panelWanted()) {
      if (!panelDraggableEnabled()) panelPosition = null;
      destroyPanelElements();
      removePickerStyles(false);
      return;
    }

    if (!panelEl || !panelEl.isConnected) {
      panelEl = null;
      if (document.body || document.documentElement) {
        createPanelElements();
      } else {
        return;
      }
    }

    var draggable = panelDraggableEnabled();
    if (!draggable) panelPosition = null;
    panelEl.hidden = active;
    panelEl.classList.toggle('gb-pkp-draggable', draggable);

    if (panelLaunchLabelEl) panelLaunchLabelEl.textContent = t('pickerPanel.launch');
    if (panelTitleEl) panelTitleEl.textContent = t('pickerPanel.title');
    if (panelGripEl) panelGripEl.setAttribute('title', t('pickerPanel.dragTitle'));
    if (panelDismissBtn) {
      var dt = t('pickerPanel.dismiss');
      panelDismissBtn.setAttribute('title', dt);
      panelDismissBtn.setAttribute('aria-label', dt);
    }

    var entries = siteExtraSelectorEntries();
    if (panelCountEl) {
      panelCountEl.textContent = String(entries.length);
      panelCountEl.setAttribute('title', t('pickerPanel.count', { count: entries.length }));
    }

    if (panelDrawerEl && panelListEl) {
      panelDrawerEl.hidden = !panelListOpen;
      if (panelListOpen) {
        panelListEl.textContent = '';
        if (!entries.length) {
          var empty = document.createElement('div');
          empty.className = 'gb-pkp-empty';
          empty.textContent = t('pickerPanel.empty');
          panelListEl.appendChild(empty);
        } else {
          for (var i = 0; i < entries.length; i++) {
            (function (idx, entry) {
              var row = document.createElement('div');
              row.className = 'gb-pkp-item';
              if (entry.urlPattern) {
                var urlBadge = document.createElement('span');
                urlBadge.className = 'gb-pkp-url';
                urlBadge.textContent = entry.urlPattern;
                urlBadge.setAttribute('title', entry.formatted);
                row.appendChild(urlBadge);
              }
              var code = document.createElement('span');
              code.className = 'gb-pkp-code';
              code.textContent = entry.selector;
              code.setAttribute('title', entry.formatted);
              var rm = document.createElement('button');
              rm.type = 'button';
              rm.className = 'gb-pkp-rm';
              rm.setAttribute('data-picker-panel-remove', String(idx));
              var rmTitle = t('pickerPanel.remove');
              rm.setAttribute('title', rmTitle);
              rm.setAttribute('aria-label', rmTitle);
              rm.textContent = '×';
              rm.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                removeSelectorAt(idx);
              });
              row.appendChild(code);
              row.appendChild(rm);
              panelListEl.appendChild(row);
            })(i, entries[i]);
          }
        }
      }
    }

    // Re-clamp AFTER updating the drawer visibility so an opened drawer never
    // overflows past the bottom edge of the viewport.
    applyPanelPosition();
  }

  function syncPanel(settingsObj) {
    if (settingsObj) {
      var wasOn = !!(latestSettings && latestSettings.behavior && latestSettings.behavior.pickerPanel);
      var nowOn = !!(settingsObj.behavior && settingsObj.behavior.pickerPanel);
      if (!wasOn && nowOn) panelDismissed = false;
      latestSettings = settingsObj;
    }
    renderPanel();
  }

  /* ------------------------------------------------------------------ *
   * Public actions: start / stop / selectParent / addCurrent
   * ------------------------------------------------------------------ */

  function start() {
    if (active) {
      positionOverlay(activeElement());
      renderQueueMarks();
      return true;
    }
    active = true;
    hoveredEl = null;
    selectedEl = null;
    currentSelector = null;
    multiQueue = [];
    if (document.documentElement) {
      document.documentElement.classList.add('gb-picking');
    }
    injectPickerStyles();
    createOverlayElements();
    bindEvents();
    if (panelEl) panelEl.hidden = true;
    return true;
  }

  function stop() {
    if (!active) return false;
    active = false;
    hoveredEl = null;
    selectedEl = null;
    currentSelector = null;
    multiQueue = [];
    clearTimeout(savedTimer);
    unbindEvents();
    destroyOverlayElements();
    if (document.documentElement) {
      document.documentElement.classList.remove('gb-picking');
    }
    renderPanel();
    removePickerStyles(false);
    return true;
  }

  function isActive() {
    return active;
  }

  function getState() {
    var el = activeElement();
    return {
      active: active,
      selector: currentSelector,
      matches: countMatches(currentSelector),
      selected: !!selectedEl,
      element: el,
      queueCount: multiQueue.length,
      urlFilter: urlInputEl ? urlInputEl.value : ''
    };
  }

  /* ------------------------------------------------------------------ *
   * Language sync & message listener
   * ------------------------------------------------------------------ */

  function syncLanguageFromStorage() {
    if (!D || typeof D.getSettings !== 'function') return;
    try {
      D.getSettings(function (s) {
        if (!s) return;
        if (s.language) applyLang(s.language);
        syncPanel(s);
      });
    } catch (e) {
      /* ignore */
    }
  }

  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (area !== 'sync' && area !== 'local') return;
        if (!changes.settings || !changes.settings.newValue) return;
        var next = D && typeof D.normalize === 'function'
          ? D.normalize(changes.settings.newValue)
          : changes.settings.newValue;
        if (next && next.language) applyLang(next.language);
        syncPanel(next);
      });
    }
  } catch (e) {
    /* ignore */
  }

  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
        if (!message) return;
        if (message.type === 'ghostblur:sync-panel') {
          syncLanguageFromStorage();
          if (typeof sendResponse === 'function') sendResponse({ ok: true, active: isActive() });
          return true;
        }
        if (message.type !== 'ghostblur:pick') return;
        start();
        if (typeof sendResponse === 'function') {
          sendResponse({ ok: true, active: isActive() });
        }
        return true;
      });
    }
  } catch (e) {
    /* ignore */
  }

  /* When loaded at document_start, document.body may not exist yet — mount
     the panel cleanly once DOMContentLoaded fires if pickerPanel is ON. */
  if (typeof document !== 'undefined' && !document.body && typeof document.addEventListener === 'function') {
    document.addEventListener('DOMContentLoaded', renderPanel, { once: true });
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', onWindowResizePanel, false);
  }

  syncLanguageFromStorage();

  var api = {
    buildSelector: buildSelector,
    isStructuralId: isStructuralId,
    isObfuscatedClass: isObfuscatedClass,
    isSemanticClass: isSemanticClass,
    cssEscape: cssEscape,
    start: start,
    stop: stop,
    isActive: isActive,
    selectParent: selectParent,
    addCurrent: addCurrent,
    getState: getState,
    syncPanel: syncPanel,
    destroyPanel: destroyPanel
  };

  if (typeof window !== 'undefined') window.GhostBlurPicker = api;
  if (typeof self !== 'undefined') self.GhostBlurPicker = api;
})();
