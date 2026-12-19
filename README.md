# GhostBlur — Privacy Blur for WhatsApp, Telegram, Discord & Custom Websites

Extension Chromium (Manifest V3) yang **memburamkan pesan, media, nama kontak, foto profil,
preview chat, badge unread, serta elemen apa pun di situs web pilihanmu** — supaya layar tetap aman
dari mata orang di sebelah, screenshot, atau saat screen-sharing.

- **Situs bawaan siap pakai:** WhatsApp Web, Telegram Web (K & A), dan Discord Web.
- **Situs web kustom (opt-in per domain):** tambahkan situs `http://` / `https://` mana saja langsung dari Popup atau Settings — izin host hanya diminta untuk domain yang kamu pilih.
- **Tanpa build step:** seluruh file HTML/CSS/JS polos — cukup `Load unpacked`, langsung jalan, nol dependency runtime.

**Versi:** 1.3.0 · **Lisensi:** [MIT](LICENSE) · **Keamanan:** [SECURITY.md](SECURITY.md) · **Changelog:** [CHANGELOG.md](CHANGELOG.md)

---

## 📚 Dokumentasi

| Dokumen | Isi |
|---|---|
| [CHANGELOG.md](CHANGELOG.md) | Riwayat perubahan per versi ([Keep a Changelog 2.0](https://keepachangelog.com/en/2.0.0/) + [SemVer](https://semver.org/)) |
| [SECURITY.md](SECURITY.md) | Kebijakan keamanan, responsible disclosure, dan model izin MV3 |
| [LICENSE](LICENSE) | Lisensi open source MIT |

---

## ✨ Fitur

### Target blur (bisa dipilih satu-satu)
| Target | Keterangan |
|---|---|
| **Incoming messages** | Bubble pesan masuk |
| **Outgoing messages** | Bubble pesan keluar *(WhatsApp & Telegram)* |
| **Photos, videos & stickers** | Media di dalam pesan + media viewer/lightbox |
| **Message text** | Hanya teks pesan (tanpa memburamkan bubble) |
| **Contact & group names** | Nama di daftar chat & header percakapan |
| **Chat list previews** | Preview pesan terakhir di daftar chat |
| **Profile pictures** | Avatar di sidebar, header, dan daftar pesan |
| **Unread badges** | Angka unread & mention |
| **Timestamps** | Jam pesan & meta |
| **Quoted / pinned messages** | Pesan yang di-quote atau reply |
| **Search results** | Panel hasil pencarian pesan |
| **Custom selectors** | Selector CSS sendiri per situs — mendukung filter URL opsional `@url(...)` (tanpa edit kode) |

> **Discord punya set target sendiri** — popup menampilkan target situs aktif:
> di `discord.com` labelnya "Semua pesan" (Discord tidak menandai arah pesan,
> jadi tidak ada toggle Incoming/Outgoing terpisah), plus target khusus
> **"Kotak ketik"** (blur teks yang sedang kamu tulis). Di Settings, bagian
> "Apa yang diblur" terpisah: **WhatsApp & Telegram** (set general) dan
> **Discord** (set sendiri), masing-masing dengan tombol All on/off. Di
> Discord, "Nama kontak & grup" dan "Foto profil" default **menyala**.

### Situs Web Kustom, Filter URL SPA & Element Picker Multi-Pick (v1.3.0)
- **Situs Web Kustom (opt-in per domain):** daftarkan domain/URL `http://` atau `https://` mana saja dari Popup maupun Settings (maks. 30 situs). GhostBlur meminta izin host hanya untuk origin tersebut (`optional_host_permissions`, tanpa `<all_urls>`), mendaftarkan content script secara dinamis via `chrome.scripting`, dan langsung aktif tanpa reload. Nomor port lokal (mis. `http://localhost:3000`) otomatis dinormalisasi ke match pattern Chrome yang valid.
- **Filter URL opsional per Custom Selector (`@url(<pattern>) <selector>`):** batasi aturan selector agar hanya aktif di path/halaman tertentu (mis. `@url(/channels/123/*) .sidebar`). Mendukung path eksak, wildcard `*` / `/*`, query `?`, hash `#`, maupun URL penuh. Pada aplikasi SPA seperti Discord, blur langsung aktif/nonaktif otomatis saat berpindah menu/channel **tanpa reload halaman**.
- **Element Picker Multi-Pick + Filter URL Cepat:** aktifkan mode **Pilih elemen**, lalu klik beberapa elemen berturut-turut untuk mengumpulkan antrean dengan penanda bernomor (`#1`, `#2`, …). Klik ulang elemen untuk membatalkannya, gunakan tombol **Induk** bila perlu naik ke elemen parent, isi filter URL opsional lewat tombol cepat **`URL ini`** dan toggle **`/*`**, lalu klik **Simpan (N)** untuk menyimpan seluruh antrean secara atomik.
- **Daftar Custom Selector Interaktif & Kartu Lipat di Pengaturan:** seluruh kolom Custom Selector (situs bawaan maupun Situs Kustom) kini berbentuk daftar interaktif dengan checkbox per item, **Pilih semua** (mendukung status sebagian/indeterminate), **Hapus terpilih**, hapus satuan `×`, badge URL, penanda sintaks tidak valid, dan baris tambah manual. Setiap kartu Situs Kustom dilengkapi tombol **Lipat/Buka** (default terlipat agar daftar panjang tetap ringkas) serta tombol **`Izinkan ulang`** tepat di sebelah kiri saklar aktif.
- **Panel selektor kustom mengambang (opsional, default OFF):** pil mungil di pojok kanan bawah halaman (bisa diaktifkan dan opsional dibuat bisa digeser di *Settings → Perilaku*) untuk 1-klik **Pilih elemen** serta meninjau/menghapus selector (termasuk badge `@url`) di situs bawaan maupun Situs Kustom.

### Kontrol & mode
- **Reveal on hover** — arahkan mouse ke elemen untuk mengintip sementara.
- **Click to reveal** — klik elemen untuk reveal permanen, tekan `Esc` untuk menyembunyikan lagi.
- **Auto-blur saat tab tidak aktif** — pindah tab/Alt+Tab → semuanya diburamkan otomatis.
- **Panic mode** — satu tombol/shortcut, seluruh panel langsung diburamkan (hover/klik untuk intip).
- **Grayscale extra** — lapisan filter tambahan di atas blur.
- **Unblur saat hover aplikasi** (opsional, default mati) — selama kursor ada di atas aplikasi semua blur terbuka, keluar jendela langsung memblur lagi; mode panik tetap memblur.

### Perlindungan privasi tambahan
- **Tab title protection** — judul tab tidak lagi menampilkan nama kontak & jumlah unread. Dua lapis: observer di DOM + hook `document.title` di konteks halaman (MAIN world).
- **Notification redaction** — notifikasi desktop diredaksi ("Message hidden by GhostBlur") via patch `window.Notification` + `ServiceWorkerRegistration.showNotification`.

### Antarmuka, Brand & Lain-lain
- **Logo Hantu + Pita Blur animasi (SVG)** di header Popup dan Settings (menghormati `prefers-reduced-motion`) beserta ikon ekstensi PNG (`16/32/48/128 px`) yang serasi.
- **Popup 2 tab (Utama / Perilaku)** dengan onboarding cepat saat membuka situs kustom baru.
- **Panduan terintegrasi (accordion)** di halaman Settings (Pengenalan, Pemilih elemen, Filter URL, Situs kustom, Pintasan & privasi, Cadangan & sinkronisasi).
- **Dwibahasa (Indonesia & Inggris)** — opsi *Auto*, *English*, *Bahasa Indonesia* (berlaku instan tanpa reload).
- **3 preset**: Light, Standard, Paranoid (one click).
- **Per-site**: enable/disable, override kekuatan blur, custom selectors — terpisah per situs.
- **Shortcut keyboard**: `Alt+Shift+B` (global), `Alt+Shift+S` (site), `Alt+Shift+P` (panic) — bisa diganti di `chrome://extensions/shortcuts`.
- **Context menu**: klik kanan di halaman → toggle site / global / panic.
- **Badge toolbar**: `ON` / `!!` (panic) / kosong (off).
- **Export / Import settings** (JSON) + **Reset**.
- **Pratinjau langsung per-situs** di halaman Settings — tiga mockup hidup (WhatsApp, Telegram, Discord) yang diblur oleh mesin `content.css` asli (di-scope ke `.gbpv`).
- **Sync** via `chrome.storage.sync` (fallback otomatis ke `storage.local`).

---

## 📦 Instalasi (Chrome / Edge / Brave / Opera — Chromium apa pun)

1. Buka `chrome://extensions`.
2. Aktifkan **Developer mode** (kanan atas).
3. Klik **Load unpacked**.
4. Pilih folder **`ghostblur/`** (folder yang berisi `manifest.json`).
5. Buka `https://web.whatsapp.com`, `https://web.telegram.org`, `https://discord.com`, atau situs web kustom pilihanmu lalu klik ikon GhostBlur.

> Butuh Chrome **111+** (untuk `world: "MAIN"` di content script & `CSSStyleSheet` constructable).

---

## 🗂 Struktur

```
ghostblur/
├── manifest.json                  # MV3, tanpa build (v1.3.0)
├── LICENSE                        # Lisensi MIT
├── SECURITY.md                    # Kebijakan keamanan & responsible disclosure
├── CHANGELOG.md                   # riwayat perubahan (Keep a Changelog 2.0)
├── README.md                      # panduan & fitur
├── icons/                         # icon16/32/48/128.png (logo Hantu + Pita Blur)
└── src/
    ├── common/                    # defaults.js, i18n.js, ui.css
    ├── content/                   # content.js, content.css, picker.js, main.js
    ├── background/                # service-worker.js
    ├── popup/                     # 2-tab popup + onboarding & kontrol Situs Kustom
    └── options/                   # pengaturan lengkap, 3 live preview, Situs Kustom, daftar selector interaktif
```

### Cara kerja singkat

Content script **tidak** menyentuh DOM pesan satu per satu. Ia hanya menempelkan class di
`<html>` (`gb-on`, `gb-t-messagesIn`, `gb-t-media`, `gb-hover`, `gb-panic`, …), lalu
`content.css` (dan constructable stylesheet untuk Custom Selectors) yang memburamkan lewat
`filter: blur(var(--gb-blur))`.
Konsekuensinya: cepat (tanpa observer per pesan), tidak mengganggu virtualized list milik
WhatsApp/Telegram/Discord, dan kekuatan blur bisa diubah real-time.

---

## 🔬 Verifikasi selector (Des 2026)

Registry selector di `content.css` **diverifikasi terhadap DOM live & source resmi** — bukan tebakan:

- **WhatsApp Web (v2.3000.x)**: hook `data-testid` + id struktural (`#pane-side`, `#main`). Kelas obfuscated (`.x1abc2d3…`) sengaja **tidak** dipakai karena berganti tiap rilis.
  - ✅ Terverifikasi: `.message-in/.message-out` (wrapper baris — di-blur di level ini saja), `selectable-text`, `[data-testid="msg-container"]` (isi — tidak di-blur agar tidak dobel), `cell-frame-title`, `cell-frame-secondary`, `conversation-info-header-chat-title`, `icon-unread-count`, `quoted-message`, `sticker-container`, `link-preview-container`.
  - ❌ Dibuang (usang): `[data-testid="media-content"]`, `[data-testid="avatar"]`, `._3W2ap` dan kelas era v2.2412 lainnya.
  - Sumber: `aryomuzakki/privacy-whatsapp-web-auto-blur`, `MsTalk/chatveil`, `vednoc/dark-whatsapp`, `omacom/omarchy` (2025).
- **Telegram Web K**: kelas global resmi dari `morethanwords/tweb` — `.chatlist-chat`, `.peer-title`, `.user-last-message`, `.dialog-subtitle`, `.dialog-avatar`, `.bubble-content-wrapper`, `.bubble.sticker`, `.badge.unread`, `.bubbles-group-avatar`.
- **Telegram Web A**: dari `Ajaxy/telegram-tt` — `.Message` (+`.own`), `.message-content-wrapper`, `.text-content`, `.Chat .title`, `.Chat .last-message`, `.Avatar`, `.MiddleHeader`.
- **Discord Web (Des 2026)**: hook atribut stabil & prefix class (`li[class*="messageListItem"]`, `[data-list-item-id^="channels___"|"guildsnav___"|"private-channels-uid"]`, `img[src*="cdn.discordapp.com/avatars/"]`, `[data-slate-editor="true"]`, `[class*="hiddenVisually"]`, dll).
- **Situs Kustom**: selector bebas ditentukan pengguna per domain (dengan atau tanpa `@url(...)`), divalidasi sebelum disuntik lewat `adoptedStyleSheets` (kebal CSP) dan menolak selector terlalu luas seperti `body`/`html` saat memakai Element Picker.
- **Anti nested-blur**: `filter` ganda menghasilkan efek dobel + tepi terpotong. Pesan di-blur di **satu tingkat** saja (wrapper), media/teks hanya aktif bila bubble-nya tidak sedang di-blur (`:not(.gb-t-messagesIn/.gb-t-messagesOut)`).
- **List ter-virtualisasi**: blur diterapkan lewat class di `<html>` + CSS murni (bukan style per-node), sehingga aman terhadap node recycling.
- **CSP**: custom selectors disuntik via constructable stylesheet (`adoptedStyleSheets`) yang kebal CSP, dengan fallback `<style>`.

### 🗺️ Peta toggle — "setting mana yang mengontrol apa"

Setiap elemen **dimiliki satu toggle** supaya mematikan toggle selalu benar-benar mematikan blur-nya:

| Toggle | Mengontrol |
|---|---|
| **Incoming messages** | Bubble pesan masuk + pesan yang arahnya tak terdeteksi (fallback). Bila build WhatsApp-mu tidak memakai class arah, GhostBlur mendeteksi arah dengan 5 sinyal berlapis |
| **Outgoing messages** | Bubble pesan keluar *(WA & TG)* |
| **Photos, videos & stickers** | Media di dalam pesan — berlaku bila pesan itu sendiri tidak sedang diblur. Untuk pesan business/system, media mengikuti toggle ini saat "Incoming messages" mati |
| **Message text** | Teks pesan saja (bubble tetap terlihat). Efek terlihat saat Incoming/Outgoing dimatikan |
| **Contact & group names** | Nama di daftar chat, header, dan pengirim pesan grup |
| **Chat list previews** | Pesan terakhir di daftar chat |
| **Profile pictures** | Semua avatar (foto & placeholder huruf) |
| **Unread badges / Timestamps / Quoted / Search** | Masing-masing targetnya |
| **Master switch** (paling atas) | Mematikan **semua** blur di semua situs (termasuk Situs Kustom & panic mode) |
| **Per-site toggle** | Mematikan blur hanya untuk situs yang sedang dibuka / kartu situs terkait |
| **Panic mode** | Memblur seluruh panel; otomatis nonaktif saat master switch dimatikan |

### 🧭 Deteksi arah berlapis — Incoming vs Outgoing tanpa class arah (WhatsApp)

**Solusi 5 sinyal berlapis, terkuat menang** (diverifikasi terhadap proyek aktif: WhatsApp Web Incognito, WACAO, whatsapp-web.js, WPPConnect):

| # | Sinyal | Cara baca | Contoh nilai |
|---|---|---|---|
| 1 | **`data-id`** | Baris/container membawa id internal WhatsApp: `true_` = keluar, `false_` = masuk (hanya diterima pada ancestor baris dengan tepat 1 `msg-container`) | `true_62812…@c.us_3EB0E5…` |
| 2 | **Bubble tail** | `[data-testid="tail-out"]` / `tail-in` — definitif saat ada | `tail-out` |
| 3 | **Label "You:"** | Hanya dirender pada pesan yang kamu kirim (UI Inggris) | `aria-label="You:"` |
| 4 | **Centang pengiriman** | Ikon centang/centang-dua = tanda terkirim pesanmu | `[data-testid="msg-dblcheck"]` |
| 5 | **Geometri** | Pusat bubble vs pusat panel: kiri = masuk, kanan = keluar (dibalik untuk RTL). Container selebar baris discan turun ke bubble | rect bubble |

Baris yang tidak terdeteksi oleh kelimanya tetap **tidak ditandai** → dimiliki toggle "Incoming messages" sebagai fallback. Baris ber-class arah tidak pernah ditandai — CSS tetap otoritatif.

### 👁️ Hover reveal, avatar auto-detection & stabilitas custom selector

- **Hover reveal (situs bawaan):** hover pada container me-redeclare `--gb-blur: 0px` (dan `--gb-gray: grayscale(0)`) untuk seluruh subtree-nya; click-reveal memakai `.gb-revealed`.
- **Custom Selectors (situs bawaan & Situs Kustom):** menggunakan rumus CSS stabil `filter: blur(var(--gb-blur)) !important; transition: filter 0.12s ease;` dan `filter: none !important;` saat `:hover` / `.gb-revealed` (menghindari invalidasi paint `blur(0px)` di Chromium dan tanpa membalik `user-select` saat hover).
- **Avatar auto-detection:** 2 lapis — token WDS WhatsApp (`--x-width`/`--x-height` + `<mask>`/`<foreignObject>`) lapis 1, dan heuristik geometri 24–88 px lapis 2, dengan guard anti double-blur dan cooldown 600 ms.

---

## ✅ Checklist Uji Manual

Setelah `Load unpacked`, uji hal-hal berikut:

**WhatsApp Web** (`web.whatsapp.com`) & **Telegram Web** (`web.telegram.org/k/` / `/a/`)
- [ ] Pesan masuk & keluar, media, sticker, preview chat, nama kontak, dan avatar terblur sesuai toggle.
- [ ] Hover elemen → reveal sementara; pindah tab → auto-blur; judul tab terlindungi; Panic mode (`Alt+Shift+P`) memblur seluruh panel.

**Discord Web** (`discord.com`)
- [ ] Pesan, nama channel/DM, avatar, DM preview, dan kotak ketik (opsional) terblur sesuai set target Discord.
- [ ] Filter URL `@url(/channels/.../*) <selector>` aktif hanya di channel cocok dan langsung menyesuaikan saat pindah channel tanpa reload.

**Situs Web Kustom, Element Picker Multi-Pick & Pengaturan**
- [ ] Buka situs kustom (mis. `https://example.com` atau `http://localhost:3000`) → tambahkan lewat Popup/Settings → setujui izin host → pilih beberapa elemen sekaligus (Multi-Pick) dengan/tanpa filter URL → klik **Simpan (N)** → hover blur stabil.
- [ ] Di Pengaturan → kartu Situs Kustom default terlipat, tombol **`Izinkan ulang`** berada di sebelah kiri saklar, daftar Custom Selector mendukung checkbox, **Pilih semua**, dan **Hapus terpilih**.
- [ ] Logo Hantu + Pita Blur tampil beranimasi halus di header Popup dan Pengaturan.

**Kalau ada elemen yang tidak terblur:** gunakan tombol **Pilih elemen** (Multi-Pick) atau tambahkan secara manual lewat daftar interaktif di **Settings → Custom selectors** (mendukung format polos `.selector` maupun `@url(/path/*) .selector`).

---

## ⚠️ Batasan yang perlu diketahui

- **Blur bersifat kosmetik** — menyembunyikan dari pandangan mata & screenshot, bukan dari orang yang membuka DevTools. Untuk keamanan sungguhan, kunci perangkatmu.
- WhatsApp, Telegram, dan Discord **rutin mengubah struktur DOM/class**. Jika ada elemen yang lolos, gunakan Element Picker atau Custom selectors.
- Notifikasi yang sudah muncul **sebelum** extension diaktifkan tidak bisa diredaksi.
- Panel *emoji picker* dan *gif search* sengaja **tidak** diburamkan agar tetap bisa dipakai.
- Label "You:" (sinyal arah #3) hanya ada di UI berbahasa Inggris — build lain jatuh ke sinyal arah lainnya.

---

## 📄 Lisensi & Keamanan

- Dirilis di bawah **[MIT License](LICENSE)** (`Copyright (c) 2026 annayanami19`).
- Untuk pelaporan kerentanan secara privat dan detail model keamanan MV3, lihat **[SECURITY.md](SECURITY.md)**.
