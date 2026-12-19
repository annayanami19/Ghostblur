/*
 * GhostBlur — i18n (Indonesian + English).
 *
 * Classic script, loaded AFTER defaults.js in the popup, options page and
 * service worker. English target/hint/behavior labels are seeded from
 * GhostBlurDefaults — defaults.js stays the single source of those catalogs;
 * this module carries every other string plus the Indonesian dictionary.
 *
 * Exposes a single global: GhostBlurI18N.
 *
 * HTML: data-i18n (textContent), data-i18n-title, data-i18n-placeholder,
 * data-i18n-aria. JS: GhostBlurI18N.t(key, vars) with {var} placeholders.
 */
var GhostBlurI18N = (function () {
  'use strict';

  var LANGS = ['en', 'id'];

  /* English seeds for the shared catalogs (source: defaults.js). */
  var enSeeds = { target: {}, hint: {}, behavior: {}, targetD: {}, hintD: {} };
  (function seedFromDefaults() {
    var D = self.GhostBlurDefaults;
    if (!D) return;
    D.TARGET_KEYS.forEach(function (k) {
      enSeeds.target[k] = D.TARGET_LABELS[k];
      enSeeds.hint[k] = D.TARGET_HINTS[k];
    });
    D.TARGET_KEYS_DISCORD.forEach(function (k) {
      enSeeds.targetD[k] = D.TARGET_LABELS_DISCORD[k];
      enSeeds.hintD[k] = D.TARGET_HINTS_DISCORD[k];
    });
    D.BEHAVIOR_KEYS.forEach(function (k) {
      enSeeds.behavior[k] = D.BEHAVIOR_LABELS[k];
    });
  })();

  var dict = {
    en: {
      /* status pill */
      'status.off': 'Off',
      'status.panic': 'Panic',
      'status.siteOff': 'Site off',
      'status.active': 'Active',
      'status.unsupported': 'Not active here',
      'status.unregistered': 'Not enabled',

      /* confirm dialog (popup + options) */
      'confirm.reset': 'Reset all GhostBlur settings to defaults?',

      /* popup */
      'popup.siteUnsupported': 'Not a supported page',
      'popup.unsupportedAlert': 'GhostBlur cannot run on browser internal pages or the Chrome Web Store. Open a regular website or a supported chat app.',
      'popup.customEnableTitle': 'Enable on {site}',
      'popup.customEnableDesc': 'This site is not registered yet. Enable GhostBlur here to pick and blur specific elements on {site}.',
      'popup.customEnableBtn': 'Enable on {site}',
      'popup.customPermissionNote': 'Chrome will ask permission for {site} only. Built-in chat sites are unaffected.',
      'popup.customPermissionDenied': 'Permission was declined. GhostBlur cannot run on {site} without host access.',
      'popup.customSelectorsTitle': 'Blurred elements — {site}',
      'popup.customSelectorsEmptyHint': 'No elements added yet. Click Pick element, then click any part of the page to blur it.',
      'popup.customSelectorCount': '{count} saved',
      'popup.customPrivacyNote': 'Tab-title protection and Panic mode follow your Behavior settings.',
      'popup.customRemoveSelector': 'Remove selector',
      'popup.customPermissionRevoked': 'Site permission was revoked in Chrome. Grant access again to resume blurring.',
      'popup.customRegrantBtn': 'Allow again',
      'popup.extensionEnabled': 'Extension enabled',
      'popup.extensionEnabledHint': 'Master switch for all sites',
      'popup.siteToggle': 'Blur on this site',
      'popup.siteToggleHint': 'Only affects the current site',
      'popup.blurOnSite': 'Blur on {site}',
      'popup.panic': 'Panic mode',
      'popup.panicOn': 'Panic mode — ON',
      'popup.rehide': 'Re-hide all',
      'popup.rehideTitle': 'Removes click-reveals on the current tab',
      'popup.pickElement': 'Pick element',
      'popup.pickElementTitle': 'Click an element on the page to blur it',
      'popup.strength': 'Blur strength',
      'popup.strengthHint': 'Also previewed live on the current tab.',
      'popup.whatToBlur': 'What to blur',
      'popup.whatToBlurSite': 'What to blur — {site}',
      'popup.cyclePreset': 'Cycle preset',
      'popup.preset': 'Preset: {name}',
      'popup.tabMain': 'Main',
      'popup.tabBehavior': 'Behavior',
      'popup.sectionsLabel': 'Popup sections',
      'popup.behavior': 'Behavior',
      'popup.allSettings': 'All settings…',
      'popup.reset': 'Reset',
      'popup.language': 'Language',
      'popup.languageHint': 'Used in the popup, this page and the right-click menu.',

      /* language picker labels — shown in their own language */
      'lang.auto': 'Auto (browser)',
      'lang.en': 'English',
      'lang.id': 'Bahasa Indonesia',

      /* options — general */
      'options.title': 'GhostBlur — Settings',
      'options.subtitle': 'Privacy blur for WhatsApp, Telegram, Discord & custom sites',
      'options.masterSwitchTitle': 'Master switch',
      'options.general': 'General',
      'options.strengthHint': 'Applied to messages, media and every other target.',
      'options.previewLive': 'Live preview',
      'options.previewWA': 'WhatsApp',
      'options.previewTG': 'Telegram',
      'options.previewDiscord': 'Discord',
      'options.previewOff': 'off',
      'options.previewAriaWA': 'Live blur preview — WhatsApp',
      'options.previewAriaTG': 'Live blur preview — Telegram',
      'options.previewAriaDiscord': 'Live blur preview — Discord',
      'options.previewHint': 'The previews run the real blur engine: every toggle above, the strength slider and panic mode react instantly. Hover a blurred part to peek; with click-to-reveal on, click reveals it until Esc. “Search results” and “Custom selectors” only appear on the real sites.',
      'options.previewHintDiscord': 'The Discord preview uses the stable prefix hooks (messageListItem, name_, username, …). Best-effort hooks can drift when Discord redesigns its DOM.',
      'options.language': 'Language',
      'options.languageHint': 'Used in the popup, this page and the right-click menu.',

      /* options — privacy extras */
      'options.privacyExtras': 'Privacy extras',
      'options.tabTitle': 'Replacement tab title',
      'options.tabTitleHint': 'Shown while “Hide unread count in tab title” is on. Empty = use the site\'s neutral name.',
      'options.tabTitlePlaceholder': 'e.g. Inbox',
      'options.titleProtectNote': 'WhatsApp and Telegram keep rewriting the tab title with the contact name and unread count. GhostBlur fights back twice: the content script observes the title element, and a page-context hook swallows programmatic',
      'options.titleProtectNoteTail': 'writes.',

      /* options — backup & sync */
      'options.backup': 'Backup & sync',
      'options.backupHint1': 'Settings live in',
      'options.backupHint2': ', so they follow your Chrome profile. Export writes a small JSON file you can import on another machine.',
      'options.export': 'Export settings',
      'options.import': 'Import settings',
      'options.resetAll': 'Reset everything',

      /* options — what to blur / sites / custom sites / shortcuts / about / status messages */
      'options.targetsGeneral': 'What to blur — WhatsApp & Telegram',
      'options.targetsDiscord': 'What to blur — Discord',
      'options.allOn': 'All on',
      'options.allOff': 'All off',
      'options.strengthOverride': 'Strength override',
      'options.strengthOverrideHint': '0 = use the global strength.',
      'options.customSelectorsHint': 'One CSS selector per line. Add an optional URL filter with @url(/path/*) .selector (supports * wildcard) to limit it to specific pages/menus.',
      'options.pickElement': 'Pick element',
      'options.pickElementHint': 'Or pick an element visually on the site — its selector is added here automatically.',
      'options.pickElementOpened': 'Picker opened on {site}. Switch to that tab and click an element.',
      'options.pickElementError': 'Could not reach the tab. Reload the site and try again.',
      'options.customSites': 'Custom sites',
      'options.customSitesHint': 'Enable GhostBlur on other websites using custom selectors. Chrome asks permission per domain; built-in chat sites above stay unchanged.',
      'options.customSitePlaceholder': 'e.g. github.com or https://app.slack.com',
      'options.addCustomSite': 'Add site',
      'options.customSitesCount': '{count} / {max} sites',
      'options.customSitesEmpty': 'No custom websites yet. Open any site and click Enable in the GhostBlur popup, or add a domain above.',
      'options.removeCustomSite': 'Remove',
      'options.confirmRemoveCustomSite': 'Remove {site} ({count} saved selectors) and revoke GhostBlur access to this site?',
      'options.customSiteAdded': '{site} added. You can now pick elements to blur on that site.',
      'options.customSiteRemoved': '{site} removed.',
      'options.customPermissionRevoked': 'Permission revoked in Chrome.',
      'options.regrantPermission': 'Allow again',
      'options.customRegrantOk': 'Access restored for {site}.',
      'options.customNeedPermissionFirst': 'Permission for {site} is revoked. Click Allow again first.',
      'options.customEmptyWarning': 'No elements added yet. Click Pick element or enter at least one CSS selector above.',
      'options.customValidationValid': '{count} valid selector(s).',
      'options.customValidationInvalid': '{valid} valid, {invalid} invalid syntax (line {line}: {sample}).',
      'options.customValidationEmpty': 'No selectors saved yet.',
      'options.selectorEmpty': 'No custom selectors yet. Click Pick element or add one below.',
      'options.selectorAddPlaceholder': 'Add selector (e.g. .sidebar or @url(/path/*) .panel)',
      'options.selectorAddBtn': 'Add',
      'options.selectorSelectAll': 'Select all',
      'options.selectorSelectedCount': '{selected} / {total} selected',
      'options.selectorDeleteSelected': 'Delete selected ({count})',
      'options.selectorDeleted': 'Deleted {count} selector(s).',
      'options.selectorAdded': 'Selector added.',
      'options.selectorDuplicate': 'Selector is already in the list.',
      'options.selectorInvalid': 'Invalid selector or @url(...) syntax.',
      'options.selectorLimit': '4000-character limit reached — delete unused selectors first.',
      'options.selectorInvalidBadge': 'invalid',
      'options.collapseCard': 'Collapse',
      'options.expandCard': 'Expand',
      'options.selectorCountBadge': '{count} selector(s)',
      'options.customErrEmpty': 'Enter a domain or URL first (e.g. github.com).',
      'options.customErrScheme': 'Only http:// and https:// websites are supported.',
      'options.customErrBlocked': 'Browser internal pages and the Chrome Web Store cannot be modified by extensions.',
      'options.customErrInvalid': 'Invalid domain format (avoid wildcards or spaces). Example: app.slack.com.',
      'options.customErrBuiltin': '{site} is already a built-in site — configure it in its dedicated section above.',
      'options.customErrDuplicate': '{site} is already in the Custom sites list.',
      'options.customErrLimit': 'Maximum {max} custom sites reached. Remove an unused site first.',
      'options.customErrDenied': 'Chrome permission for {site} was declined. GhostBlur cannot run on that site without access.',
      'options.shortcuts': 'Keyboard shortcuts',
      'options.shortcutGlobal': 'Toggle globally',
      'options.shortcutSite': 'Toggle current site',
      'options.shortcutPanic': 'Panic mode',
      'options.shortcutDefaultB': 'Default: Alt+Shift+B',
      'options.shortcutDefaultS': 'Default: Alt+Shift+S',
      'options.shortcutDefaultP': 'Default: Alt+Shift+P',
      'options.changeShortcuts': 'Change shortcuts…',
      'options.shortcutsHint': 'Shortcuts work on supported and registered custom sites. While panic mode is on, everything is blurred — hover a pane or click it to peek.',
      'options.about': 'About',
      'options.aboutTagline': ' — no build step, no external requests, no telemetry.',
      'options.aboutBody': ' All processing happens locally in your browser. The blur is cosmetic: it hides content from shoulders and screenshots, not from anyone with developer tools.',
      'options.aboutSelectors': 'Sites redesign their DOM regularly. If a new element stops being blurred, add its selector in the per-site “Custom selectors” box above — no code changes needed.',
      'options.presetApplied': 'Preset applied.',
      'options.exported': 'Settings exported.',
      'options.exportFailed': 'Export failed: {msg}',
      'options.imported': 'Settings imported.',
      'options.importFailed': 'Import failed — not a valid GhostBlur JSON file.',
      'options.resetDone': 'Everything reset to defaults.',
      'options.linkCopied': 'Link copied — paste it in the address bar to edit shortcuts.',
      'options.openShortcuts': 'Open chrome://extensions/shortcuts in the address bar to edit shortcuts.',
      'options.guide': 'Guide',
      'guide.sitesTitle': '1. Built-in sites, custom sites & presets',
      'guide.sitesBody': 'GhostBlur works out of the box on WhatsApp Web, Telegram Web, and Discord Web. Any other website can also be enabled on demand (opt-in per domain) via the popup or Custom sites below — Chrome asks access only for domains you approve. Use Light, Standard, or Paranoid presets in General (or the popup) to switch chat blur intensity in one click.',
      'guide.peekTitle': '2. Peeking at blurred content',
      'guide.peekBody': 'Hover over any blurred message, photo, name, avatar, or custom element to peek temporarily (when Reveal on hover is on). With Click to reveal enabled, clicking a blurred item keeps it visible until you press Esc or click Re-hide all in the popup. You can also turn on Reveal all on app hover to unblur the whole window while your cursor is inside it.',
      'guide.pickerTitle': '3. Blurring extra or custom-site elements with Element Picker',
      'guide.pickerIntro': 'On custom websites (or when a built-in chat site updates its layout), pick any element to blur without writing CSS:',
      'guide.pickerStep1': 'Open the website, click Enable in the popup (first time only), then click Pick element from the popup, Settings, or the floating panel.',
      'guide.pickerStep2': 'Click one or more elements to add them to the picker queue (click again to remove). Click Parent if you need to widen the last picked selection.',
      'guide.pickerStep3': 'Optionally fill a URL filter (or click Current URL and /*) so the blur applies only on matching pages/menus, then press Save to apply all picked selectors at once.',
      'guide.pickerStep4': 'Press Esc or click Done when finished. Your saved selectors re-apply automatically on future visits and react to in-page navigation.',
      'guide.panelTitle': '4. Quick access via the Custom selector panel',
      'guide.panelBody': 'Turn on Custom selector panel under Behavior (off by default) to show a compact floating panel on supported and custom sites. From there you can launch Element Picker in one click and view or remove saved selectors without opening the extension popup. Enable Allow dragging selector panel to move it anywhere in real time; turn it off to lock it back to the bottom-right corner.',
      'guide.panicTitle': '5. Panic mode, auto re-blur & title protection',
      'guide.panicBody': 'Panic mode (Alt+Shift+P or the popup button) blurs the entire chat window (or the page content on custom sites) immediately when someone walks by; hover or click a pane to peek. Enable Blur when switching tabs to automatically re-hide revealed items when you leave the tab, and turn on Hide unread count in tab title under Behavior to mask tab titles. Customize the neutral tab title under Privacy extras.',
      'guide.persiteTitle': '6. Per-site overrides, shortcuts & backup',
      'guide.persiteBody': 'Each built-in or custom site lets you pause GhostBlur on that site alone, override blur strength, edit Custom selectors line by line, or remove a custom site (which also revokes its Chrome permission). Default shortcuts work on active sites: Alt+Shift+B (toggle globally), Alt+Shift+S (toggle current site), and Alt+Shift+P (panic mode). Settings sync via your Chrome profile; use Backup & sync to export or import a JSON copy anytime.',

      /* behavior hints (options page) */
      'behaviorHint.revealOnHover': 'Hover any blurred element to peek at it.',
      'behaviorHint.clickToReveal': 'Click a blurred element to reveal it until you press Esc.',
      'behaviorHint.hideOnTabSwitch': 'Everything is re-blurred when you switch away from the tab.',
      'behaviorHint.protectTitle': 'The tab title shows a neutral name instead of the chat name and unread count.',
      'behaviorHint.redactNotifications': 'Desktop notifications show a neutral title and “Message hidden by GhostBlur”.',
      'behaviorHint.grayscale': 'Adds a grayscale filter on top of the blur.',
      'behaviorHint.appHoverReveal': 'While the mouse is anywhere over the app, everything unblurs; leaving the window re-blurs. Panic mode keeps blurring regardless.',
      'behaviorHint.pickerPanel': 'Show a small floating panel on supported sites to pick elements and manage custom selectors in one click.',
      'behaviorHint.pickerPanelDraggable': 'Drag the floating panel anywhere on screen. Turn off to snap it back to its default corner.',

      /* service worker */
      'sw.titleDisabled': 'GhostBlur — disabled',
      'sw.titlePanic': 'GhostBlur — PANIC mode is on',
      'sw.titleActive': 'GhostBlur — active',
      'sw.menuSite': 'Toggle blur on this site',
      'sw.menuGlobal': 'Toggle GhostBlur globally',
      'sw.menuPanic': 'Panic mode (blur everything)',

      /* in-page element picker & floating panel */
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
    },

    id: {
      /* status pill */
      'status.off': 'Nonaktif',
      'status.panic': 'Panik',
      'status.siteOff': 'Situs nonaktif',
      'status.active': 'Aktif',
      'status.unsupported': 'Tidak aktif di sini',
      'status.unregistered': 'Belum aktif',

      /* confirm dialog (popup + options) */
      'confirm.reset': 'Reset semua pengaturan GhostBlur ke bawaan?',

      /* popup */
      'popup.siteUnsupported': 'Halaman tidak didukung',
      'popup.unsupportedAlert': 'GhostBlur tidak dapat berjalan di halaman internal browser atau Chrome Web Store. Buka situs web biasa atau aplikasi chat yang didukung.',
      'popup.customEnableTitle': 'Aktifkan di {site}',
      'popup.customEnableDesc': 'Situs ini belum terdaftar. Aktifkan GhostBlur di sini untuk memilih dan memblur elemen tertentu di {site}.',
      'popup.customEnableBtn': 'Aktifkan di {site}',
      'popup.customPermissionNote': 'Chrome hanya meminta izin untuk {site}. Situs chat bawaan tidak terpengaruh.',
      'popup.customPermissionDenied': 'Izin ditolak. GhostBlur tidak dapat berjalan di {site} tanpa izin akses domain.',
      'popup.customSelectorsTitle': 'Elemen diblur — {site}',
      'popup.customSelectorsEmptyHint': 'Belum ada elemen yang ditambahkan. Klik Pilih elemen, lalu klik bagian halaman yang ingin diblur.',
      'popup.customSelectorCount': '{count} tersimpan',
      'popup.customPrivacyNote': 'Proteksi judul tab dan Mode panik mengikuti pengaturan Perilaku.',
      'popup.customRemoveSelector': 'Hapus selektor',
      'popup.customPermissionRevoked': 'Izin situs ini dicabut di Chrome. Izinkan ulang agar blur aktif kembali.',
      'popup.customRegrantBtn': 'Izinkan ulang',
      'popup.extensionEnabled': 'Aktifkan ekstensi',
      'popup.extensionEnabledHint': 'Saklar utama untuk semua situs',
      'popup.siteToggle': 'Blur di situs ini',
      'popup.siteToggleHint': 'Hanya memengaruhi situs saat ini',
      'popup.blurOnSite': 'Blur di {site}',
      'popup.panic': 'Mode panik',
      'popup.panicOn': 'Mode panik — AKTIF',
      'popup.rehide': 'Sembunyikan semua',
      'popup.rehideTitle': 'Menghapus hasil klik-reveal di tab saat ini',
      'popup.pickElement': 'Pilih elemen',
      'popup.pickElementTitle': 'Klik elemen di halaman untuk memblur-nya',
      'popup.strength': 'Kekuatan blur',
      'popup.strengthHint': 'Juga dipratinjau langsung di tab saat ini.',
      'popup.whatToBlur': 'Apa yang diblur',
      'popup.whatToBlurSite': 'Apa yang diblur — {site}',
      'popup.cyclePreset': 'Ganti preset',
      'popup.preset': 'Preset: {name}',
      'popup.tabMain': 'Utama',
      'popup.tabBehavior': 'Perilaku',
      'popup.sectionsLabel': 'Bagian popup',
      'popup.behavior': 'Perilaku',
      'popup.allSettings': 'Semua pengaturan…',
      'popup.reset': 'Reset',
      'popup.language': 'Bahasa',
      'popup.languageHint': 'Dipakai di popup, halaman ini, dan menu klik kanan.',

      /* language picker labels — shown in their own language */
      'lang.auto': 'Otomatis (browser)',
      'lang.en': 'English',
      'lang.id': 'Bahasa Indonesia',

      /* shared catalogs — Indonesian */
      'target.messagesIn': 'Pesan masuk',
      'target.messagesOut': 'Pesan keluar',
      'target.media': 'Foto, video & stiker',
      'target.text': 'Teks pesan',
      'target.names': 'Nama kontak & grup',
      'target.chatPreview': 'Pratinjau daftar chat',
      'target.avatars': 'Foto profil',
      'target.badges': 'Lencana belum dibaca',
      'target.timestamps': 'Stempel waktu',
      'target.quoted': 'Pesan kutipan / disematkan',
      'target.search': 'Hasil pencarian',
      'target.custom': 'Selektor kustom',

      /* Discord target set — Indonesian */
      'targetD.messagesIn': 'Semua pesan',
      'targetD.media': 'Foto, video & stiker',
      'targetD.text': 'Teks pesan & embed',
      'targetD.names': 'Nama kontak & grup',
      'targetD.chatPreview': 'Pratinjau daftar DM',
      'targetD.avatars': 'Foto profil',
      'targetD.input': 'Kotak ketik (input pesan)',
      'targetD.badges': 'Lencana belum dibaca',
      'targetD.timestamps': 'Stempel waktu',
      'targetD.quoted': 'Pesan kutipan / disematkan',
      'targetD.search': 'Hasil pencarian',
      'targetD.custom': 'Selektor kustom',

      'hintD.messagesIn': 'Blur semua baris pesan — Discord tidak menandai arah pesan',
      'hintD.media': 'Foto, video, embed, dan penampil gambar, saat pesan tidak diblur',
      'hintD.text': 'Hanya teksnya — gelembung pesan tetap terlihat. Tidak berpengaruh bila Semua pesan sudah mengaburkan barisnya.',
      'hintD.names': 'Username, nama channel, dan daftar member',
      'hintD.chatPreview': 'Pesan terakhir di daftar DM (sidebar kiri)',
      'hintD.avatars': 'Semua foto profil, termasuk placeholder',
      'hintD.input': 'Yang Anda ketik di kotak pesan',
      'hintD.badges': 'Penghitung belum dibaca',
      'hintD.timestamps': 'Waktu dan centang',
      'hintD.quoted': 'Balasan kutipan',
      'hintD.search': 'Panel pencarian pesan',
      'hintD.custom': 'Selektor CSS milik Anda (Options)',

      'hint.messagesIn': 'Termasuk juga pesan bisnis/sistem',
      'hint.messagesOut': 'Pesan yang Anda kirim',
      'hint.text': 'Hanya teksnya — gelembung pesan tetap terlihat. Tidak berpengaruh bila Pesan masuk/keluar sudah mengaburkan seluruh gelembung.',
      'hint.media': 'Berlaku saat pesan itu sendiri tidak diblur',
      'hint.names': 'Daftar chat, header, dan pengirim di grup',
      'hint.chatPreview': 'Pesan terakhir di daftar chat',
      'hint.avatars': 'Semua foto profil, termasuk placeholder',
      'hint.badges': 'Penghitung belum dibaca',
      'hint.timestamps': 'Waktu dan centang',
      'hint.quoted': 'Balasan kutipan dan bilah sematan',
      'hint.search': 'Panel pencarian pesan',
      'hint.custom': 'Selektor CSS milik Anda (Options)',
      'behavior.revealOnHover': 'Tampilkan saat dihover',
      'behavior.clickToReveal': 'Tampilkan saat diklik (toggle)',
      'behavior.hideOnTabSwitch': 'Blur otomatis saat tab tidak terlihat',
      'behavior.protectTitle': 'Sembunyikan jumlah belum dibaca di judul tab',
      'behavior.redactNotifications': 'Sembunyikan isi notifikasi desktop',
      'behavior.grayscale': 'Filter hitam putih tambahan',
      'behavior.appHoverReveal': 'Tampilkan semua saat hover aplikasi',
      'options.title': 'GhostBlur — Pengaturan',
      'options.subtitle': 'Privacy blur untuk WhatsApp, Telegram, Discord & situs kustom',
      'options.masterSwitchTitle': 'Saklar utama',
      'options.general': 'Umum',
      'options.strengthHint': 'Berlaku untuk pesan, media, dan semua target lainnya.',
      'options.previewLive': 'Pratinjau langsung',
      'options.previewWA': 'WhatsApp',
      'options.previewTG': 'Telegram',
      'options.previewDiscord': 'Discord',
      'options.previewOff': 'nonaktif',
      'options.previewAriaWA': 'Pratinjau blur langsung — WhatsApp',
      'options.previewAriaTG': 'Pratinjau blur langsung — Telegram',
      'options.previewAriaDiscord': 'Pratinjau blur langsung — Discord',
      'options.previewHint': 'Pratinjau menjalankan mesin blur yang sebenarnya: setiap saklar di atas, slider kekuatan, dan mode panik langsung bereaksi. Arahkan kursor ke bagian yang diblur untuk mengintip; dengan “tampilkan saat diklik”, klik membukanya sampai Esc. “Hasil pencarian” dan “Selektor kustom” hanya muncul di situs asli.',
      'options.previewHintDiscord': 'Pratinjau Discord memakai hook prefix yang stabil (messageListItem, name_, username, …). Hook best-effort bisa bergeser saat Discord mendesain ulang DOM-nya.',
      'options.language': 'Bahasa',
      'options.languageHint': 'Dipakai di popup, halaman ini, dan menu klik kanan.',

      /* options — privacy extras */
      'options.privacyExtras': 'Ekstra privasi',
      'options.tabTitle': 'Judul tab pengganti',
      'options.tabTitleHint': 'Ditampilkan selama “Sembunyikan jumlah belum dibaca di judul tab” aktif. Kosong = pakai nama netral situs.',
      'options.tabTitlePlaceholder': 'cth. Kotak Masuk',
      'options.titleProtectNote': 'WhatsApp dan Telegram terus menulis ulang judul tab dengan nama kontak dan jumlah belum dibaca. GhostBlur melawannya dua kali: content script mengamati elemen judul, dan hook konteks halaman menelan penulisan programatik',
      'options.titleProtectNoteTail': '.',

      /* options — backup & sync */
      'options.backup': 'Backup & sinkronisasi',
      'options.backupHint1': 'Pengaturan tersimpan di',
      'options.backupHint2': ', jadi mengikuti profil Chrome Anda. Export menulis file JSON kecil yang bisa diimpor di mesin lain.',
      'options.export': 'Ekspor pengaturan',
      'options.import': 'Impor pengaturan',
      'options.resetAll': 'Reset semuanya',

      /* options — what to blur / sites / custom sites / shortcuts / about / status messages */
      'options.targetsGeneral': 'Apa yang diblur — WhatsApp & Telegram',
      'options.targetsDiscord': 'Apa yang diblur — Discord',
      'options.allOn': 'Semua aktif',
      'options.allOff': 'Semua nonaktif',
      'options.strengthOverride': 'Override kekuatan',
      'options.strengthOverrideHint': '0 = pakai kekuatan global.',
      'options.customSelectorsHint': 'Satu selektor CSS per baris. Tambahkan filter URL opsional dengan @url(/path/*) .selektor (mendukung wildcard *) agar hanya aktif di halaman/menu tertentu.',
      'options.pickElement': 'Pilih elemen',
      'options.pickElementHint': 'Atau pilih elemen langsung di situs — selektornya otomatis ditambahkan di sini.',
      'options.pickElementOpened': 'Picker dibuka di {site}. Pindah ke tab itu lalu klik elemen.',
      'options.pickElementError': 'Tidak dapat menghubungi tab. Muat ulang situs lalu coba lagi.',
      'options.customSites': 'Situs kustom',
      'options.customSitesHint': 'Aktifkan GhostBlur di website lain memakai selektor kustom. Chrome meminta izin per domain; situs chat bawaan di atas tidak berubah.',
      'options.customSitePlaceholder': 'cth. github.com atau https://app.slack.com',
      'options.addCustomSite': 'Tambah situs',
      'options.customSitesCount': '{count} / {max} situs',
      'options.customSitesEmpty': 'Belum ada situs kustom. Buka situs mana saja lalu klik Aktifkan di popup GhostBlur, atau tambahkan domain di atas.',
      'options.removeCustomSite': 'Hapus',
      'options.confirmRemoveCustomSite': 'Hapus {site} ({count} selektor tersimpan) dan cabut izin akses GhostBlur untuk situs ini?',
      'options.customSiteAdded': '{site} ditambahkan. Sekarang Anda bisa memilih elemen untuk diblur di situs tersebut.',
      'options.customSiteRemoved': '{site} dihapus.',
      'options.customPermissionRevoked': 'Izin dicabut di Chrome.',
      'options.regrantPermission': 'Izinkan ulang',
      'options.customRegrantOk': 'Akses untuk {site} dipulihkan.',
      'options.customNeedPermissionFirst': 'Izin untuk {site} sedang dicabut. Klik Izinkan ulang dulu.',
      'options.customEmptyWarning': 'Belum ada elemen yang ditambahkan. Klik Pilih elemen atau isi minimal satu selektor CSS di atas.',
      'options.customValidationValid': '{count} selektor valid.',
      'options.customValidationInvalid': '{valid} valid, {invalid} sintaks tidak valid (baris {line}: {sample}).',
      'options.customValidationEmpty': 'Belum ada selektor tersimpan.',
      'options.selectorEmpty': 'Belum ada selektor kustom. Klik Pilih elemen atau tambah di bawah.',
      'options.selectorAddPlaceholder': 'Tambah selektor (cth. .sidebar atau @url(/path/*) .panel)',
      'options.selectorAddBtn': 'Tambah',
      'options.selectorSelectAll': 'Pilih semua',
      'options.selectorSelectedCount': '{selected} / {total} dipilih',
      'options.selectorDeleteSelected': 'Hapus terpilih ({count})',
      'options.selectorDeleted': '{count} selektor dihapus.',
      'options.selectorAdded': 'Selektor ditambahkan.',
      'options.selectorDuplicate': 'Selektor sudah ada di daftar.',
      'options.selectorInvalid': 'Sintaks selektor atau @url(...) tidak valid.',
      'options.selectorLimit': 'Batas 4000 karakter tercapai — hapus selektor yang tidak dipakai dulu.',
      'options.selectorInvalidBadge': 'tidak valid',
      'options.collapseCard': 'Tutup',
      'options.expandCard': 'Buka',
      'options.selectorCountBadge': '{count} selektor',
      'options.customErrEmpty': 'Masukkan domain atau URL situs dulu (cth. github.com).',
      'options.customErrScheme': 'Hanya situs http:// dan https:// yang didukung.',
      'options.customErrBlocked': 'Halaman internal browser dan Chrome Web Store tidak dapat dimodifikasi ekstensi.',
      'options.customErrInvalid': 'Format domain tidak valid (hindari wildcard atau spasi). Contoh: app.slack.com.',
      'options.customErrBuiltin': '{site} sudah menjadi situs bawaan — atur di bagian khususnya di atas.',
      'options.customErrDuplicate': '{site} sudah terdaftar di daftar Situs kustom.',
      'options.customErrLimit': 'Batas maksimal {max} situs kustom tercapai. Hapus situs yang tidak dipakai dulu.',
      'options.customErrDenied': 'Izin Chrome untuk {site} ditolak. GhostBlur tidak dapat berjalan di situs itu tanpa izin akses.',
      'options.shortcuts': 'Pintasan keyboard',
      'options.shortcutGlobal': 'Alihkan global',
      'options.shortcutSite': 'Alihkan situs ini',
      'options.shortcutPanic': 'Mode panik',
      'options.shortcutDefaultB': 'Bawaan: Alt+Shift+B',
      'options.shortcutDefaultS': 'Bawaan: Alt+Shift+S',
      'options.shortcutDefaultP': 'Bawaan: Alt+Shift+P',
      'options.changeShortcuts': 'Ubah pintasan…',
      'options.shortcutsHint': 'Pintasan bekerja di situs bawaan maupun situs kustom terdaftar. Selama mode panik aktif, semuanya diblur — arahkan kursor ke panel atau klik untuk mengintip.',
      'options.about': 'Tentang',
      'options.aboutTagline': ' — tanpa build step, tanpa permintaan eksternal, tanpa telemetri.',
      'options.aboutBody': ' Semua pemrosesan terjadi lokal di browser Anda. Blur bersifat kosmetik: menyembunyikan konten dari pemandangan bahu dan tangkapan layar, bukan dari orang dengan developer tools.',
      'options.aboutSelectors': 'Situs sering mendesain ulang DOM-nya. Bila elemen baru berhenti diblur, tambahkan selektornya di kotak “Selektor kustom” per situs di atas — tanpa perlu ubah kode.',
      'options.presetApplied': 'Preset diterapkan.',
      'options.exported': 'Pengaturan diekspor.',
      'options.exportFailed': 'Ekspor gagal: {msg}',
      'options.imported': 'Pengaturan diimpor.',
      'options.importFailed': 'Impor gagal — bukan file JSON GhostBlur yang valid.',
      'options.resetDone': 'Semuanya telah direset ke bawaan.',
      'options.linkCopied': 'Tautan disalin — tempel di bilah alamat untuk mengubah pintasan.',
      'options.openShortcuts': 'Buka chrome://extensions/shortcuts di bilah alamat untuk mengubah pintasan.',
      'options.guide': 'Panduan',
      'guide.sitesTitle': '1. Situs bawaan, situs kustom & preset cepat',
      'guide.sitesBody': 'GhostBlur aktif bawaan di WhatsApp Web, Telegram Web, dan Discord Web. Website lain juga dapat diaktifkan sesuai kebutuhan (opt-in per domain) lewat popup atau bagian Situs kustom di bawah — Chrome hanya meminta izin untuk domain yang Anda setujui. Gunakan preset Light, Standard, atau Paranoid di bagian Umum (atau popup) untuk mengubah intensitas blur chat dalam 1 klik.',
      'guide.peekTitle': '2. Cara mengintip konten yang diblur',
      'guide.peekBody': 'Arahkan kursor ke pesan, foto, nama, foto profil, atau elemen kustom yang diblur untuk mengintip sementara (saat Tampilkan saat hover aktif). Jika Tampilkan saat diklik aktif, klik elemen yang diblur agar tetap terbuka sampai Anda menekan Esc atau klik Sembunyikan semua di popup. Anda juga dapat mengaktifkan Tampilkan semua saat hover aplikasi agar seluruh layar terbuka otomatis saat kursor berada di jendela.',
      'guide.pickerTitle': '3. Memblur elemen situs kustom atau tambahan dengan Element Picker',
      'guide.pickerIntro': 'Di website kustom (atau saat situs chat bawaan memperbarui tata letaknya), pilih elemen mana saja yang ingin diblur tanpa menulis CSS:',
      'guide.pickerStep1': 'Buka websitenya, klik Aktifkan di popup (cukup sekali), lalu klik Pilih elemen dari popup, Pengaturan, atau panel mengambang.',
      'guide.pickerStep2': 'Klik satu atau beberapa elemen untuk memasukkannya ke antrean pemilih (klik lagi untuk batal). Klik Induk jika sorotan terakhir terlalu sempit.',
      'guide.pickerStep3': 'Opsional: isi Filter URL (atau klik URL ini dan /*) agar blur hanya aktif di halaman/menu tertentu, lalu tekan Simpan untuk menerapkan semuanya sekaligus.',
      'guide.pickerStep4': 'Tekan Esc atau klik Selesai untuk keluar dari mode pemilih. Selektor tersimpan otomatis aktif lagi pada kunjungan berikutnya dan ikut beradaptasi saat Anda berpindah halaman.',
      'guide.panelTitle': '4. Akses cepat lewat Panel selektor kustom',
      'guide.panelBody': 'Aktifkan Panel selektor kustom di bagian Perilaku (bawaan nonaktif) untuk memunculkan panel kecil di pojok kanan bawah situs bawaan maupun situs kustom. Dari panel tersebut Anda bisa memulai Pilih elemen dalam 1 klik serta melihat atau menghapus selektor tersimpan tanpa membuka popup ekstensi. Aktifkan Izinkan geser panel selektor agar panel bisa dipindahkan bebas secara real-time; matikan lagi untuk mengunci dan mengembalikannya ke pojok kanan bawah.',
      'guide.panicTitle': '5. Mode panik, blur otomatis & samaran judul tab',
      'guide.panicBody': 'Mode panik (Alt+Shift+P atau tombol di popup) langsung memblur seluruh jendela chat (atau konten halaman di situs kustom) saat ada orang di sekitar layar; arahkan kursor atau klik panel untuk mengintip. Aktifkan Blur saat pindah tab agar konten yang sempat dibuka otomatis diblur ulang saat Anda berpindah tab, serta nyalakan Sembunyikan jumlah belum dibaca di judul tab di bagian Perilaku. Judul tab pengganti bisa diubah di bagian Ekstra privasi.',
      'guide.persiteTitle': '6. Pengaturan per situs, pintasan keyboard & backup',
      'guide.persiteBody': 'Setiap situs bawaan maupun situs kustom memungkinkan Anda mematikan blur hanya untuk situs tersebut, mengatur override kekuatan blur, menyunting Selektor kustom per baris, atau menghapus situs kustom (sekaligus mencabut izin Chrome-nya). Pintasan bawaan aktif di tab situs aktif: Alt+Shift+B (alihkan global), Alt+Shift+S (alihkan situs ini), dan Alt+Shift+P (mode panik). Pengaturan tersinkron lewat profil Chrome; gunakan Backup & sinkronisasi untuk mengekspor atau mengimpor salinan JSON kapan saja.',

      /* behavior hints (options page) */
      'behaviorHint.revealOnHover': 'Arahkan kursor ke elemen yang diblur untuk mengintipnya.',
      'behaviorHint.clickToReveal': 'Klik elemen yang diblur untuk menampilkannya sampai Anda menekan Esc.',
      'behaviorHint.hideOnTabSwitch': 'Semua diblur ulang saat Anda berpindah dari tab.',
      'behaviorHint.protectTitle': 'Judul tab menampilkan nama netral sebagai ganti nama chat dan jumlah belum dibaca.',
      'behaviorHint.redactNotifications': 'Notifikasi desktop menampilkan judul netral dan “Pesan disembunyikan GhostBlur”.',
      'behaviorHint.grayscale': 'Menambahkan filter hitam putih di atas blur.',
      'behaviorHint.appHoverReveal': 'Selama kursor berada di atas aplikasi, semua blur terbuka; keluar dari jendela memblur lagi. Mode panik tetap memblur.',
      'behaviorHint.pickerPanel': 'Tampilkan panel mungil di situs yang didukung agar bisa memilih elemen dan mengelola selektor kustom dalam 1 klik.',
      'behaviorHint.pickerPanelDraggable': 'Geser panel mengambang ke posisi mana saja. Matikan untuk mengembalikannya ke pojok semula.',

      /* service worker */
      'sw.titleDisabled': 'GhostBlur — nonaktif',
      'sw.titlePanic': 'GhostBlur — mode PANIK aktif',
      'sw.titleActive': 'GhostBlur — aktif',
      'sw.menuSite': 'Alihkan blur di situs ini',
      'sw.menuGlobal': 'Alihkan GhostBlur global',
      'sw.menuPanic': 'Mode panik (blur semua)',

      /* in-page element picker & floating panel */
      'picker.add': 'Tambah',
      'picker.parent': 'Induk',
      'picker.done': 'Selesai',
      'picker.cancel': 'Batal',
      'picker.matches': '{count} cocok',
      'picker.saved': 'Tersimpan: {selector}',
      'picker.duplicate': 'Sudah ada di daftar: {selector}',
      'picker.tooBroad': 'Terlalu luas — pilih elemen yang lebih spesifik atau gunakan Mode panik.',
      'picker.limitReached': 'Batas 4000 karakter selektor tercapai — hapus selektor lama dulu.',
      'picker.savedInactive': 'Tersimpan: {selector} (aktifkan GhostBlur/situs untuk melihat blur)',
      'picker.invalidSelector': 'Selektor tidak valid — coba pilih elemen anak atau induk.',
      'picker.hint': 'Klik beberapa elemen untuk antrean · Klik lagi untuk batal · Isi filter URL opsional · Simpan sekaligus · Esc keluar',
      'picker.urlPlaceholder': 'Filter URL opsional (kosong = semua halaman, cth. /channels/123/*)',
      'picker.urlLabel': 'URL',
      'picker.useCurrentUrl': 'URL ini',
      'picker.useCurrentUrlTitle': 'Isi dengan path halaman saat ini',
      'picker.urlSubpath': '/*',
      'picker.urlSubpathTitle': 'Sertakan semua sub-halaman di bawah URL ini (tambah /*)',
      'picker.saveQueue': 'Simpan ({count})',
      'picker.queued': 'Antrean #{index}: {selector} (total {count})',
      'picker.unqueued': 'Dikeluarkan dari antrean: {selector} (tersisa {count})',
      'picker.savedBatch': '{saved} selektor tersimpan',
      'picker.savedBatchDetail': '{saved} tersimpan, {skipped} duplikat dilewati',
      'picker.savedBatchLimit': '{saved} tersimpan, {skipped} dilewati (batas 4000 karakter)',
      'picker.allDuplicates': 'Semua elemen terpilih sudah ada di daftar.',
      'picker.queueParentEmpty': 'Klik elemen dulu sebelum naik ke Induk.',
      'pickerPanel.launch': 'Pilih elemen',
      'pickerPanel.title': 'Selektor kustom',
      'pickerPanel.empty': 'Belum ada selektor kustom. Klik Pilih elemen untuk menambah.',
      'pickerPanel.dismiss': 'Sembunyikan panel di tab ini',
      'pickerPanel.remove': 'Hapus selektor',
      'pickerPanel.count': '{count} tersimpan',
      'pickerPanel.dragTitle': 'Geser untuk memindahkan panel'
    }
  };

  /* ------------------------------------------------------------------ *
   * Language resolution
   * ------------------------------------------------------------------ */

  var pref = 'auto';
  var current = 'en';

  function resolveAuto() {
    var langs = [];
    try {
      var nav = self.navigator || {};
      if (nav.languages && nav.languages.length) langs = nav.languages;
      else if (nav.language) langs = [nav.language];
    } catch (e) {
      /* keep empty — fallback below */
    }
    for (var i = 0; i < langs.length; i++) {
      var code = String(langs[i] || '').toLowerCase();
      if (code.indexOf('id') === 0) return 'id';
      if (code.indexOf('en') === 0) return 'en';
    }
    return 'en';
  }

  function setPref(value) {
    pref = (value === 'en' || value === 'id' || value === 'auto') ? value : 'auto';
    current = pref === 'auto' ? resolveAuto() : pref;
  }

  function getPref() {
    return pref;
  }

  function getLang() {
    return current;
  }

  /* ------------------------------------------------------------------ *
   * Translation lookup — active dict → EN dict → EN seeds → key itself
   * ------------------------------------------------------------------ */

  function t(key, vars) {
    var s = null;
    function has(o, k) {
      return Object.prototype.hasOwnProperty.call(o, k);
    }
    if (current !== 'en' && has(dict[current], key)) s = dict[current][key];
    else if (has(dict.en, key)) s = dict.en[key];
    else if (key.indexOf('targetD.') === 0) s = enSeeds.targetD[key.slice(8)] || null;
    else if (key.indexOf('hintD.') === 0) s = enSeeds.hintD[key.slice(6)] || null;
    else if (key.indexOf('target.') === 0) s = enSeeds.target[key.slice(7)] || null;
    else if (key.indexOf('hint.') === 0) s = enSeeds.hint[key.slice(5)] || null;
    else if (key.indexOf('behavior.') === 0) s = enSeeds.behavior[key.slice(9)] || null;
    if (s === null) s = key;
    for (var k in vars) {
      if (Object.prototype.hasOwnProperty.call(vars, k)) {
        s = s.split('{' + k + '}').join(String(vars[k]));
      }
    }
    return s;
  }

  /* ------------------------------------------------------------------ *
   * DOM application
   * ------------------------------------------------------------------ */

  function apply(root) {
    var scope = root && root.querySelectorAll ? root : document;
    var els;
    var i;
    var key;
    els = scope.querySelectorAll('[data-i18n]');
    for (i = 0; i < els.length; i++) {
      key = els[i].getAttribute('data-i18n');
      if (key) els[i].textContent = t(key);
    }
    els = scope.querySelectorAll('[data-i18n-title]');
    for (i = 0; i < els.length; i++) {
      key = els[i].getAttribute('data-i18n-title');
      if (key) els[i].setAttribute('title', t(key));
    }
    els = scope.querySelectorAll('[data-i18n-placeholder]');
    for (i = 0; i < els.length; i++) {
      key = els[i].getAttribute('data-i18n-placeholder');
      if (key) els[i].setAttribute('placeholder', t(key));
    }
    els = scope.querySelectorAll('[data-i18n-aria]');
    for (i = 0; i < els.length; i++) {
      key = els[i].getAttribute('data-i18n-aria');
      if (key) els[i].setAttribute('aria-label', t(key));
    }
    try {
      document.documentElement.lang = current;
    } catch (e) {
      /* ignore */
    }
  }

  return {
    LANGS: LANGS,
    setPref: setPref,
    getPref: getPref,
    getLang: getLang,
    t: t,
    apply: apply
  };
})();
