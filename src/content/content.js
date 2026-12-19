/*
 * GhostBlur — content script (ISOLATED world).
 *
 * Responsibilities
 *   - read settings and mirror them onto <html> classes (the CSS does the blur)
 *   - per-site enable, blur strength, custom selectors
 *   - reveal behaviors: hover (pure CSS), click (class toggle), Esc to re-hide
 *   - auto-blur while the tab is not visible
 *   - tab-title protection (hide unread counts / chat names)
 *   - push the notification-redaction config to the MAIN world script
 *
 * No build step: this file is a plain classic script.
 */
(function () {
  'use strict';

  if (window.__ghostblurContentLoaded) return;
  window.__ghostblurContentLoaded = true;

  var D = window.GhostBlurDefaults;
  if (!D) return;

  var builtInSite = typeof D.siteFromUrl === 'function' ? D.siteFromUrl(location.href) : null;
  var isCustomSite = false;
  var site = builtInSite;
  var parsedCustomSite = null;
  if (!site && typeof D.parseSiteInput === 'function') {
    parsedCustomSite = D.parseSiteInput(location.href);
    if (parsedCustomSite) {
      site = parsedCustomSite.id;
      isCustomSite = true;
    }
  }
  if (!site) return;

  /* At document_start the root element usually exists, but be defensive:
     if it is not there yet, wait for it before doing anything. */
  var root = document.documentElement;

  /* Optimistic, privacy-first defaults so there is no unblurred flash while
     the stored settings are still loading. */
  var settings = D.defaultSettings();
  if (isCustomSite && parsedCustomSite) {
    settings.customSites[site] = {
      origin: parsedCustomSite.origin,
      enabled: true,
      strength: 0,
      extraSelectors: ''
    };
  }
  var customSheetCSS = null; // constructable stylesheet (CSP-proof)
  var customStyleEl = null; // fallback <style> element
  var revealableExtra = [];
  var titleObserver = null;
  var hidingTitle = false;
  var realTitle = '';
  var clickBound = false;
  var escBound = false;
  var tornDown = false;
  var lastAppliedUrl = location.href;
  var navBound = false;

  /* ------------------------------------------------------------------ *
   * Revealable selectors (keep in sync with content.css)
   * ------------------------------------------------------------------ */

  var REVEALABLE_BASE = [
    /* WhatsApp — verified hooks (data-testid + structural ids) */
    '.message-in',
    '.message-out',
    /* Directionless rows (business/system messages have no message-in/out
       class — verified from a live DOM dump). :has() finds the row wrapper
       and the container itself, so click-reveal works for both shapes. */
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
    /* WhatsApp — div-based avatars (not <img>; verified live) */
    'div[role="listitem"] ._ak8h',
    'div[role="button"][class=""] ._ak8h',
    'div[role="dialog"] ._ak8h',
    'header > div[role="button"]:first-child > div',
    'div._amk4 > div[role="button"]',
    'div._ahz2',
    'div._ak4m',
    'div.overlay ._ak8h',
    /* WhatsApp — div-based media */
    'div._ak4o',
    'div._ahy5 > div',
    'span._ajxd._ajxk',
    /* Telegram K (tweb) */
    '.bubble',
    '.bubble-content-wrapper',
    '.bubble-content',
    '.chatlist-chat',
    '.peer-title',
    '.user-last-message',
    '.dialog-subtitle',
    '.dialog-avatar',
    '.bubbles-group-avatar',
    '.pinned-message',
    '.pinned-container',
    /* Telegram A (telegram-tt) */
    '.Message',
    '.message-content-wrapper',
    '.message-content',
    '.text-content',
    '.Chat',
    '.Chat .title',
    '.Chat .last-message',
    '.sender-title',
    /* Discord — stable class-name prefixes; the hashed suffix changes per
       release but the prefix survives updates (theme-verified, Dec 2026).
       Discord does not mark message direction in the DOM, so rows fall to
       the "Incoming messages" fallback toggle. */
    'li[class*="messageListItem"]',
    '[class*="messageContent"]',
    '[class*="imageWrapper"]',
    '[class*="messageAttachment"]',
    '[class*="embedMedia"]',
    '[class*="repliedMessage"]',
    '[class*="username"]',
    '[class*="channelName"]',
    '[class*="numberBadge"]',
    '[class*="timestamp"]',
    'img[class*="avatar"]',
    '[class*="searchResult"]',
    '[class*="searchHeader"]',
    /* Discord v2.2 — ground-truth sidebar rows (live DOM, Des 2026): rows
       are <a data-list-item-id="channels___…"> with a `name_<hash>` label;
       the app-level data-list-item-id anchors the row for reveal walks. */
    '[data-list-item-id^="channels___"]',
    '[data-list-item-id^="dms___"]',
    '[data-list-item-id^="guildsnav___"]',
    '[data-list-item-id^="private-channels-uid"]',
    '[class*="name_"]',
    /* Discord v2 — DM list previews, embed text, chat input, image viewer */
    '[class*="lineContent"]',
    '[class*="embedTitle"]',
    '[class*="embedDescription"]',
    '[class*="embedAuthor"]',
    '[class*="slateTextAreaContainer"]',
    '[data-slate-editor="true"]',
    '[class*="carouselModal"]',
    '[class*="zoomedCarousel"]',
    '[class*="videoWrapper"]',
    /* Discord v2.1 — avatar CDN-URL hooks (class-independent) */
    'img[src*="cdn.discordapp.com/avatars/"]',
    'img[src*="cdn.discordapp.com/icons/"]',
    'img[src*="cdn.discordapp.com/guilds/"]',
    'img[src*="cdn.discordapp.com/embed/avatars/"]',
    /* Avatars / badges (shared) */
    '.avatar',
    '.peer-avatar',
    '.Avatar',
    '.badge',
    '.gb-avatar',
    /* Rows — clicking anywhere in a chat row reveals the whole row */
    'div[role="listitem"]',
    '[data-testid="cell-frame-container"]',
    '.chatlist-chat',
    /* Panes (panic / hidden reveal) */
    '#pane-side',
    '#main',
    '#column-left',
    '#column-center',
    '#column-right',
    '.chatlist',
    '[data-testid="conversation-panel-wrapper"]'
  ];

  function revealableSelector() {
    if (isCustomSite) return revealableExtra.join(',');
    return REVEALABLE_BASE.concat(revealableExtra).join(',');
  }

  function siteEnabled() {
    var cfg = typeof D.siteConfig === 'function'
      ? D.siteConfig(settings, site)
      : (settings.sites && settings.sites[site]);
    return !!(settings.enabled && (!cfg || cfg.enabled !== false));
  }

  /* Target map for the active site: Discord has its own set (no direction
     toggles, plus the chat-input target), WhatsApp/Telegram share the
     general one. CSS classes stay gb-t-<key> either way. */
  function targetsMap() {
    return site === 'discord' ? settings.targetsDiscord : settings.targets;
  }

  /* ------------------------------------------------------------------ *
   * Apply settings -> <html> classes + CSS variables
   * ------------------------------------------------------------------ */

  function apply() {
    var on = siteEnabled();

    root.classList.toggle('gb-custom', isCustomSite);
    root.classList.toggle('gb-on', on);
    root.classList.toggle('gb-panic', settings.panic === true);

    if (isCustomSite) {
      root.classList.toggle('gb-t-custom', true);
    } else {
      var targets = targetsMap();
      var keys = site === 'discord' ? D.TARGET_KEYS_DISCORD : D.TARGET_KEYS;
      keys.forEach(function (key) {
        root.classList.toggle('gb-t-' + key, !!(targets && targets[key]));
      });
    }

    root.classList.toggle('gb-hover', !!(settings.behavior && settings.behavior.revealOnHover));
    root.classList.toggle('gb-click', !!(settings.behavior && settings.behavior.clickToReveal));
    root.classList.toggle('gb-apphover', !!(settings.behavior && settings.behavior.appHoverReveal));
    root.classList.toggle('gb-grayscale', !!(settings.behavior && settings.behavior.grayscale));

    var strength = D.effectiveStrength(settings, site);
    root.style.setProperty('--gb-blur', strength + 'px');
    root.style.setProperty('--gb-panic-blur', Math.min(24, strength + 4) + 'px');

    applyCustomSelectors();
    applyVisibility();
    applyTitleGuard();
    bindClickReveal();
    bindEsc();
    pushMainWorldConfig();
    applyAutoDetect();
    if (window.GhostBlurPicker && typeof window.GhostBlurPicker.syncPanel === 'function') {
      window.GhostBlurPicker.syncPanel(settings);
    }
  }

  /* ------------------------------------------------------------------ *
   * Direction auto-detection (class-independent).
   *
   * Recent WhatsApp builds render message rows WITHOUT the historical
   * `.message-in` / `.message-out` classes — verified from a live DOM dump.
   * When that happens the CSS cannot tell incoming from outgoing, so every
   * row fell back to "Incoming": Incoming blurred both sides and Outgoing
   * did nothing.
   *
   * This scan classifies each [data-testid="msg-container"] with layered
   * signals, strongest first (verified against maintained projects 2024–2026:
   * WhatsApp Web Incognito, WACAO, whatsapp-web.js, WPPConnect):
   *
   *   1. data-id convention — `true_<chat>_<msg>` = outgoing,
   *      `false_<chat>_<msg>` = incoming (WhatsApp's internal message id,
   *      carried by the row wrapper even in class-less builds; read via
   *      closest('[data-id]') exactly like WACAO/Synabun do).
   *   2. Bubble tail marker — `[data-testid="tail-out"]` / `tail-in`.
   *      Rendered only on the first message of a run, but definitive when
   *      present (WACAO fallback chain).
   *   3. Sender label "You:" — only rendered on messages YOU sent
   *      (English UI; WhatsApp Web Incognito, Aug 2026).
   *   4. Delivery ticks — check/double-check icons are delivery receipts of
   *      YOUR messages; incoming messages never render them.
   *   5. Geometry — the bubble's centre vs the conversation centre
   *      (left = incoming, right = outgoing, flipped in RTL). When the
   *      container spans the full row, the scan descends to the narrowest
   *      full-width wrapper and then to the bubble itself, so row-wide
   *      containers cannot blind it.
   *
   * The winning direction is marked on the container with `.gb-msg-in` /
   * `.gb-msg-out`, which the stylesheet blurs per toggle. Rows that DO carry
   * a direction class are never marked (the CSS rules stay authoritative).
   * Rows where no signal decides stay unmarked (the "Incoming" fallback owns
   * them). Marks are re-evaluated on DOM mutations, scroll and tab
   * visibility, so recycled nodes never keep a stale direction.
   * ------------------------------------------------------------------ */

  var scanObserver = null; // MutationObserver shared by avatar + direction scans

  function directionDetectionWanted() {
    // WhatsApp-only: Telegram Web ships stable direction classes
    // (.bubble.is-in / .Message.out), so no marking is needed there.
    return (
      !isCustomSite &&
      site === 'whatsapp' &&
      siteEnabled() &&
      !!(settings.targets && (settings.targets.messagesIn || settings.targets.messagesOut))
    );
  }

  /* Candidate scrollers for the conversation, in priority order. Each is
     validated by "does it actually contain message containers?" — an
     unscoped `.copyable-area` can match the sidebar first, which would make
     the whole scan look at the wrong pane. */
  var MESSAGE_LIST_SELECTORS = [
    '[data-testid="conversation-panel-messages"]',
    '[data-testid="conversation-panel-body"]',
    '#main .copyable-area',
    '#main [role="application"]',
    '.copyable-area',
    '#main'
  ];

  function messagesList() {
    for (var i = 0; i < MESSAGE_LIST_SELECTORS.length; i++) {
      var el = document.querySelector(MESSAGE_LIST_SELECTORS[i]);
      if (el && el.querySelector('[data-testid="msg-container"]')) return el;
    }
    return null;
  }

  var DIR_ID_RE = /^(true|false)_/;

  /* Nearest [data-id] ancestor that actually IS a message row. A data-id can
     also sit on a panel-level wrapper (conversation container) — accepting it
     would make every message read the same id and get marked the same way.
     A real row holds exactly one msg-container. */
  function rowScope(c) {
    var holder = c.closest('[data-id]');
    if (!holder || holder === c) return c;
    if (holder.querySelectorAll('[data-testid="msg-container"]').length > 1) return c;
    return holder;
  }

  function dirFromDataId(c) {
    var scope = rowScope(c);
    var id = scope.getAttribute ? scope.getAttribute('data-id') : null;
    if (!id || !DIR_ID_RE.test(id)) {
      var inner = c.querySelector('[data-id]');
      id = inner ? inner.getAttribute('data-id') : null;
    }
    if (!id || !DIR_ID_RE.test(id)) return null;
    return id.indexOf('true_') === 0 ? 'out' : 'in';
  }

  /* Bubble tail marker — rendered only on the first message of a consecutive
     run, but 100% definitive when present. Searched from the row scope (the
     [data-id] wrapper), because the tail may sit outside msg-container —
     WACAO reads it the same way. */
  function dirFromTail(c) {
    var scope = rowScope(c);
    if (scope.querySelector('[data-testid="tail-out"]')) return 'out';
    if (scope.querySelector('[data-testid="tail-in"]')) return 'in';
    return null;
  }

  /* "You:" sender label — only rendered on messages YOU sent (English UI).
     Match the aria-label exactly to avoid false positives from chat names
     like "You: a message" inside the text body. */
  function dirFromYouLabel(c) {
    return c.querySelector('[aria-label="You:"], [aria-label="You: "]') ? 'out' : null;
  }

  /* Check / double-check icons are delivery receipts of YOUR messages —
     incoming messages never render them. */
  var OUT_TICK_SELECTOR =
    '[data-testid="msg-dblcheck"], [data-testid="msg-check"], ' +
    '[data-icon="msg-dblcheck"], [data-icon="msg-check"], ' +
    '[data-icon="status-dblcheck"], [data-icon="status-check"], ' +
    '[data-icon="msg-time"]';

  function dirFromTicks(c) {
    return c.querySelector(OUT_TICK_SELECTOR) ? 'out' : null;
  }

  /* The element that actually carries the bubble geometry. In some builds the
     msg-container spans the full row; the bubble is a narrower descendant.
     Descend through full-width wrappers, then pick the widest narrower child
     (the bubble — never the tiny timestamp). Returns null when the row gives
     no usable geometry (full-width content), so signals 1–2 can decide. */
  function geometryBox(c, listWidth) {
    var el = c;
    for (var depth = 0; depth < 6; depth++) {
      var er = el.getBoundingClientRect();
      if (!er.width) break;
      var next = null;
      for (var k = 0; k < el.children.length; k++) {
        var cr = el.children[k].getBoundingClientRect();
        if (cr.width >= er.width * 0.9 && cr.height > 0) {
          next = el.children[k];
          break;
        }
      }
      if (!next) break;
      el = next;
    }
    var rect = el.getBoundingClientRect();
    if (!rect.width) return null;
    if (rect.width >= listWidth * 0.85) {
      var best = null;
      var bestW = 0;
      for (var j = 0; j < el.children.length; j++) {
        var br = el.children[j].getBoundingClientRect();
        if (br.width > bestW && br.width < rect.width * 0.9) {
          bestW = br.width;
          best = el.children[j];
        }
      }
      if (!best) return null;
      rect = best.getBoundingClientRect();
      if (!rect.width || rect.width >= listWidth * 0.85) return null;
    }
    return rect;
  }

  function scanDirections() {
    if (!directionDetectionWanted() || document.hidden) return;

    var list = messagesList();
    if (!list) return;
    var listRect = list.getBoundingClientRect();
    if (!listRect.width) return;

    var listCenter = listRect.left + listRect.width / 2;
    var tolerance = Math.max(24, listRect.width * 0.06);
    var rtl = false;
    try {
      rtl = getComputedStyle(list).direction === 'rtl';
    } catch (e) {
      /* ignore */
    }

    var containers = list.querySelectorAll('[data-testid="msg-container"]');
    var toAdd = [];
    var toRemove = [];

    for (var i = 0; i < containers.length; i++) {
      var c = containers[i];

      // Direction classes win — never mark these, and drop stale marks.
      if (c.closest('.message-in') || c.closest('.message-out')) {
        if (c.classList.contains('gb-msg-in')) toRemove.push([c, 'gb-msg-in']);
        if (c.classList.contains('gb-msg-out')) toRemove.push([c, 'gb-msg-out']);
        continue;
      }

      var dir =
        dirFromDataId(c) || dirFromTail(c) || dirFromYouLabel(c) || dirFromTicks(c);
      if (!dir) {
        var box = geometryBox(c, listRect.width);
        dir = box
          ? D.pickDirection(box.left + box.width / 2, listCenter, tolerance, rtl)
          : null;
      }

      var wantIn = dir === 'in';
      var wantOut = dir === 'out';
      var hasIn = c.classList.contains('gb-msg-in');
      var hasOut = c.classList.contains('gb-msg-out');

      if (wantIn && !hasIn) toAdd.push([c, 'gb-msg-in']);
      if (wantIn && hasOut) toRemove.push([c, 'gb-msg-out']);
      if (wantOut && !hasOut) toAdd.push([c, 'gb-msg-out']);
      if (wantOut && hasIn) toRemove.push([c, 'gb-msg-in']);
      if (!wantIn && !wantOut) {
        if (hasIn) toRemove.push([c, 'gb-msg-in']);
        if (hasOut) toRemove.push([c, 'gb-msg-out']);
      }
    }

    // WRITE pass — all reads are done, layout invalidates once.
    for (var a = 0; a < toAdd.length; a++) toAdd[a][0].classList.add(toAdd[a][1]);
    for (var r = 0; r < toRemove.length; r++) toRemove[r][0].classList.remove(toRemove[r][1]);
  }

  function clearDirectionMarks() {
    var marked = document.querySelectorAll('.gb-msg-in, .gb-msg-out');
    for (var i = 0; i < marked.length; i++) {
      marked[i].classList.remove('gb-msg-in');
      marked[i].classList.remove('gb-msg-out');
    }
  }

  /* ------------------------------------------------------------------ *
   * Avatar auto-detection (class-independent).
   *
   * WhatsApp obfuscates class names on every release, so a static selector
   * list always leaves some avatars unblurred (the "skipping" bug). Instead
   * of trusting class names we detect avatars geometrically:
   *
   *   - square (ratio ~1:1), 24–88 px, inside a chat pane
   *   - an <img>, an element with an inline background-image, an empty
   *     square div painted by class CSS, or a round 1–2 letter placeholder
   *
   * Matches get `.gb-avatar`, which the stylesheet blurs and reveals on
   * hover/click. Re-evaluated on DOM mutations and scroll so recycled nodes
   * never keep a stale class. Reads and writes are separated (collect first,
   * mutate after) so the scan costs one layout pass instead of one per node.
   * ------------------------------------------------------------------ */

  var AVATAR_MIN = 24;
  var AVATAR_MAX = 88;
  /* WDS avatars get a wider size window: the inline --x-width token plus the
     circular SVG mask pattern is avatar-specific, so the large profile-panel
     photo (96–200 px) can be included safely. */
  var WDS_AVATAR_MIN = 24;
  var WDS_AVATAR_MAX = 200;
  var AVATAR_SCAN_BUDGET = 3000;

  var letterRe = null;
  try {
    letterRe = new RegExp('\\p{L}', 'u');
  } catch (e) {
    letterRe = /[A-Za-z\u00C0-\u024F]/;
  }

  function hasLetter(text) {
    return letterRe.test(text);
  }

  function avatarDetectionWanted() {
    if (isCustomSite) return false;
    var targets = targetsMap();
    return siteEnabled() && !!(targets && targets.avatars);
  }

  /* Only these subtrees are scanned. Scoping matters: the emoji / sticker /
     GIF picker lives inside #main but NOT inside message containers, so it is
     never scanned — the picker stays usable while avatars blur. */
  function paneScopes() {
    return document.querySelectorAll(
      '#pane-side,' +                                 /* WA chat list */
      '#main header, [data-testid="conversation-info-header"],' + /* WA header avatar */
      '.message-in, .message-out, [data-testid="msg-container"],' + /* WA group message avatars */
      '#column-left, .chatlist, .Chat,' +             /* Telegram chat lists */
      '.bubble, .Message'                             /* Telegram message avatars */
    );
  }

  /* WhatsApp Design System avatar wrapper.
     Verified against a live DOM dump: every WDS avatar (photo OR letter
     placeholder) is a div carrying inline `--x-width` / `--x-height` tokens
     and rendering a circular SVG mask (`<mask>` + `<foreignObject>`, which
     holds an <img> or the initial letter). This token hook is part of WA's
     design system and far more stable than the obfuscated class names. */
  function isWdsAvatarWrapper(el) {
    if (!el || el.nodeType !== 1 || el.tagName !== 'DIV') return false;

    var styleAttr = el.getAttribute('style');
    if (!styleAttr || styleAttr.indexOf('--x-width') === -1) return false;

    var w = el.clientWidth;
    var h = el.clientHeight;
    if (!w || !h) return false;
    if (w < WDS_AVATAR_MIN || w > WDS_AVATAR_MAX) return false;
    if (h < WDS_AVATAR_MIN || h > WDS_AVATAR_MAX) return false;

    var ratio = w / h;
    if (ratio < 0.8 || ratio > 1.25) return false;

    // Must render the avatar-specific SVG pattern: the circular <mask> that
    // clips the photo/letter, or the <foreignObject> that paints it. Plain
    // icons (no mask, no foreignObject) are never matched — even when they
    // sit inside a --x-width component.
    return !!(
      el.querySelector('mask') ||
      el.querySelector('foreignObject') ||
      el.querySelector('image')
    );
  }

  /** True when an ancestor is already an avatar mark — avoids nested marks
      (wrapper + inner svg/img) that would double-blur and break hover reveal.
      Deliberately cheap: no layout reads, only class + style-attribute
      checks, because this runs for every scanned candidate. */
  function isInsideAvatarMark(el) {
    var cur = el.parentElement;
    var depth = 0;
    while (cur && depth < 6) {
      if (cur.classList && cur.classList.contains('gb-avatar')) return true;
      var s = cur.getAttribute ? cur.getAttribute('style') : null;
      if (s && s.indexOf('--x-width') > -1) return true; // WDS avatar wrapper ancestor
      cur = cur.parentElement;
      depth++;
    }
    return false;
  }

  /** Geometry + shape check. READ-ONLY — never mutates the DOM. */
  function classifyAvatar(el) {
    // 0) Never mark an element nested inside an already-detected avatar.
    if (isInsideAvatarMark(el)) return false;

    // 1) WDS avatar wrapper — checked before the content exclusions below,
    //    because it legitimately contains an <svg>/<img> of its own.
    if (isWdsAvatarWrapper(el)) return true;

    var w = el.clientWidth;
    var h = el.clientHeight;
    if (!w || !h) return false;
    if (w < AVATAR_MIN || w > AVATAR_MAX) return false;

    var ratio = w / h;
    if (ratio < 0.8 || ratio > 1.25) return false;

    var tag = el.tagName;

    // 2) <img> avatars (Telegram, some WhatsApp views)
    if (tag === 'IMG') return true;

    if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA') return false;
    if (el.getAttribute('role') === 'textbox' || el.getAttribute('contenteditable') === 'true') return false;
    if (el.querySelector('img,svg,canvas,video')) return false; // has real content of its own

    var text = '';
    for (var n = 0; n < el.childNodes.length; n++) {
      if (el.childNodes[n].nodeType === 3) text += el.childNodes[n].nodeValue;
    }
    text = text.trim();

    var style = null;
    try {
      style = getComputedStyle(el);
    } catch (e) {
      return false;
    }

    var radius = style.borderRadius || '';
    var round = radius.indexOf('%') > -1 || parseFloat(radius) >= w / 2 - 2;

    // 3) Round initial-letter placeholder (contact without a photo).
    //    Must contain a LETTER — this is what keeps numeric unread badges
    //    and emoji reaction pills out of the avatar set.
    if (round && text.length >= 1 && text.length <= 2) {
      return hasLetter(text);
    }
    if (text) return false; // any other text-bearing leaf is not an avatar

    // 4) Painted avatar: a real background IMAGE (url(...), not a gradient),
    //    round. role=button is allowed HERE because WhatsApp group-message
    //    avatars are literally `div[role="button"]` painted with the photo.
    //    Square background-image divs (link preview thumbs, map previews)
    //    are excluded by the `round` requirement.
    var bg = style.backgroundImage;
    if (round && bg && bg !== 'none' && bg.indexOf('url(') > -1) return true;

    // Other round UI buttons (scroll-to-bottom, camera, play overlay) carry
    // no background image — never treat them as avatars.
    var role = el.getAttribute('role');
    if (role === 'button' || role === 'menuitem' || role === 'tab') return false;

    // 5) Empty round leaf div inside a pane — avatar painted by class CSS
    //    (covers class-based gradients that url() would miss).
    if (el.children.length === 0 && round) return true;

    return false;
  }

  function scanAvatars() {
    if (!avatarDetectionWanted() || document.hidden) return;

    var toAdd = [];
    var toRemove = [];

    function collect(el) {
      if (classifyAvatar(el)) {
        if (!el.classList.contains('gb-avatar')) toAdd.push(el);
      } else if (el.classList.contains('gb-avatar')) {
        toRemove.push(el);
      }
    }

    // Pass 1 (highest confidence, cheapest): WDS avatar wrappers anywhere on
    // the page. The inline --x-width token does not depend on obfuscated
    // class names, and it covers photo avatars AND letter placeholders.
    // Run first with its own budget so it is never starved by pass 2.
    var wdsNodes = document.querySelectorAll('div[style*="--x-width"]');
    var wdsBudget = AVATAR_SCAN_BUDGET;
    for (var w = 0; w < wdsNodes.length && wdsBudget > 0; w++, wdsBudget--) {
      collect(wdsNodes[w]);
    }

    // Pass 2: chat panes — generic geometry detection for everything the
    // WDS hook does not cover (Telegram avatars, legacy WhatsApp views,
    // class-painted divs).
    var scopes = paneScopes();
    var budget = AVATAR_SCAN_BUDGET;
    for (var s = 0; s < scopes.length; s++) {
      var scope = scopes[s];
      if (!scope) continue;
      var nodes = scope.querySelectorAll('img, div, span');
      for (var i = 0; i < nodes.length && budget > 0; i++, budget--) {
        collect(nodes[i]);
      }
    }

    // WRITE pass — all reads are done, so layout is invalidated only once.
    for (var a = 0; a < toAdd.length; a++) toAdd[a].classList.add('gb-avatar');
    for (var r = 0; r < toRemove.length; r++) toRemove[r].classList.remove('gb-avatar');
  }

  /* Shared scheduler: avatar marks and direction marks are re-evaluated on the
     same triggers (DOM mutations, scroll, tab focus) with one cooldown. */
  var scanTimer = null;
  var scanLastRun = 0;

  function scheduleScan(delay) {
    if (!avatarDetectionWanted() && !directionDetectionWanted()) return;
    if (scanTimer) return;
    // Cooldown: WhatsApp mutates constantly (typing dots, timestamps). Never
    // run the scans more often than every ~600 ms, no matter the mutation
    // rate. Self-terminating: a scan that changes nothing produces no
    // mutations, so our own class writes cannot keep the loop alive.
    var since = Date.now() - scanLastRun;
    var wait = typeof delay === 'number' ? delay : 250;
    if (since < 600) wait = Math.max(wait, 600 - since);
    scanTimer = setTimeout(function () {
      scanTimer = null;
      scanLastRun = Date.now();
      scanAvatars();
      scanDirections();
    }, wait);
  }

  function clearAvatarMarks() {
    var marked = document.querySelectorAll('.gb-avatar');
    for (var i = 0; i < marked.length; i++) marked[i].classList.remove('gb-avatar');
  }

  function applyAutoDetect() {
    var needAvatars = avatarDetectionWanted();
    var needDirections = directionDetectionWanted();

    if (needAvatars || needDirections) {
      startScanObserver();
      scheduleScan(0);
    } else {
      stopScanObserver();
    }
    if (!needAvatars) clearAvatarMarks();
    if (!needDirections) clearDirectionMarks();
  }

  function startScanObserver() {
    if (scanObserver) return;
    if (!window.MutationObserver) return;
    // documentElement always exists once `root` does, so the observer can
    // catch the body being inserted later during document_start.
    scanObserver = new MutationObserver(function () {
      scheduleScan();
    });
    scanObserver.observe(document.documentElement, {
      childList: true,
      subtree: true,
      // WhatsApp lazy-loads avatars by swapping style/class on an existing
      // node — without attribute watching, newly loaded avatars are missed.
      attributes: true,
      attributeFilter: ['style', 'class']
    });
    window.addEventListener('scroll', onScanScroll, true);
  }

  function onScanScroll() {
    // Don't rescan more than ~3×/second while the user scrolls a long list.
    if (Date.now() - scanLastRun < 300) return;
    scheduleScan(220);
  }

  function stopScanObserver() {
    if (scanObserver) {
      scanObserver.disconnect();
      scanObserver = null;
    }
    window.removeEventListener('scroll', onScanScroll, true);
  }

  /* ------------------------------------------------------------------ *
   * Custom selectors (Options → per-site textarea)
   * ------------------------------------------------------------------ */

  function applyCustomSelectors() {
    if (!siteEnabled()) {
      revealableExtra = [];
      removeCustomSheet();
      return;
    }

    var cfg = typeof D.siteConfig === 'function'
      ? D.siteConfig(settings, site)
      : ((settings.sites && settings.sites[site]) || {});
    var raw = '';
    if (isCustomSite) {
      raw = (cfg && cfg.extraSelectors) || '';
    } else {
      var targets = targetsMap();
      raw = targets && targets.custom ? ((cfg && cfg.extraSelectors) || '') : '';
    }

    var parsed = typeof D.parseSelectorLines === 'function'
      ? D.parseSelectorLines(raw)
      : (typeof D.validateSelectorLines === 'function'
          ? {
              entries: D.validateSelectorLines(raw).valid.map(function (sel, idx) {
                return { line: idx + 1, raw: sel, urlPattern: '', selector: sel, formatted: sel };
              })
            }
          : {
              entries: String(raw)
                .split('\n')
                .map(function (s) { return s.trim(); })
                .filter(Boolean)
                .filter(function (sel) {
                  try {
                    document.querySelector(sel);
                    return true;
                  } catch (e) {
                    return false; // invalid selector — skip instead of breaking the sheet
                  }
                })
                .map(function (sel, idx) {
                  return { line: idx + 1, raw: sel, urlPattern: '', selector: sel, formatted: sel };
                })
            });

    var matcher = typeof D.urlMatchesPattern === 'function' ? D.urlMatchesPattern : null;
    var activeEntries = parsed.entries.filter(function (entry) {
      if (!entry.urlPattern) return true;
      return matcher ? matcher(location.href, entry.urlPattern) : true;
    });

    var lines = activeEntries.map(function (entry) { return entry.selector; });
    revealableExtra = lines;
    var wantCustomPanic = isCustomSite && settings.panic === true;

    if (!lines.length && !wantCustomPanic) {
      removeCustomSheet();
      return;
    }

    // Built-in sites keep the exact master custom-selector rule (zero regression).
    if (!isCustomSite) {
      var builtInCss = lines
        .map(function (sel) {
          return (
            sel + ' { filter: blur(var(--gb-blur)) !important; transition: filter 0.12s ease; }\n' +
            'html.gb-on.gb-hover ' + sel + ':hover { filter: none !important; }\n' +
            'html.gb-on.gb-click ' + sel + '.gb-revealed { filter: none !important; }\n' +
            'html.gb-on.gb-click ' + sel + ' .gb-revealed { filter: none !important; }'
          );
        })
        .join('\n');
      if (!writeCustomSheet(builtInCss)) writeCustomStyleEl(builtInCss);
      return;
    }

    // Custom sites reuse the same proven master hover/click formula (no user-select
    // flip, no blur(0px) subtree paint invalidation), adding grayscale only when on.
    var graySuffix = settings.behavior && settings.behavior.grayscale ? ' grayscale(1)' : '';
    var blocks = lines.map(function (sel) {
      return (
        'html.gb-on ' + sel + ' { filter: blur(var(--gb-blur))' + graySuffix + ' !important; transition: filter 0.12s ease; }\n' +
        'html.gb-on.gb-hover ' + sel + ':hover { filter: none !important; }\n' +
        'html.gb-on.gb-click ' + sel + '.gb-revealed { filter: none !important; }\n' +
        'html.gb-on.gb-click ' + sel + ' .gb-revealed { filter: none !important; }'
      );
    });

    if (wantCustomPanic) {
      blocks.push(
        'html.gb-on.gb-panic.gb-custom body > :not([data-ghostblur-picker]):not([data-ghostblur]) {\n' +
        '  filter: blur(var(--gb-panic-blur))' + graySuffix + ' !important;\n' +
        '  transition: filter 0.12s ease;\n' +
        '}\n' +
        'html.gb-on.gb-panic.gb-custom.gb-apphover:hover body > :not([data-ghostblur-picker]):not([data-ghostblur]) {\n' +
        '  filter: none !important;\n' +
        '}'
      );
    }

    var css = blocks.join('\n');
    if (!writeCustomSheet(css)) writeCustomStyleEl(css);
  }

  /* Prefer a constructable stylesheet: the page CSP cannot block it, unlike a
     <style> element appended to the DOM. Fall back to <style> if unsupported. */
  function writeCustomSheet(css) {
    try {
      if (typeof CSSStyleSheet !== 'function' || !document.adoptedStyleSheets) return false;
      if (!customSheetCSS) customSheetCSS = new CSSStyleSheet();
      if (document.adoptedStyleSheets.indexOf(customSheetCSS) === -1) {
        document.adoptedStyleSheets = document.adoptedStyleSheets.concat([customSheetCSS]);
      }
      customSheetCSS.replaceSync(css);
      if (customStyleEl && customStyleEl.parentNode) customStyleEl.parentNode.removeChild(customStyleEl);
      customStyleEl = null;
      return true;
    } catch (e) {
      return false;
    }
  }

  function writeCustomStyleEl(css) {
    if (!customStyleEl) {
      customStyleEl = document.createElement('style');
      customStyleEl.setAttribute('data-ghostblur', 'custom');
    }
    customStyleEl.textContent = css;
    if (!customStyleEl.parentNode) {
      (document.head || document.documentElement).appendChild(customStyleEl);
    }
  }

  function removeCustomSheet() {
    if (customSheetCSS) {
      try {
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter(function (sheet) {
          return sheet !== customSheetCSS;
        });
      } catch (e) {
        /* ignore */
      }
    }
    if (customStyleEl && customStyleEl.parentNode) customStyleEl.parentNode.removeChild(customStyleEl);
    customStyleEl = null;
  }

  /* ------------------------------------------------------------------ *
   * Auto-blur while the tab is not visible
   * ------------------------------------------------------------------ */

  function applyVisibility() {
    if (!root) return;
    var hide = !!(settings.behavior && settings.behavior.hideOnTabSwitch && siteEnabled() && document.hidden);
    root.classList.toggle('gb-hidden', hide);
    // Coming back to the tab re-blurs everything; rescan too, since scans are
    // skipped while hidden (no layout to measure).
    if (!document.hidden) scheduleScan(50);
  }

  document.addEventListener('visibilitychange', applyVisibility);
  window.addEventListener('focus', applyVisibility);
  window.addEventListener('blur', applyVisibility);

  /* ------------------------------------------------------------------ *
   * Tab title protection
   * ------------------------------------------------------------------ */

  function applyTitleGuard() {
    var wanted = !!(settings.behavior && settings.behavior.protectTitle && siteEnabled());
    if (wanted) startTitleGuard();
    else stopTitleGuard();
  }

  function startTitleGuard() {
    if (titleObserver) {
      hideTitleNow();
      return;
    }
    realTitle = document.title;
    var head = document.head || document.documentElement;
    if (head && window.MutationObserver) {
      titleObserver = new MutationObserver(hideTitleNow);
      titleObserver.observe(head, { childList: true, subtree: true, characterData: true });
    }
    hideTitleNow();
  }

  function hideTitleNow() {
    if (hidingTitle) return;
    var want = D.protectedTitle(settings, site);
    if (document.title !== want) {
      realTitle = document.title;
      hidingTitle = true;
      try {
        document.title = want;
      } finally {
        hidingTitle = false;
      }
    }
  }

  function stopTitleGuard() {
    if (titleObserver) {
      titleObserver.disconnect();
      titleObserver = null;
    }
    if (realTitle && document.title !== realTitle) {
      try {
        document.title = realTitle;
      } catch (e) {
        /* ignore */
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * Click-to-reveal
   * ------------------------------------------------------------------ */

  function bindClickReveal() {
    if (clickBound) return;
    clickBound = true;
    document.addEventListener('click', onClickReveal, true);
  }

  /* Panes are only revealable through panic/hidden mode. Clicking an avatar
     inside the chat list must reveal that row's avatar, not the whole pane —
     so pane selectors are excluded from the normal click-reveal walk. */
  var PANE_SELECTOR = '#pane-side,#main,#column-left,#column-center,#column-right,.chatlist,[data-testid="conversation-panel-wrapper"]' +
    /* Discord panels (class prefixes are release-stable) */
    ',[class*="sidebar"],[class*="chatContent"],[class*="membersWrap"],[class*="guilds"]';

  function isPaneElement(el) {
    try {
      return el.matches && el.matches(PANE_SELECTOR);
    } catch (e) {
      return false;
    }
  }

  function onClickReveal(event) {
    if (root.classList.contains('gb-picking')) return;
    if (!settings.behavior || !settings.behavior.clickToReveal || !siteEnabled()) return;
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    var node = event.target;
    if (!node || node.nodeType !== 1) return;

    var selector = revealableSelector();
    if (!selector) return;
    var chain = [];
    var cur = node;
    var depth = 0;
    while (cur && cur !== root && depth < 14) {
      try {
        if (cur.matches && cur.matches(selector) && !isPaneElement(cur)) chain.push(cur);
      } catch (e) {
        /* ignore */
      }
      cur = cur.parentElement;
      depth++;
    }
    if (!chain.length) return;

    // The outermost match is the message bubble / chat row / avatar — reveal
    // it and the CSS cascade reveals everything inside.
    var top = chain[chain.length - 1];
    if (top.classList.contains('gb-revealed')) {
      chain.forEach(function (el) { el.classList.remove('gb-revealed'); });
    } else {
      top.classList.add('gb-revealed');
    }
    // Never preventDefault: the site must still receive its own click.
  }

  function bindEsc() {
    if (escBound) return;
    escBound = true;
    document.addEventListener(
      'keydown',
      function (event) {
        if (event.key !== 'Escape') return;
        var revealed = document.querySelectorAll('.gb-revealed');
        if (!revealed.length) return;
        for (var i = 0; i < revealed.length; i++) revealed[i].classList.remove('gb-revealed');
      },
      true
    );
  }

  /* ------------------------------------------------------------------ *
   * MAIN world bridge (title setter + notification redaction)
   * ------------------------------------------------------------------ */

  function pushMainWorldConfig() {
    var payload = {
      enabled: siteEnabled(),
      protectTitle: !!(settings.behavior && settings.behavior.protectTitle),
      redactNotifications: !isCustomSite && !!(settings.behavior && settings.behavior.redactNotifications),
      titleText: D.protectedTitle(settings, site)
    };
    try {
      window.dispatchEvent(new CustomEvent('ghostblur:config', { detail: JSON.stringify(payload) }));
    } catch (e) {
      /* ignore */
    }
  }

  /* The MAIN world script may load before or after this one, and a plain
     dispatch can race with its listener registration. It announces itself
     with `ghostblur:ready`, and we answer with the current config. */
  function listenForMainWorld() {
    window.addEventListener('ghostblur:ready', pushMainWorldConfig);
  }

  /* ------------------------------------------------------------------ *
   * Re-apply guard — the page can wipe <html> classes
   *
   * Discord's React bundle assigns documentElement.className directly
   * during boot (whole-string assignment, not classList), which silently
   * removes every gb-* class we set at document_start. WhatsApp mutates
   * the class attribute too. Both applies from boot() run BEFORE that, so
   * the classes are applied and then lost — and the only re-apply used to
   * be storage.onChanged (i.e. toggling off/on in the popup). This tiny
   * attribute observer re-applies whenever the classes disappear.
   * ------------------------------------------------------------------ */

  var classObserver = null;
  var applying = false;

  function ensureApplied() {
    if (tornDown || applying || !root) return;
    if (!siteEnabled()) return;
    if (root.classList.contains('gb-on') && root.style.getPropertyValue('--gb-blur') !== '') return;
    applying = true;
    try {
      apply();
    } finally {
      applying = false;
    }
  }

  function startClassObserver() {
    if (classObserver || !window.MutationObserver) return;
    classObserver = new MutationObserver(ensureApplied);
    // Only the root's own class/style — no subtree, so this stays cheap even
    // though Discord mutates the DOM constantly.
    classObserver.observe(root, { attributes: true, attributeFilter: ['class', 'style'] });
  }

  /* ------------------------------------------------------------------ *
   * Boot
   * ------------------------------------------------------------------ */

  function onUrlMaybeChanged() {
    if (tornDown) return;
    if (location.href === lastAppliedUrl) {
      applyVisibility();
      return;
    }
    lastAppliedUrl = location.href;
    applyCustomSelectors();
    applyVisibility();
  }

  function bindNavigationWatchers() {
    if (navBound) return;
    navBound = true;
    window.addEventListener('ghostblur:urlchange', onUrlMaybeChanged);
    window.addEventListener('popstate', onUrlMaybeChanged);
    window.addEventListener('hashchange', onUrlMaybeChanged);
    try {
      if (window.navigation && typeof window.navigation.addEventListener === 'function') {
        window.navigation.addEventListener('currententrychange', onUrlMaybeChanged);
      }
    } catch (e) {
      /* ignore */
    }
  }

  function unbindNavigationWatchers() {
    if (!navBound) return;
    navBound = false;
    window.removeEventListener('ghostblur:urlchange', onUrlMaybeChanged);
    window.removeEventListener('popstate', onUrlMaybeChanged);
    window.removeEventListener('hashchange', onUrlMaybeChanged);
    try {
      if (window.navigation && typeof window.navigation.removeEventListener === 'function') {
        window.navigation.removeEventListener('currententrychange', onUrlMaybeChanged);
      }
    } catch (e) {
      /* ignore */
    }
  }

  function teardown() {
    tornDown = true;
    if (scanObserver) {
      scanObserver.disconnect();
      scanObserver = null;
    }
    if (classObserver) {
      classObserver.disconnect();
      classObserver = null;
    }
    unbindNavigationWatchers();
    stopTitleGuard();
    removeCustomSheet();
    revealableExtra = [];
    if (root) {
      root.classList.remove('gb-on', 'gb-panic', 'gb-hidden', 'gb-custom', 'gb-picking');
      root.style.removeProperty('--gb-blur');
      root.style.removeProperty('--gb-panic-blur');
    }
    var revealed = document.querySelectorAll('.gb-revealed');
    for (var i = 0; i < revealed.length; i++) revealed[i].classList.remove('gb-revealed');
    if (window.GhostBlurPicker) {
      if (typeof window.GhostBlurPicker.destroyPanel === 'function') {
        window.GhostBlurPicker.destroyPanel();
      } else if (typeof window.GhostBlurPicker.stop === 'function') {
        window.GhostBlurPicker.stop();
      }
    }
    try {
      window.dispatchEvent(new CustomEvent('ghostblur:config', {
        detail: JSON.stringify({ enabled: false, protectTitle: false, redactNotifications: false })
      }));
    } catch (e) {
      /* ignore */
    }
  }

  function boot() {
    listenForMainWorld();
    apply(); // optimistic defaults first — no unblurred flash

    // Discord (and sometimes WhatsApp) wipe <html> classes after boot —
    // watch for that and re-apply. Started before the storage read so the
    // guard is active for the earliest possible wipe.
    startClassObserver();

    D.getSettings(function (stored) {
      if (tornDown) return;
      settings = stored;
      apply();
    });

    try {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (tornDown) return;
        if (area !== 'sync' && area !== 'local') return;
        if (!changes.settings) return;
        settings = D.normalize(changes.settings.newValue);
        apply();
      });
    } catch (e) {
      /* ignore */
    }

    // Re-apply URL-scoped custom selectors & visibility on SPA navigation.
    bindNavigationWatchers();

    // Popup & service-worker runtime messages.
    try {
      chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
        if (!message) return;
        if (message.type === 'ghostblur:ping') {
          sendResponse({ ok: true, site: site, isCustomSite: isCustomSite });
          return true;
        }
        if (message.type === 'ghostblur:teardown') {
          teardown();
          sendResponse({ ok: true });
          return true;
        }
        if (message.type !== 'ghostblur:rehide') return;
        var revealed = document.querySelectorAll('.gb-revealed');
        for (var i = 0; i < revealed.length; i++) revealed[i].classList.remove('gb-revealed');
        sendResponse({ ok: true, cleared: revealed.length });
        return true;
      });
    } catch (e) {
      /* ignore */
    }
  }

  if (root) {
    boot();
  } else {
    var onReady = function () {
      document.removeEventListener('readystatechange', onReady);
      root = document.documentElement;
      if (root) boot();
    };
    document.addEventListener('readystatechange', onReady);
  }
})();
