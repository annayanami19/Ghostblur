/*
 * GhostBlur — shared defaults & helpers.
 *
 * Loaded as a classic script (no modules, no build step) in every context:
 *   - content scripts (before content.js)
 *   - popup / options pages (<script src="../common/defaults.js">)
 *   - service worker (importScripts('../common/defaults.js'))
 *
 * Exposes a single global: `GhostBlurDefaults`.
 */
var GhostBlurDefaults = (function () {
  'use strict';

  /** Supported sites. `host` is the exact hostname we run on. */
  var SITES = {
    whatsapp: {
      id: 'whatsapp',
      label: 'WhatsApp Web',
      host: 'web.whatsapp.com',
      defaultTitle: 'WhatsApp'
    },
    telegram: {
      id: 'telegram',
      label: 'Telegram Web',
      host: 'web.telegram.org',
      defaultTitle: 'Telegram'
    },
    discord: {
      id: 'discord',
      label: 'Discord Web',
      host: 'discord.com',
      defaultTitle: 'Discord'
    }
  };

  /** Blur targets, in display order. Keys are used by the popup/options UI. */
  var TARGET_KEYS = [
    'messagesIn',
    'messagesOut',
    'media',
    'text',
    'names',
    'chatPreview',
    'avatars',
    'badges',
    'timestamps',
    'quoted',
    'search',
    'custom'
  ];

  var TARGET_LABELS = {
    messagesIn: 'Incoming messages',
    messagesOut: 'Outgoing messages',
    media: 'Photos, videos & stickers',
    text: 'Message text',
    names: 'Contact & group names',
    chatPreview: 'Chat list previews',
    avatars: 'Profile pictures',
    badges: 'Unread badges',
    timestamps: 'Timestamps',
    quoted: 'Quoted / pinned messages',
    search: 'Search results',
    custom: 'Custom selectors'
  };

  /* Short hints shown under each toggle — they answer "which setting
     controls what", especially for message types without a direction. */
  var TARGET_HINTS = {
    messagesIn: 'Also covers business/system messages',
    messagesOut: 'Messages you sent',
    media: 'Applies when the message itself is not blurred',
    text: 'Text only — bubble stays visible. No visible effect while Incoming/Outgoing already blur the whole bubble.',
    names: 'Chat list, header and group senders',
    chatPreview: 'Last message in the chat list',
    avatars: 'All profile pictures, including placeholders',
    badges: 'Unread counters',
    timestamps: 'Times and ticks',
    quoted: 'Quoted replies and pinned bars',
    search: 'Message search panel',
    custom: 'Your own CSS selectors (Options)'
  };

  /* Discord target set — shown separately in the popup/options. Discord does
     not mark message direction in the DOM, so there is no messagesOut toggle
     and messagesIn is relabeled "All messages". `input` is Discord-only. */
  var TARGET_KEYS_DISCORD = [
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
    'search',
    'custom'
  ];

  var TARGET_LABELS_DISCORD = {
    messagesIn: 'All messages',
    media: 'Photos, videos & stickers',
    text: 'Message & embed text',
    names: 'Contact & group names',
    chatPreview: 'DM list previews',
    avatars: 'Profile pictures',
    input: 'Chat input (typing box)',
    badges: 'Unread badges',
    timestamps: 'Timestamps',
    quoted: 'Quoted / pinned messages',
    search: 'Search results',
    custom: 'Custom selectors'
  };

  var TARGET_HINTS_DISCORD = {
    messagesIn: 'Blur every message row — Discord does not mark direction',
    media: 'Photos, videos, embeds and the image viewer, when messages are not blurred',
    text: 'Text only — bubble stays visible. No visible effect while All messages already blur the row.',
    names: 'Usernames, channel names and the member list',
    chatPreview: 'Last message in the DM list (left sidebar)',
    avatars: 'All profile pictures, including placeholders',
    input: 'What you type in the composer',
    badges: 'Unread counters',
    timestamps: 'Times and ticks',
    quoted: 'Quoted replies',
    search: 'Message search panel',
    custom: 'Your own CSS selectors (Options)'
  };

  var BEHAVIOR_KEYS = [
    'revealOnHover',
    'clickToReveal',
    'hideOnTabSwitch',
    'protectTitle',
    'redactNotifications',
    'grayscale',
    'appHoverReveal',
    'pickerPanel',
    'pickerPanelDraggable'
  ];

  var BEHAVIOR_LABELS = {
    revealOnHover: 'Reveal on hover',
    clickToReveal: 'Reveal on click (toggle)',
    hideOnTabSwitch: 'Auto-blur when tab is not visible',
    protectTitle: 'Hide unread count in tab title',
    redactNotifications: 'Redact desktop notifications',
    grayscale: 'Extra grayscale filter',
    appHoverReveal: 'Unblur all while hovering the app',
    pickerPanel: 'Custom selector panel',
    pickerPanelDraggable: 'Allow dragging selector panel'
  };

  var MAX_CUSTOM_SITES = 30;
  var MAX_EXTRA_SELECTORS = 4000;
  var BLOCKED_WEBSTORE_HOSTS = ['chromewebstore.google.com'];

  function defaultSettings() {
    return {
      version: 1,
      language: 'auto', // UI language: 'auto' | 'en' | 'id'
      enabled: true,
      panic: false,
      blurStrength: 10, // px, 4..24
      targets: {
        messagesIn: true,
        messagesOut: true,
        media: true,
        text: true,
        names: false,
        chatPreview: true,
        avatars: false,
        badges: false,
        timestamps: false,
        quoted: true,
        search: true,
        custom: true
      },
      /* Discord defaults: names & avatars start ON here (Discord is where the
         "names and photos are not blurred" complaint comes from); the general
         set above stays privacy-light for WhatsApp/Telegram. */
      targetsDiscord: {
        messagesIn: true,
        media: true,
        text: true,
        names: true,
        chatPreview: true,
        avatars: true,
        input: false,
        badges: false,
        timestamps: false,
        quoted: true,
        search: true,
        custom: true
      },
      behavior: {
        revealOnHover: true,
        clickToReveal: false,
        hideOnTabSwitch: true,
        protectTitle: true,
        redactNotifications: true,
        grayscale: false,
        appHoverReveal: false,
        pickerPanel: false,
        pickerPanelDraggable: false
      },
      sites: {
        whatsapp: { enabled: true, strength: 0, extraSelectors: '' },
        telegram: { enabled: true, strength: 0, extraSelectors: '' },
        discord: { enabled: true, strength: 0, extraSelectors: '' }
      },
      /* User-registered custom websites (opt-in per origin). Keyed by lowercase
         host (hostname or hostname:port). Built-in sites above never change. */
      customSites: {},
      privacy: {
        titleText: '' // empty = use site default title
      }
    };
  }

  /** Named presets used by the options page. */
  var PRESETS = {
    light: {
      blurStrength: 8,
      targets: {
        messagesIn: true,
        messagesOut: true,
        media: true,
        text: false,
        names: false,
        chatPreview: true,
        avatars: false,
        badges: false,
        timestamps: false,
        quoted: false,
        search: false,
        custom: true
      },
      targetsDiscord: {
        messagesIn: true,
        media: true,
        text: false,
        names: false,
        chatPreview: true,
        avatars: false,
        input: false,
        badges: false,
        timestamps: false,
        quoted: false,
        search: false,
        custom: true
      },
      behavior: { revealOnHover: true, clickToReveal: false, hideOnTabSwitch: false, protectTitle: true, redactNotifications: true, grayscale: false, pickerPanel: false, pickerPanelDraggable: false }
    },
    standard: defaultSettings(),
    paranoid: {
      blurStrength: 16,
      targets: {
        messagesIn: true,
        messagesOut: true,
        media: true,
        text: true,
        names: true,
        chatPreview: true,
        avatars: true,
        badges: true,
        timestamps: true,
        quoted: true,
        search: true,
        custom: true
      },
      targetsDiscord: {
        messagesIn: true,
        media: true,
        text: true,
        names: true,
        chatPreview: true,
        avatars: true,
        input: true,
        badges: true,
        timestamps: true,
        quoted: true,
        search: true,
        custom: true
      },
      behavior: { revealOnHover: false, clickToReveal: true, hideOnTabSwitch: true, protectTitle: true, redactNotifications: true, grayscale: true, pickerPanel: false, pickerPanelDraggable: false }
    }
  };

  function isPlainObject(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }

  /** Deep-merge `patch` over `base`, returning a new object. Arrays are replaced, not merged. */
  function merge(base, patch) {
    var out = {};
    var k;
    for (k in base) {
      if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k];
    }
    if (!isPlainObject(patch)) return out;
    for (k in patch) {
      if (!Object.prototype.hasOwnProperty.call(patch, k)) continue;
      if (isPlainObject(base[k]) && isPlainObject(patch[k])) {
        out[k] = merge(base[k], patch[k]);
      } else if (patch[k] !== undefined) {
        out[k] = patch[k];
      }
    }
    return out;
  }

  /** Clamp stored values into a sane, complete settings object. */
  function normalize(stored) {
    var s = merge(defaultSettings(), isPlainObject(stored) ? stored : {});

    // Defend against corrupted / hand-edited storage where a whole section is null.
    if (!isPlainObject(s.targets)) s.targets = defaultSettings().targets;
    if (!isPlainObject(s.targetsDiscord)) s.targetsDiscord = defaultSettings().targetsDiscord;
    if (!isPlainObject(s.behavior)) s.behavior = defaultSettings().behavior;
    if (!isPlainObject(s.privacy)) s.privacy = { titleText: '' };
    if (!isPlainObject(s.sites)) s.sites = defaultSettings().sites;

    s.blurStrength = clampNumber(s.blurStrength, 4, 24, 10);
    s.enabled = s.enabled !== false;
    s.panic = s.panic === true;
    s.language = s.language === 'en' || s.language === 'id' || s.language === 'auto' ? s.language : 'auto';

    TARGET_KEYS.forEach(function (key) {
      s.targets[key] = s.targets[key] === true;
    });
    TARGET_KEYS_DISCORD.forEach(function (key) {
      s.targetsDiscord[key] = s.targetsDiscord[key] === true;
    });
    BEHAVIOR_KEYS.forEach(function (key) {
      s.behavior[key] = s.behavior[key] === true;
    });

    // Iterate the SITES registry — adding a site in SITES is all it takes.
    Object.keys(SITES).forEach(function (id) {
      var site = isPlainObject(s.sites[id]) ? s.sites[id] : {};
      s.sites[id] = {
        enabled: site.enabled !== false,
        strength: clampNumber(site.strength, 0, 24, 0),
        extraSelectors: typeof site.extraSelectors === 'string' ? site.extraSelectors.slice(0, MAX_EXTRA_SELECTORS) : ''
      };
    });

    // Custom websites: keep only valid non-built-in http(s) origins, capped at MAX_CUSTOM_SITES.
    var cleanCustom = {};
    var customCount = 0;
    if (isPlainObject(s.customSites)) {
      Object.keys(s.customSites).forEach(function (key) {
        if (customCount >= MAX_CUSTOM_SITES) return;
        var entry = s.customSites[key];
        if (!isPlainObject(entry)) return;
        var parsed = parseSiteInput(entry.origin || key);
        if (!parsed) return;
        if (isBuiltInHost(parsed.hostname)) return;
        if (hasOwn(cleanCustom, parsed.id)) return;
        cleanCustom[parsed.id] = {
          origin: parsed.origin,
          enabled: entry.enabled !== false,
          strength: clampNumber(entry.strength, 0, 24, 0),
          extraSelectors: typeof entry.extraSelectors === 'string' ? entry.extraSelectors.slice(0, MAX_EXTRA_SELECTORS) : ''
        };
        customCount++;
      });
    }
    s.customSites = cleanCustom;

    if (typeof s.privacy.titleText !== 'string') s.privacy.titleText = '';
    s.privacy.titleText = s.privacy.titleText.slice(0, 60);
    return s;
  }

  function clampNumber(v, min, max, fallback) {
    var n = typeof v === 'number' ? v : parseFloat(v);
    if (!isFinite(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function isBuiltInSite(id) {
    return typeof id === 'string' && hasOwn(SITES, id);
  }

  function isBuiltInHost(hostname) {
    var h = String(hostname || '').toLowerCase();
    return Object.keys(SITES).some(function (key) {
      return SITES[key].host === h;
    });
  }

  function isBlockedUrl(u) {
    if (!u || !u.hostname) return true;
    var host = u.hostname.toLowerCase();
    if (BLOCKED_WEBSTORE_HOSTS.indexOf(host) !== -1) return true;
    if (host === 'chrome.google.com' && u.pathname.toLowerCase().indexOf('/webstore') === 0) return true;
    return false;
  }

  function isValidHostname(hostname) {
    if (!hostname || hostname.indexOf('*') !== -1 || /\s/.test(hostname)) return false;
    if (hostname.charAt(0) === '.' || hostname.charAt(hostname.length - 1) === '.') return false;
    if (hostname === 'localhost') return true;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
      return hostname.split('.').every(function (part) {
        var n = parseInt(part, 10);
        return n >= 0 && n <= 255;
      });
    }
    if (hostname.indexOf('.') === -1) return false;
    return hostname.split('.').every(function (label) {
      return label.length > 0 && label.length <= 63 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label);
    });
  }

  /** Parse a bare host or http(s) URL into a normalized site descriptor. */
  function parseSiteInput(raw) {
    if (typeof raw !== 'string') return null;
    var trimmed = raw.trim();
    if (!trimmed || /\s/.test(trimmed) || trimmed.indexOf('*') !== -1) return null;
    if (/^(javascript|data|about|file|chrome|chrome-extension|edge|view-source|blob|moz-extension):/i.test(trimmed)) {
      return null;
    }
    var candidateUrl = trimmed.indexOf('://') !== -1 ? trimmed : 'https://' + trimmed;
    try {
      var u = new URL(candidateUrl);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
      if (u.username || u.password) return null;
      if (isBlockedUrl(u)) return null;
      var hostname = u.hostname.toLowerCase();
      if (!isValidHostname(hostname)) return null;
      var host = u.host.toLowerCase();
      var portlessPattern = u.protocol + '//' + hostname + '/*';
      return {
        id: host,
        host: host,
        hostname: hostname,
        origin: u.origin,
        pattern: portlessPattern
      };
    } catch (e) {
      return null;
    }
  }

  /** Validate custom-site input with an explicit machine-readable failure reason. */
  function validateSiteInput(raw, existingCustomSites) {
    if (typeof raw !== 'string' || !raw.trim()) {
      return { ok: false, reason: 'empty' };
    }
    var trimmed = raw.trim();
    if (
      /^(javascript|data|about|file|chrome|chrome-extension|edge|view-source|blob|moz-extension):/i.test(trimmed) ||
      (/^[a-z][a-z0-9+.-]+:\/\//i.test(trimmed) && !/^https?:\/\//i.test(trimmed))
    ) {
      return { ok: false, reason: 'scheme' };
    }
    if (trimmed.indexOf('*') !== -1) {
      return { ok: false, reason: 'invalid' };
    }
    var candidateUrl = trimmed.indexOf('://') !== -1 ? trimmed : 'https://' + trimmed;
    var u;
    try {
      u = new URL(candidateUrl);
    } catch (e) {
      return { ok: false, reason: 'invalid' };
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return { ok: false, reason: 'scheme' };
    }
    if (isBlockedUrl(u)) {
      return { ok: false, reason: 'blocked' };
    }
    if (u.username || u.password || !isValidHostname(u.hostname.toLowerCase())) {
      return { ok: false, reason: 'invalid' };
    }
    var parsed = parseSiteInput(trimmed);
    if (!parsed) return { ok: false, reason: 'invalid' };
    if (isBuiltInHost(parsed.hostname)) {
      return { ok: false, reason: 'builtin' };
    }
    if (isPlainObject(existingCustomSites)) {
      if (hasOwn(existingCustomSites, parsed.id)) {
        return { ok: false, reason: 'duplicate' };
      }
      if (Object.keys(existingCustomSites).length >= MAX_CUSTOM_SITES) {
        return { ok: false, reason: 'limit' };
      }
    }
    return { ok: true, site: parsed };
  }

  /** Normalize an optional URL filter pattern for a custom selector. Empty or "*" means all URLs. */
  function normalizeUrlPattern(raw) {
    if (typeof raw !== 'string') return '';
    var pat = raw.replace(/[\r\n]+/g, '').trim();
    if (!pat || pat === '*') return '';
    if (/^https?:\/\//i.test(pat)) return pat;
    if (pat.charAt(0) === '/' || pat.charAt(0) === '?' || pat.charAt(0) === '#') return pat;
    return '/' + pat;
  }

  function isValidCssSelectorSyntax(sel) {
    if (typeof sel !== 'string' || !sel.trim()) return false;
    var canQuery = typeof document !== 'undefined' && document && typeof document.querySelector === 'function';
    if (canQuery) {
      try {
        document.querySelector(sel);
        return true;
      } catch (e) {
        return false;
      }
    }
    // Lightweight structural check for environments without DOM (SW / Node).
    var sq = 0;
    var dq = 0;
    var br = 0;
    var pa = 0;
    for (var j = 0; j < sel.length; j++) {
      var ch = sel.charAt(j);
      if (ch === "'" && dq === 0) sq = sq ? 0 : 1;
      else if (ch === '"' && sq === 0) dq = dq ? 0 : 1;
      else if (!sq && !dq) {
        if (ch === '[') br++;
        else if (ch === ']') br--;
        else if (ch === '(') pa++;
        else if (ch === ')') pa--;
        else if (ch === '{' || ch === '}' || ch === ';') return false;
        if (br < 0 || pa < 0) return false;
      }
    }
    return !sq && !dq && br === 0 && pa === 0;
  }

  /** Format a selector + optional URL pattern into one stored line. */
  function formatSelectorLine(selector, urlPattern) {
    var sel = typeof selector === 'string' ? selector.trim() : '';
    if (!sel) return '';
    var pat = normalizeUrlPattern(urlPattern);
    if (!pat) return sel;
    // Escape literal ')' inside the URL pattern so parsing stays unambiguous.
    var safePat = pat.replace(/\)/g, '%29');
    return '@url(' + safePat + ') ' + sel;
  }

  /** Parse one line of extraSelectors (plain CSS selector or "@url(<pattern>) <selector>"). */
  function parseSelectorLine(rawLine) {
    var trimmed = typeof rawLine === 'string' ? rawLine.trim() : '';
    if (!trimmed) {
      return { raw: '', urlPattern: '', selector: '', formatted: '', valid: false, empty: true, reason: 'empty' };
    }
    var urlPattern = '';
    var selector = trimmed;
    if (/^@url\(/i.test(trimmed)) {
      var m = trimmed.match(/^@url\(([^)\r\n]*)\)\s*(.*)$/i);
      if (!m) {
        return { raw: trimmed, urlPattern: '', selector: '', formatted: '', valid: false, empty: false, reason: 'invalid-url' };
      }
      var rawPat = m[1].trim();
      selector = m[2].trim();
      if (!rawPat) {
        return { raw: trimmed, urlPattern: '', selector: selector, formatted: '', valid: false, empty: false, reason: 'empty-url' };
      }
      if (!selector) {
        return { raw: trimmed, urlPattern: normalizeUrlPattern(rawPat), selector: '', formatted: '', valid: false, empty: false, reason: 'empty-selector' };
      }
      urlPattern = normalizeUrlPattern(rawPat);
    }
    if (!isValidCssSelectorSyntax(selector)) {
      return { raw: trimmed, urlPattern: urlPattern, selector: selector, formatted: '', valid: false, empty: false, reason: 'invalid-selector' };
    }
    return {
      raw: trimmed,
      urlPattern: urlPattern,
      selector: selector,
      formatted: formatSelectorLine(selector, urlPattern),
      valid: true,
      empty: false,
      reason: null
    };
  }

  /** Parse all non-blank lines of extraSelectors into structured valid/invalid lists. */
  function parseSelectorLines(raw) {
    var lines = typeof raw === 'string' ? raw.split('\n') : [];
    var entries = [];
    var invalid = [];
    var valid = [];
    for (var i = 0; i < lines.length; i++) {
      var trimmed = lines[i].trim();
      if (!trimmed) continue;
      var parsed = parseSelectorLine(trimmed);
      if (parsed.valid) {
        var item = {
          line: i + 1,
          raw: trimmed,
          urlPattern: parsed.urlPattern,
          selector: parsed.selector,
          formatted: parsed.formatted
        };
        entries.push(item);
        valid.push(parsed.formatted);
      } else {
        invalid.push({ line: i + 1, selector: trimmed, reason: parsed.reason });
      }
    }
    return { entries: entries, invalid: invalid, valid: valid, total: entries.length + invalid.length };
  }

  /** Match a URL against a normalized glob pattern (empty or "*" matches all; "*" is wildcard). */
  function urlMatchesPattern(currentUrl, pattern) {
    var pat = normalizeUrlPattern(pattern);
    if (!pat) return true;
    var u;
    try {
      u = new URL(currentUrl);
    } catch (e) {
      return false;
    }
    var collapsed = pat.replace(/\*+/g, '*');
    var hasScheme = /^https?:\/\//i.test(collapsed);
    var wantSearch = collapsed.indexOf('?') !== -1;
    var wantHash = collapsed.indexOf('#') !== -1;
    var target;
    var comparePat = collapsed;
    var flags = '';

    if (hasScheme) {
      target = u.origin + u.pathname + (wantSearch ? u.search : '') + (wantHash ? u.hash : '');
      flags = 'i';
    } else if (collapsed.charAt(0) === '#') {
      target = u.hash;
    } else if (collapsed.charAt(0) === '?') {
      target = u.search;
    } else {
      target = u.pathname + (wantSearch ? u.search : '') + (wantHash ? u.hash : '');
    }

    // A non-root prefix ending with "/*" (e.g. "/dashboard/*" or "/channels/123/*")
    // should match both the base path ("/dashboard") and any sub-path ("/dashboard/x"),
    // without matching unrelated prefixes like "/dashboard-v2".
    var escaped;
    if (!wantSearch && !wantHash && comparePat.length > 2 && comparePat.slice(-2) === '/*') {
      escaped = comparePat.slice(0, -2).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '(?:/.*)?';
    } else {
      escaped = comparePat.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    }
    var allowTrailingSlash = !hasScheme && !wantSearch && !wantHash &&
      comparePat.charAt(0) === '/' && comparePat !== '/' && comparePat.slice(-1) !== '*';
    var re;
    try {
      re = new RegExp('^' + escaped + (allowTrailingSlash ? '/?' : '') + '$', flags);
    } catch (e) {
      return false;
    }
    return re.test(target);
  }

  /** Validate newline-separated CSS selector text (supports optional "@url(<pattern>) " prefix). */
  function validateSelectorLines(raw) {
    var parsed = parseSelectorLines(raw);
    return { valid: parsed.valid, invalid: parsed.invalid, total: parsed.total };
  }

  /** Detect which supported site a URL belongs to. Returns null when unknown. */
  function siteFromUrl(url) {
    try {
      var host = new URL(url).hostname;
      var id = Object.keys(SITES).find(function (key) {
        return SITES[key].host === host;
      });
      return id || null;
    } catch (e) {
      /* not a parseable URL */
    }
    return null;
  }

  /** Resolve a URL against built-in sites AND registered custom sites. */
  function resolveSite(url, settings) {
    var builtIn = siteFromUrl(url);
    if (builtIn) {
      return { id: builtIn, isBuiltIn: true, meta: SITES[builtIn], candidate: null, blockedReason: null };
    }
    try {
      var u = new URL(url);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') {
        return { id: null, isBuiltIn: false, meta: null, candidate: null, blockedReason: 'scheme' };
      }
      if (isBlockedUrl(u)) {
        return { id: null, isBuiltIn: false, meta: null, candidate: null, blockedReason: 'blocked' };
      }
      var id = u.host.toLowerCase();
      if (settings && isPlainObject(settings.customSites) && hasOwn(settings.customSites, id)) {
        return {
          id: id,
          isBuiltIn: false,
          meta: settings.customSites[id],
          candidate: null,
          blockedReason: null
        };
      }
      var parsed = parseSiteInput(url);
      if (parsed && !isBuiltInHost(parsed.hostname)) {
        return { id: null, isBuiltIn: false, meta: null, candidate: parsed, blockedReason: null };
      }
      return { id: null, isBuiltIn: false, meta: null, candidate: null, blockedReason: 'invalid' };
    } catch (e) {
      return { id: null, isBuiltIn: false, meta: null, candidate: null, blockedReason: 'invalid' };
    }
  }

  /** Unified per-site config lookup for built-in and custom sites. */
  function siteConfig(settings, siteId) {
    if (!settings || !siteId) return null;
    if (isBuiltInSite(siteId)) {
      return (settings.sites && settings.sites[siteId]) || null;
    }
    return (settings.customSites && settings.customSites[siteId]) || null;
  }

  /** Origin match pattern (e.g. "https://github.com/*", portless per Chrome MV3 spec) for a site id. */
  function siteOriginPattern(siteId, settings) {
    if (!siteId) return null;
    if (isBuiltInSite(siteId)) return 'https://' + SITES[siteId].host + '/*';
    var cfg = siteConfig(settings, siteId);
    var parsed = cfg && cfg.origin ? parseSiteInput(cfg.origin) : parseSiteInput(siteId);
    return parsed ? parsed.pattern : null;
  }

  /** Effective blur strength for a site (per-site override wins when > 0). */
  function effectiveStrength(settings, site) {
    var siteCfg = siteConfig(settings, site);
    if (siteCfg && siteCfg.strength > 0) return siteCfg.strength;
    return settings.blurStrength;
  }

  /** Classify a message bubble horizontally: 'in', 'out' or null (centered).
   *  Pure helper used by the content script's geometric direction detection
   *  (builds whose message rows carry no direction class). Flipped for RTL. */
  function pickDirection(centerX, listCenterX, tolerance, rtl) {
    if (centerX > listCenterX + tolerance) return rtl ? 'in' : 'out';
    if (centerX < listCenterX - tolerance) return rtl ? 'out' : 'in';
    return null;
  }

  /** Title used when tab-title protection is on. */
  function protectedTitle(settings, site) {
    var custom = settings.privacy && settings.privacy.titleText;
    if (custom) return custom;
    if (isBuiltInSite(site)) return SITES[site].defaultTitle;
    return 'New Tab';
  }

  /* ------------------------------------------------------------------ *
   * Storage helpers — chrome.storage.sync with a local fallback.
   * When sync fails once (quota, policy, disabled), we remember it and
   * use local from then on instead of failing on every write.
   * ------------------------------------------------------------------ */

  var preferLocal = false;

  function syncArea() {
    if (preferLocal) return null;
    return chrome.storage && chrome.storage.sync ? chrome.storage.sync : null;
  }

  function localArea() {
    return chrome.storage && chrome.storage.local ? chrome.storage.local : null;
  }

  function rememberSyncFailure() {
    preferLocal = true;
  }

  function getSettings(callback) {
    var done = typeof callback === 'function' ? callback : function () {};
    var area = syncArea() || localArea();
    if (!area) {
      done(normalize(null));
      return;
    }
    try {
      area.get('settings', function (res) {
        if (chrome.runtime && chrome.runtime.lastError && area !== localArea() && localArea()) {
          // sync unavailable (quota / disabled) — fall back to local from now on
          rememberSyncFailure();
          try {
            localArea().get('settings', function (res2) {
              done(normalize(res2 && res2.settings));
            });
          } catch (e) {
            done(normalize(null));
          }
          return;
        }
        done(normalize(res && res.settings));
      });
    } catch (e) {
      done(normalize(null));
    }
  }

  function setSettings(settings, callback) {
    var done = typeof callback === 'function' ? callback : function () {};
    var clean = normalize(settings);
    var area = syncArea() || localArea();
    if (!area) {
      done(clean);
      return;
    }
    try {
      area.set({ settings: clean }, function () {
        if (chrome.runtime && chrome.runtime.lastError && area !== localArea() && localArea()) {
          rememberSyncFailure();
          try {
            localArea().set({ settings: clean }, function () {
              done(clean);
            });
            return;
          } catch (e) {
            /* ignore */
          }
        }
        done(clean);
      });
    } catch (e) {
      done(clean);
    }
  }

  /** Read-modify-write helper: `mutator(settings)` must return the new settings object.
   *  Updates are serialized so two quick changes (e.g. rapid slider moves or two
   *  open surfaces) cannot overwrite each other via stale reads. */
  var updateQueue = [];
  var updateRunning = false;

  function updateSettings(mutator, callback) {
    updateQueue.push({ mutator: mutator, callback: callback });
    if (!updateRunning) runNextUpdate();
  }

  function runNextUpdate() {
    var job = updateQueue.shift();
    if (!job) {
      updateRunning = false;
      return;
    }
    updateRunning = true;
    getSettings(function (current) {
      var next;
      try {
        next = job.mutator(current) || current;
      } catch (e) {
        next = current;
      }
      setSettings(next, function (saved) {
        if (typeof job.callback === 'function') job.callback(saved);
        runNextUpdate();
      });
    });
  }

  return {
    SITES: SITES,
    MAX_CUSTOM_SITES: MAX_CUSTOM_SITES,
    MAX_EXTRA_SELECTORS: MAX_EXTRA_SELECTORS,
    TARGET_KEYS: TARGET_KEYS,
    TARGET_LABELS: TARGET_LABELS,
    TARGET_HINTS: TARGET_HINTS,
    TARGET_KEYS_DISCORD: TARGET_KEYS_DISCORD,
    TARGET_LABELS_DISCORD: TARGET_LABELS_DISCORD,
    TARGET_HINTS_DISCORD: TARGET_HINTS_DISCORD,
    BEHAVIOR_KEYS: BEHAVIOR_KEYS,
    BEHAVIOR_LABELS: BEHAVIOR_LABELS,
    PRESETS: PRESETS,
    defaultSettings: defaultSettings,
    normalize: normalize,
    merge: merge,
    clampNumber: clampNumber,
    isBuiltInSite: isBuiltInSite,
    parseSiteInput: parseSiteInput,
    validateSiteInput: validateSiteInput,
    normalizeUrlPattern: normalizeUrlPattern,
    formatSelectorLine: formatSelectorLine,
    parseSelectorLine: parseSelectorLine,
    parseSelectorLines: parseSelectorLines,
    urlMatchesPattern: urlMatchesPattern,
    validateSelectorLines: validateSelectorLines,
    siteFromUrl: siteFromUrl,
    resolveSite: resolveSite,
    siteConfig: siteConfig,
    siteOriginPattern: siteOriginPattern,
    effectiveStrength: effectiveStrength,
    pickDirection: pickDirection,
    protectedTitle: protectedTitle,
    getSettings: getSettings,
    setSettings: setSettings,
    updateSettings: updateSettings
  };
})();
