# Changelog

Semua perubahan penting pada proyek ini didokumentasikan dalam file ini.

Format mengikuti [Keep a Changelog 2.0](https://keepachangelog.com/en/2.0.0/),
dan versi mengikuti [Semantic Versioning 2.0.0](https://semver.org/).

Kategori: `Added` · `Changed` · `Deprecated` · `Removed` · `Fixed` · `Security`.
Perubahan yang memutus kompatibilitas ditandai **Breaking:**.
Log teknis per versi (file yang disentuh, post-mortem bug, alasan desain)

## [Unreleased]

### Added

- **Modal Impor Drag-and-Drop** — tombol **Impor pengaturan** kini membuka dialog modal dengan zona drop di tengah: tarik & lepas file `.json` hasil Ekspor untuk langsung mengimpor, atau klik dua kali zona (tekan `Enter` juga bisa) untuk membuka file explorer seperti sebelumnya. File non-JSON ditolak dengan pesan yang jelas; seluruh impor kini melewati satu pipeline bersama (`parseImportPayload`) yang memvalidasi dan menormalkan JSON sebelum diterapkan.
- **Update Checker GitHub (opt-in, mati secara bawaan)** — toggle **Cek pembaruan** di bagian **Tentang**: saat diaktifkan, service worker membaca `manifest.json` di branch `main` repo publik `annayanami19/Ghostblur` via `raw.githubusercontent.com` **maksimal sekali sehari** (CORS, tanpa permission baru), lalu membandingkan field `version` dengan versi yang terpasang. Hasilnya tampil sebagai banner di Pengaturan dan pill di Popup berisi tautan repo + langkah update manual (unduh → ganti folder unpacked → Reload di `chrome://extensions`). Tanpa perlu GitHub Release — push versi baru ke repo publik sudah cukup untuk memberi tahu pengguna. Tombol **Cek sekarang** untuk pemeriksaan manual kapan saja; hasil disimpan transien di `storage.local` (bukan `storage.sync`).

### Changed

- **Revisi klaim privasi di bagian Tentang** — frasa "no external requests" diperbarui agar jujur menyebut cek pembaruan opsional (mati secara bawaan) sebagai satu-satunya permintaan jaringan yang bisa dilakukan ekstensi.

## [1.3.0] - 2026-12-20

Fitur utama: **Situs Web Kustom (opt-in per domain)**, **Filter URL opsional per Custom Selector (`@url(...)`)** yang reaktif terhadap navigasi SPA, **Element Picker Multi-Pick**, **daftar Custom Selector interaktif + kartu lipat di Pengaturan**, **logo Hantu + Pita Blur animasi (SVG) + ikon baru**, serta penambahan file standar repositori (**MIT `LICENSE`**, **`SECURITY.md`**, dan **`.gitignore`** best practice).

### Added

- **Situs Web Kustom (`customSites`, opt-in per domain)** — mendukung situs `http://` dan `https://` mana saja langsung dari Popup (onboarding 1-klik) maupun Settings (maks. 30 situs), dengan permintaan izin host per domain (`optional_host_permissions`, tanpa `<all_urls>`), registrasi content script dinamis (ISOLATED & MAIN) oleh Service Worker, override kekuatan blur & Custom Selectors per situs, serta normalisasi port lokal (`localhost:3000` → match pattern `http://localhost/*`).
- **Filter URL opsional per Custom Selector (`@url(<pattern>) <selector>`)** — membatasi penerapan Custom Selector hanya pada path/halaman tertentu (mendukung path eksak, wildcard `*` / `/*`, query `?`, hash `#`, URL penuh, ReDoS-safe) pada situs bawaan maupun Situs Kustom. Pada aplikasi SPA (seperti Discord), blur langsung aktif/nonaktif otomatis saat berpindah halaman tanpa reload melalui hook `history.pushState`/`replaceState` (`ghostblur:urlchange`) + `navigation.currententrychange` + `popstate` + `hashchange`.
- **Element Picker Multi-Pick & Filter URL Cepat** — pengguna kini dapat mengklik beberapa elemen berturut-turut (penanda bernomor `#1`, `#2`, …; klik ulang untuk membatalkan), mengatur filter URL lewat tombol cepat **`URL ini`** dan toggle **`/*`**, lalu menyimpan seluruh antrean secara atomik lewat **`Simpan (N)`**. Panel mengambang (`pickerPanel`) kini juga menampilkan badge `@url(...)` dan bekerja pada Situs Kustom.
- **Daftar Custom Selector Interaktif & Kartu Lipat di Pengaturan** — menggantikan `<textarea>` mentah pada seluruh situs (WhatsApp, Telegram, Discord, dan Situs Kustom) dengan daftar interaktif: checkbox per item, **Pilih semua** (mendukung status indeterminate), **Hapus terpilih**, hapus satuan `×`, badge `@url(...)`, penanda sintaks invalid, serta baris tambah manual dengan validasi dan dedup. Setiap kartu Situs Kustom dilengkapi tombol **Lipat/Buka** (default terlipat) dan badge jumlah selector.
- **Logo Hantu + Pita Blur animasi (SVG) & Ikon PNG baru** — menggantikan ikon lama pada header Popup dan Pengaturan dengan SVG inline multi-lapis beranimasi halus (menghormati `prefers-reduced-motion`) serta meregenerasi `icons/icon16/32/48/128.png` agar serasi.
- **Dokumen & standar repositori** — menambahkan [`LICENSE`](LICENSE) (MIT License), [`SECURITY.md`](SECURITY.md) (kebijakan keamanan & responsible disclosure), serta memperluas [`.gitignore`](.gitignore).

### Changed

- **Popup 2 tab (Utama / Perilaku) & Panduan terintegrasi di Pengaturan** — menyederhanakan tampilan popup menjadi dua tab dengan footer tetap, serta menambahkan bagian **Panduan** accordion eksklusif di Pengaturan.
- **Stabilitas CSS hover Custom Selectors** — memulihkan rumus hover/click `master` pada situs bawaan dan menerapkan rumus setara `filter: blur(var(--gb-blur)) !important; transition: filter 0.12s ease;` + `filter: none !important;` pada Situs Kustom (menghilangkan invalidasi paint `blur(0px)` di Chromium, inline `--gb-gray`, dan flip `user-select`).
- **Perluasan cakupan test otomatis** — unit test diperluas menjadi **104 test** (`defaults`, `i18n`, `picker`, `service-worker`) dan kelima suite Playwright headless mencakup Custom Sites, SPA `@url(...)`, Multi-Pick, interactive list, dan layout 1280/900px.

### Fixed

- **Hover Custom Selector tidak stabil di Discord & situs kustom** — diperbaiki dengan menghapus variabel inline `--gb-gray` di `<html>`, flip `user-select`, dan mengembalikan transisi `filter: none !important` yang stabil.
- **Peringatan palsu "Izin dicabut di Chrome." pada Popup & Pengaturan** — memperbaiki match pattern baporan port (`siteOriginPattern`), menambahkan fallback `ghostblur:ping` di Popup untuk mode `"On click"` (`activeTab`), menyembunyikan banner kuning di Pengaturan (beserta fix `.gb-custom-warn[hidden] { display: none; }`), dan menjaga tombol **`Izinkan ulang`** selalu terlihat di sebelah kiri saklar aktif.
- **Tombol `Esc` pada Element Picker setelah klik tombol toolbar** — `Esc` kini hanya membuang fokus input filter URL terlebih dahulu dan tetap dapat menutup picker saat fokus berada di tombol toolbar.
- **Penghapusan chip selector pada indeks tidak akurat saat ada baris invalid** — Popup dan panel mengambang kini memakai `parseSelectorLines()` berbasis nomor baris 1-based.

### Security

- Menambahkan [`SECURITY.md`](SECURITY.md) dan memperluas [`.gitignore`](.gitignore) untuk mencegah kebocoran file kredensial, sertifikat/key, database lokal, dan artifact build/test.

## [1.2.0] - 2026-12-19

Fitur utama: **Element Picker visual ala uBlock** untuk membuat selector custom
langsung dari halaman tanpa inspect HTML, serta rilis stabil **dukungan Discord
Web**, **pratinjau langsung 3 situs**, **target terpisah Discord**, **app hover
reveal**, **desain ulang Settings/popup**, dan **dukungan dwibahasa (ID/EN)**.

### Added

- **Panel selektor kustom mengambang di halaman (`behavior.pickerPanel`, default OFF) + opsi bisa digeser (`behavior.pickerPanelDraggable`, default OFF)** — opsi baru di **Settings → Perilaku** (*Panel selektor kustom*). Saat diaktifkan, muncul pil mungil di pojok kanan bawah situs yang didukung berisi tombol 1-klik **Pilih elemen** (langsung masuk mode picking tanpa klik ikon ekstensi) serta laci daftar custom selector situs tersebut untuk meninjau atau menghapus selector satu per satu, plus tombol `×` untuk menyembunyikan sementara di tab aktif. Ketika *Panel selektor kustom* aktif, muncul sub-opsi **Panel selektor bisa digeser** — bila ON, panel bisa diseret bebas ke posisi mana saja di layar; bila OFF, panel langsung kembali ke pojok kanan bawah semula dan terkunci.
- **Pembatasan popup di luar situs yang didukung** — saat popup dibuka di luar WhatsApp Web, Telegram Web, dan Discord Web, kini tampil banner peringatan dan seluruh kontrol pengaturan di popup di-disabled, sementara tombol **Semua pengaturan…** dan halaman Settings tetap aktif penuh.
- **Element Picker visual (ala uBlock)** (`src/content/picker.js`) — pengguna
  kini cukup mengarahkan kursor dan mengklik elemen di halaman untuk mem-blur-nya,
  tanpa perlu membuka DevTools atau mengetik selector CSS manual.
  - **Generator selector stabil** (`GhostBlurPicker.buildSelector`): memprioritaskan
    hook tahan redesign sesuai prinsip arsitektur — `[data-testid="…"]` →
    `#id` struktural (id dinamis/angka/UUID ditolak) → atribut semantik
    (`aria-label`, `data-*` termasuk prefix `data-list-item-id^="channels___"`,
    `tag[role="…"]`) → class semantik (kelas obfuscated WhatsApp `_ak8h`,
    `x1abc2d3…`, CSS-in-JS hash, varian Tailwind, dan kelas internal `gb-*`
    ditolak; kelas CSS-module Discord diekstrak menjadi `[class*="prefix"]`) →
    fallback rantai parent 1–2 level. Label mengambang menampilkan jumlah match
    (`querySelectorAll`).
  - **Overlay & toolbar CSP-proof**: outline `position: fixed` (`pointer-events:
    none`) + toolbar bawah (**Tambah / Induk / Selesai / Batal**) dibangun via
    `createElement` + `addEventListener` dan constructable `CSSStyleSheet`
    (fallback `<style>`). Kelas `html.gb-picking` aktif selama picking;
    `content.js` `onClickReveal()` men skip click-reveal selama kelas ini aktif.
  - **Simpan langsung + dedup**: tombol **Tambah** menulis selector ke
    `sites[site].extraSelectors` via `GhostBlurDefaults.updateSettings()` (dedup
    per baris); `storage.onChanged` langsung mem-blur elemen dan menyinkronkan
    textarea Settings. Picker tetap aktif untuk pick berikutnya; tombol **Induk**
    naik satu tingkat ke `parentElement`; **Esc / Selesai / Batal** keluar.
  - **Dua entry point tanpa permission baru**: tombol **Pilih elemen** di Popup
    (tampil hanya pada situs yang didukung; klik → `ghostblur:pick` → tutup
    popup) dan per situs di Settings (memfokuskan tab situs yang sudah terbuka,
    atau membuka tab baru dan menunggu `tabs.onUpdated` status `complete`
    sebelum mengirim `ghostblur:pick`). Label picker mengikuti bahasa UI (EN/ID).
- **Pratinjau langsung per-situs di dalam section "Apa yang diblur"** — halaman
  Options kini menampilkan **tiga pratinjau hidup** (WhatsApp, Telegram, dan
  Discord), masing-masing tepat di bawah grid toggle-nya (WA+TG berdampingan di
  section general, Discord sendiri di section Discord). Pratinjau menjalankan
  **mesin blur asli**: `content.css` di-fetch saat boot dan setiap prefix rule
  `html.gb-*` di-rewrite mekanis menjadi `.gbpv.gb-` sehingga ter-scope ke
  container pratinjau — WA/TG mengikuti `settings.targets`, Discord mengikuti
  `settings.targetsDiscord`, dengan `--gb-blur` per pratinjau (override
  kekuatan per situs ikut terlihat). Hover-reveal & click-reveal bekerja di
  pratinjau seperti di situs; situs/master nonaktif menampilkan badge "off" dan
  pratinjau tajam. `<html>` halaman Options tidak lagi membawa class engine dan
  `content.css` tidak lagi di-link global (nol kebocoran blur ke UI Options).
  Halaman "Live preview" terpisah dihapus dari nav. Caption tiap pratinjau
  membawa **saklar per-situs** — tombol "Blur di situs ini" yang tadinya hanya
  ada di popup kini juga ada di Settings (tetap sinkron dengan switch di
  section per-situs) — dan **nama placeholder pratinjau diacak** dari pool
  nama setiap halaman dibuka (pasangan kontak WA konsisten satu nama).
  Mockup direstyle menyerupai aplikasi aslinya dalam **tema gelap** (WhatsApp
  dark #111b21/#202c33/#005c4b, Telegram Web K dark #17212b/#0e1621/#2b5278,
  Discord #1e1f22/#2b2d31/#313338): sidebar daftar chat + search bar, header
  percakapan, pembatas hari, bubble dengan ekor sudut khas, quoted bar, dan
  composer — struktur hook engine tidak berubah.
- **Target per-grup situs ("Apa yang diblur" dipisah Discord)** — toggle target
  kini per kelompok situs: **WhatsApp & Telegram berbagi satu set general**
  (schema `settings.targets` lama, tidak berubah), **Discord punya set
  sendiri** (`settings.targetsDiscord`, registry `TARGET_KEYS_DISCORD`).
  Popup menampilkan target situs aktif (judul "Apa yang diblur — Discord Web"
  saat di discord.com); Settings memecah bagian "Apa yang diblur" jadi dua:
  "WhatsApp & Telegram" dan "Discord" (masing-masing dengan tombol All on/off,
  preset ikut menulis kedua grup). Discord tanpa toggle arah pesan (tidak ada
  messagesOut — no-op), "Semua pesan" menggantikan label Incoming, plus target
  baru **"Kotak ketik"** (`gb-t-input`: editor Slate composer — hook atribut
  `data-slate-editor`, versi-stabil). Per-site custom selectors & strength
  tetap seperti sebelumnya.

- **Cakupan Discord v2** — target yang sebelumnya no-op/bolong kini punya
  selector (best-effort, prefix-stable): **pratinjau pesan di daftar DM**
  (`[class*="privateChannels"] [class*="lineContent"]` + varian
  `containerDefault`, sebelumnya tidak ada — toggle "Pratinjau daftar chat"
  sebelumnya no-op di Discord), **teks embed** (title/description/author di
  bawah toggle teks), **image viewer/carousel** (`carouselModal`,
  `zoomedCarousel`, `videoWrapper` — portal di luar baris pesan), dan baris
  sidebar DM (`containerDefault`) ikut variable-flip saat dihover. Selektor
  v2 juga masuk REVEALABLE_BASE (hover/click reveal). Terverifikasi via
  fixture + hover/content test.

- **Perilaku baru "Unblur all while hovering the app"** (`behavior.
  appHoverReveal`, default off) — satu rule CSS
  `html.gb-on.gb-apphover:hover { --gb-blur: 0px }`: selama kursor ada di
  atas aplikasi, semua blur terbuka; keluar jendela memblur kembali. Mode
  panik tetap memblur (variabel `--gb-panic-blur` tidak di-flip). Toggle di
  popup → Perilaku dan Settings → Perilaku.

### Fixed

- **Kontras teks tema gelap (Des 2026)** — token teks sekunder tema gelap
  terbukti di bawah ambang WCAG AA: `--gb-text-faint` (#7a81a8) hanya
  4,12:1 di atas kartu (3,65:1 saat hover) — dipakai menu samping, deskripsi
  fitur, dan hint. Naik menjadi #9aa2cd (6,27:1) dan `--gb-text-dim`
  #a7aecf → #c5caeb (9,69:1) untuk judul section; item menu samping naik satu
  tingkat dari `faint` ke `dim`. Tema terang tidak berubah.
- **Inspeksi DOM live (Des 2026)** — tiga akar tambahan yang menjelaskan
  sisa keluhan hover: (1) baris server di rail kiri memakai prefix
  `guildsnav___` dan baris DM memakai `private-channels-uid_N___` (bukan
  `dms___`) — keduanya masuk variable-flip hover dan REVEALABLE_BASE, jadi
  hover di ikon server/baris DM membuka label mentions + ikon + avatar di
  dalamnya; (2) avatar panel akun dibungkus **svg mask** dengan `rect` yang
  menangkap pointer sehingga `:hover` img tidak pernah terpicu — flip baru
  `:has(> svg[class*="mask"] …)` menutupinya; (3) regresi sendiri: rule
  `:has()` tanpa child-combinator ketat match semua leluhur (body ikut match)
  → hover di mana pun membuka semua blur — semua rule `:has` kini wajib `>`
  (hover-test naik ke 66 case, 66/66; viewport harness 1200px).

- **Label angka notifikasi saat hover tidak terblur + hover foto profil masih
  bandel** (laporan user ketiga) — label hover ("45 mentions, …") ternyata
  span visually-hidden `hiddenVisually_<hash>` (bukan `numberBadge` yang
  memuat angka ter-render): hook ground-truth dipasang di rule badges + daftar
  hover/click reveal (terikat toggle "Lencana belum dibaca"). Flip `:has()`
  avatar diperluas ke level-3 (`:has(> div > div > img…)`) untuk panel dengan
  pembungkus lebih dalam (foto profil sendiri). Hover test 62/62.

- **Nama channel Discord tidak terblur + avatar terblur tapi hover tidak
  membuka** (laporan user kedua, ground truth DOM live Des 2026) — dua akar:
  (1) label sidebar kini div `name_<hash>` di dalam
  `<a data-list-item-id="channels___…">`; hook v1 `channelName_` tidak
  menemukan apa pun → pasang hook ground-truth
  `[data-list-item-id^="channels___"|"dms___"] [class*="name_"]` (atribut
  `data-list-item-id` = id baris level aplikasi, dipakai navigasi keyboard,
  tahan rename class), masuk di rule names, variable-flip hover, click reveal,
  dan REVEALABLE_BASE. (2) Discord menggambar ring status/dekorasi DI ATAS
  `<img>` avatar sehingga pointer tidak pernah sampai ke img dan `:hover`
  img tidak pernah terpicu → reveal avatar kini juga lewat **`:has()` flip
  pada pembungkus langsung img** (hover di mana pun di area avatar membuka
  blur; teruji Chromium), plus rule click-reveal img yang sebelumnya kalah
  specificity dari rule blur (0,3,1 vs 0,3,2). Fixture diperbarui ke bentuk
  live (`link_`/`name_`/`avatarWrapper_` + `data-list-item-id`); hover test
  59/59 (4 case baru: blur nama sidebar, flip baris channel, :has flip
  wrapper avatar, click img CDN).

- **Foto profil Discord tidak terblur & tidak bisa di-hover-reveal** (laporan
  user pasca rilis v2) — hook class `img[class*="avatar"]` tidak lagi menemukan
  elemen di DOM live (konvensi class Discord bergeser ke `prefix_hash` dan
  sebagian nama semantik diubah). Perbaikan ground-truth: hook **URL CDN** —
  semua foto profil/guild Discord dilayani dari `cdn.discordapp.com/avatars|
  icons|guilds|embed-avatars`, path level API yang tidak mengikuti redesign
  class. Masuk di rule blur avatars, daftar hover/click reveal, dan
  REVEALABLE_BASE. Fixture juga diperbaiki (CSS fixture kini memakai selector
  atribut `[class*="…"]` yang cocok dengan class ber-hash — selector polos
  `.containerDefault` tidak match dan membuat elemen uji 0×0).

- **Blur tidak otomatis menyala saat halaman dibuka (popup "Active" tapi
  halaman polos)** — akar: bundle React Discord menimpa
  `document.documentElement.className` langsung (assignment string utuh,
  bukan `classList`) SETELAH kedua apply awal di `document_start`, sehingga
  semua class `gb-on`/`gb-t-*` terhapus diam-diam; satu-satunya apply ulang
  sebelumnya adalah `storage.onChanged` (itulah kenapa toggle off→on
  memperbaiki). WhatsApp juga rawan (mutasi class `<html>` saat boot).
  Fix: observer atribut `class`/`style` pada `<html>` (tanpa subtree) yang
  memanggil ulang `apply()` murah saat class hilang — mencakup juga
  `gb-panic`/`gb-hover`/`gb-hidden`. Regression test: wipe `className` ala
  Discord → class ter-restore.

### Changed

- **Header Options melekat (sticky)** — kepala halaman Settings (logo, pill
  status Aktif, dan saklar utama) kini tetap terlihat saat halaman digulir,
  sebagai pita frosted semi-transparan (78% warna latar + blur backdrop)
  sehingga konten yang lewat di baliknya tampak buram, bukan tertimpa kasar.
  Nav samping menyesuaikan titik tempelnya (top 84px) supaya selalu parkir
  tepat di bawah pita. Posisi sheet dan tinggi halaman tidak berubah.
- **Dukungan Discord Web** (discord.com) — GhostBlur kini berlaku di situs ketiga.
  Blur pesan (semua pesan mengikuti toggle "Incoming messages" — DOM Discord tidak
  membedakan arah), teks saja, media/lampiran/embed, nama pengirim & nama
  kanal/DM, avatar, badge unread, timestamp, preview reply, dan panel hasil
  pencarian; panic mode memblur sidebar kanal, area chat, daftar member, dan
  daftar server. Hook memakai **prefix nama class** Discord (`[class*="…"]`)
  yang stabil antar rilis — suffix hash-nya berubah, prefix-nya tidak —
  diverifikasi silang dengan tema BetterDiscord yang aktif (ModernX). Custom
  selectors per-situs tetap tersedia di Settings → Discord Web untuk elemen
  yang belum tercakup. Registry selector + test Discord ditambahkan ke semua
  lapisan test (unit defaults, integrasi content.js via route `discord.com`,
  CSS blur & reveal, fixture DOM).

### Changed

- **Default Discord: "Nama kontak & grup" dan "Foto profil" mulai ON** —
  keluhan "nama channel dan foto tidak ke blur" ternyata toggle yang default
  mati (WA/TG tetap mengikuti default lama yang lebih ringan). Keduanya kini
  default menyala khusus Discord; preset Light kembali mematikan keduanya
  seperti semestinya.

- **Halaman Settings didesain ulang: menu per grup di kiri + satu kartu besar** —
  sembilan kartu lama yang mengambang dalam grid dua kolom diganti **satu kartu
  besar** (`.gb-sheet`) berisi 10 bagian ber-divider, dengan **menu navigasi
  di sebelah kiri** (`.gb-nav`, sticky): satu item per bagian, klik untuk
  menggulir ke bagian itu, dan scroll-spy menyorot item bagian yang sedang
  dilihat (ala `chrome://settings`); di lebar <880 px menu berubah jadi chip
  horizontal di atas. Urutan bagian: Umum → Pratinjau langsung → Apa yang
  diblur → Perilaku → WhatsApp Web → Telegram Web → Ekstra privasi →
  Backup & sinkronisasi → Pintasan keyboard → Tentang; tombol preset
  (Light/Standard/Paranoid) pindah ke bagian Umum. Klik menu langsung
  mengaktifkan item itu (pin ±0,9 detik agar scroll-spy tidak melawan animasi
  scroll — penanda tidak lagi mundur ke "Tentang" saat halaman mentok dasar)
  dan judul bagian yang dituju berkilat singkat (kelas `.flash`) sebagai
  penanda tempat klik mendarat. Judul bagian yang sedang aktif juga membawa
  **garis stabilo** permanen (kelas `.gb-current`: sorotan gradien di belakang
  judul, warna token tema) sehingga selalu terlihat sedang berada di bagian
  mana. Semua ID kontrol, urutan toggle, dan `ui.css`
  tidak berubah. **Batch 2 — popup** mengikuti bahasa visual yang sama:
  empat kartu terpisah dijadikan satu `.gb-sheet` ber-divider (definisi sheet
  di `popup.css`; footer tetap di luar kartu agar jarak bawah hasil fix
  v1.0.10 tidak berubah). Seluruh test tetap hijau tanpa penyesuaian.

### Added

- **Ganti bahasa UI: Indonesia & Inggris** — dropdown bahasa di footer popup dan
  di Settings → Umum dengan opsi Auto (mengikuti bahasa browser), English, dan
  Bahasa Indonesia. Seluruh teks popup, halaman Settings, menu klik-kanan, dan
  judul ikon toolbar ikut berganti secara instan tanpa reload. Implementasi:
  modul `src/common/i18n.js` (kamus EN+ID) + setting `language` baru pada objek
  pengaturan (`auto`/`en`/`id`). Nama & deskripsi ekstensi di Chrome Web Store
  tetap Inggris (butuh sistem `_locales` bawaan Chrome).

## [1.1.0] - 2026-10-07

Fitur baru: **live preview mini-chat** di halaman Settings. Kartu "Live
preview" lama (satu nama + satu teks) diganti mockup percakapan WhatsApp
yang **bereaksi langsung ke semua toggle "What to blur"**, slider kekuatan,
grayscale, panic mode, dan perilaku reveal — sehingga pertanyaan "kalau
toggle ini saya matikan, yang tidak diblur itu apa?" bisa dijawab tanpa
membuka WhatsApp.

### Added

- **Live preview mini-chat** (`#preview` di Settings → General) — mockup
  berisi baris chat list (avatar + nama + preview + badge unread), header
  percakapan, dan dua gelembung pesan (masuk/keluar) lengkap dengan kutipan,
  lampiran foto, timestamp + centang. Semua elemen memakai **hook kelas asli
  dari `content.css`** (`data-testid="…"`, `.message-in`/`.message-out`,
  `.selectable-text`, `.avatar`) dan halaman options memuat `content.css`
  itu sendiri — jadi preview diblur oleh **mesin blur yang sama persis**
  dengan yang berjalan di WhatsApp/Telegram; preview tidak mungkin melenceng
  dari perilaku asli.
- **Reveal ikut berfungsi di preview** — hover dan klik-sampai-Esc
  (behavior "Reveal on hover" / "Reveal on click") berlaku pada mockup
  persis seperti di situs: klik men-toggle `.gb-revealed` pada elemen
  terluar yang cocok, Esc membersihkan semua reveal.
- **Panic mode ter-preview** — wrapper mockup memakai hook `.chatlist`
  (salah satu hook pane di `content.css`), jadi saat panic mode aktif
  seluruh sampel diblur seperti pane WhatsApp asli.
- **Test fidelity `tools/preview-test.js`** — 28 check headless yang
  menggerakkan UI asli (klik switch, slider, storage change) lalu mengukur
  `filter` terhitung: default, toggle avatar/nama, incoming-off (teks tetap
  blur — cascade nyata), media mengambil alih saat bubble-nya off, slider
  live, grayscale, panic, click-reveal + Esc, hover reveal, master switch
  off.

### Changed

- **`tools/layout-test.js` diperluas (+5 check per halaman options)** —
  containment preview: `#preview` tidak boleh meluber, isi mockup harus
  ter-blur saat engine aktif, target default-OFF (nama) harus tetap tajam,
  dan **tidak boleh ada elemen ter-blur di luar `#preview`** (kelas hook
  mockup tidak boleh bocor ke UI options).
- Kartu preview lama (`.gb-preview-msg/.gb-preview-name/.gb-preview-text`)
  diganti gaya mockup `.gb-pv-*`; teks penjelas mencatat bahwa "Search
  results" dan "Custom selectors" tidak bisa di-preview (hanya ada di situs
  asli) dan bahwa preview mengikuti tampilan WhatsApp (Telegram memakai
  aturan yang sama dengan kelasnya sendiri).

## [1.0.10] - 2026-10-07

Perbaikan footer popup: tombol **"All settings…"** dan **"Reset"** tampak
tenggelam/terpotong di tepi bawah karena tidak punya jarak napas saat popup
di-scroll sampai bawah.

### Fixed

- **Footer popup tenggelam di ujung scroll** — `padding-bottom: 12px` milik
  body popup **tidak dirender** di akhir scroll: `overflow-y` body
  dipropagasi ke viewport (area scroll menjadi milik `<html>`), sehingga
  padding bawah body tertinggal di tengah konten. Terukur: tombol footer
  berjarak **−0.4 px** dari tepi bawah popup (= menempel & tampak
  terpotong). Kini jarak bawah dimiliki `.gb-footer` sendiri
  (`padding: 4px 2px 12px`) — kotak footer ikut area scroll, jadi jaraknya
  selalu dirender. Terukur: **+11.6 px** di kedua skenario.
- Padding bawah body popup dihapus (`padding: 12px 12px 0`) agar tidak
  menggandakan jarak saat konten pendek.

### Changed

- **`tools/layout-test.js` diperluas** — kini 12 check: tambah skenario
  popup pada ukuran asli Chrome (336×600) dengan pengukuran **jarak vertikal
  footer di ujung scroll** (≥8 px), plus skenario popup sempit (319 px —
  simulasi terburuk scrollbar klasik Windows yang memakan 17 px lebar).
  Test diverifikasi menangkap regresi: dengan CSS lama, check footer
  FAIL (−0.4 px).

## [1.0.9] - 2026-10-07

Perbaikan layout popup: switch di kolom kanan kartu **"What to blur"** keluar
dari card karena grid dua kolom tidak bisa menyusut di bawah min-content teks
hint ("Incoming/Outgoing" adalah kata panjang tanpa spasi).

### Fixed

- **Switch keluar dari card di popup** — `.gb-grid-2` memakai
  `grid-template-columns: 1fr 1fr`; `1fr` = `minmax(auto, 1fr)` sehingga
  track tidak boleh menyusut di bawah min-content dan teks hint yang panjang
  melebarkan kolom → grid meluber 20 px dan switch kolom kanan menonjol
  keluar card. Kini `minmax(0, 1fr) minmax(0, 1fr)` + `overflow-wrap: anywhere`
  pada label — kolom menyusut, teks membungkus, semua kontrol tetap di dalam
  card. Berlaku untuk popup **dan** options page (stylesheet bersama).

### Changed

- **Label versi di options page kini dinamis** — sebelumnya hardcoded
  "GhostBlur v1.0.0" (basi sejak lama); sekarang dibaca dari
  `chrome.runtime.getManifest().version`, jadi selalu cocok dengan
  `manifest.json` tanpa perlu diedit tiap rilis.

### Added

- **Test layout `tools/layout-test.js`** — test geometris headless (tanpa
  screenshot) yang memuat `popup.html`/`options.html` asli dengan stub
  `chrome.*` dan meng-assert: tidak ada kontrol (switch/button/slider/
  input/textarea/grid) yang melewati batas card, grid tidak overflow,
  teks label tidak tumpah keluar barisnya, dan label versi options page
  cocok dengan `manifest.json`. 8 check: popup, options (1280 px),
  options (900 px — dua kolom paling tertekan), + check versi.

## [1.0.8] - 2026-10-06

Perbaikan besar deteksi arah pesan (Incoming vs Outgoing) pada build WhatsApp
yang tidak lagi memakai class `.message-in` / `.message-out`, plus perbaikan
bug yang membuat perbaikan v1.0.7 tidak pernah berjalan.

### Added

- **Deteksi arah berlapis (5 sinyal, terkuat menang)** — `data-id`
  (`true_`=keluar / `false_`=masuk) → bubble tail (`tail-out`/`tail-in`) →
  label "You:" → centang pengiriman → geometri (turun ke bubble bila
  container selebar baris). Diverifikasi riset Okt 2026 terhadap proyek aktif:
  WhatsApp Web Incognito, WACAO, whatsapp-web.js, WPPConnect.
- **Guard `data-id` level panel** — `data-id` yang menempel di wrapper berisi
  banyak pesan diabaikan (mencegah semua pesan terbaca "keluar" sekaligus).
- **Daftar kandidat panel pesan berprioritas** — `.copyable-area` kini
  divalidasi "berisi `msg-container`?" agar tidak salah memilih panel sidebar.
- **Test integrasi `tools/content-test.js`** — menjalankan `content.js` asli
  di browser headless (fixture disajikan di URL `web.whatsapp.com` via route
  interception): 18/18 lolos.

### Changed

- Scan deteksi arah dibatasi **WhatsApp saja** — Telegram sudah memakai class
  arah stabil (`.bubble.is-in` / `.Message.out`), tidak perlu marking.
- README: tabel sinyal deteksi arah + provenance riset + guard.

### Fixed

- **ReferenceError di `scanAvatars()`** — sisa kode variabel yang sudah
  dihapus (`avatarScanTimer`, `avatarLastRun`) melempar error di mode strict
  dan **mematikan seluruh scheduler scan** sebelum `scanDirections()`
  dipanggil. Inilah sebab sebenarnya perbaikan v1.0.7 tidak terasa.
- **Deklarasi `var scanObserver` ganda** — dihapus, kini satu deklarasi
  bersama di scheduler.
- Geometri buta saat `msg-container` selebar baris — scan kini turun ke
  elemen bubble (anak terlebar yang lebih sempit dari container), bukan
  berhenti di pusat container yang selalu ≈ tengah panel.

## [1.0.7] - 2026-10-06

### Added

- **Scan arah geometris** (`scanDirections`) — klasifikasi kiri/kanan pusat
  container terhadap pusat panel percakapan, menandai `.gb-msg-in` /
  `.gb-msg-out` (dibalik untuk RTL).
- Helper murni `pickDirection(centerX, listCenterX, tolerance, rtl)` di
  `defaults.js`.
- Rule CSS `.gb-msg-in` / `.gb-msg-out` per toggle + guard anti double-blur
  (baris bertanda dikecualikan dari fallback "tanpa arah").
- Scheduler scan bersama (MutationObserver + scroll + visibility) dengan
  cooldown 600 ms.
- Skenario geometris di `tools/hover-test.js`.

### Fixed

- Hover reveal kini mengecualikan baris bertanda arah dari fallback
  "tanpa arah" (kepemilikan toggle tidak dobel).

> **Catatan:** rilis ini **tidak efektif di lapangan** — sebuah
> `ReferenceError` di `scanAvatars()` mematikan scheduler sebelum
> `scanDirections()` berjalan. Diperbaiki di v1.0.8. Lihat

## [1.0.6] - 2026-10-06

### Added

- `TARGET_HINTS` — teks bantuan singkat di bawah tiap toggle
  (popup & options), menjawab "setting mana yang mengontrol apa".
- README: peta toggle lengkap (tabel kepemilikan elemen per toggle).

### Changed

- **Kepemilikan baris tanpa arah = toggle "Incoming messages" saja** —
  sebelumnya baris business/system tetap terblur selama SALAH SATU toggle
  pesan menyala, sehingga mematikan toggle tidak pernah benar-benar
  mematikan blur-nya.
- Rule panic / hidden / grayscale kini mensyaratkan `html.gb-on` — mematikan
  master switch mematikan **semua** blur tanpa kecuali.

## [1.0.5] - 2026-10-05

### Added

- **Blur pesan business/system tanpa class arah** — `[data-testid="msg-container"]`
  adalah satu-satunya hook yang ada di semua tipe pesan; container diblur
  langsung hanya bila tidak berada di dalam wrapper arah.
- Revealables baru: `div:has(> [data-testid="msg-container"])` dan
  `[data-testid="msg-container"]` (click-reveal untuk baris tanpa arah).
- Aturan media & teks untuk container tanpa arah (mengikuti kepemilikan
  container; aktif hanya saat "Incoming messages" mati → tanpa double blur).

### Fixed

- Pesan dari akun business (mis. "WhatsApp" dengan tombol CTA) yang tadinya
  lolos — timestamp terblur tapi isi pesan & video tampil jelas.

## [1.0.4] - 2026-10-05

### Added

- **Hover reveal via variable flip** — hover pada container me-redeclare
  `--gb-blur: 0px` (dan `--gb-gray`) untuk seluruh subtree; semua blur di
  dalamnya terbuka dan kembali ter-blur saat kursor keluar.
- Click-to-reveal (`.gb-revealed` + `Esc` untuk menyembunyikan lagi) memakai
  mekanisme flip yang sama.
- Tombol popup **"Re-hide all"** (menghapus semua click-reveal di tab aktif).
- Transisi halus 0.08 s + `transition-delay` pada reveal.

### Fixed

- **Perang specificity pada hover reveal** — 8 dari 13 skenario hover gagal:
  rule reveal berbasis `filter: none` kalah specificity dari rule blur
  bersarang (teks, media, nama, preview, avatar). Variable flip
  menyelesaikannya tanpa perang specificity.

## [1.0.3] - 2026-10-05

### Added

- **Lapis 1 deteksi avatar — hook WDS** (`--x-width` / `--x-height` +
  pola SVG bundar `<mask>`/`<foreignObject>`), berlaku untuk foto **dan**
  placeholder huruf, jendela ukuran 24–200 px.
- `isInsideAvatarMark()` — anti double-blur (elemen di dalam avatar yang
  sudah ditandai tidak ditandai lagi).

### Changed

- Deteksi avatar jadi dua lapis: WDS dulu (paling andal), lalu geometri
  umum untuk yang tidak tercover.

## [1.0.2] - 2026-10-05

### Added

- **Deteksi avatar geometris (lapis 2)** — elemen persegi rasio ~1:1,
  24–88 px, di dalam pane chat: `<img>`, div bulat ber-`background-image`
  url(), placeholder 1–2 huruf, atau leaf div kosong bulat. Cocok →
  ditandai `.gb-avatar` → diblur + reveal seperti target lain.
- Scan avatar otomatis diulang saat mutasi DOM (termasuk lazy-load via
  perubahan `style`) dan scroll, dengan cooldown.

### Fixed

- **Avatar "lompat-lompat"** — daftar class statis selalu meninggalkan
  sebagian avatar tidak terblur karena WhatsApp mengganti nama class
  obfuscated tiap rilis.

## [1.0.1] - 2026-10-05

### Fixed

- Avatar div-based (bukan `<img>`) yang lolos dari selector statis —
  daftar hook diperluas (`._ak8h` dkk., diverifikasi terhadap DOM live +
  sumber LukasLen profilePic.css).

## [1.0.0] - 2026-10-05

### Added

- Rilis pertama. Extension Chromium **Manifest V3** (tanpa build step) untuk
  WhatsApp Web & Telegram Web.
- 12 target blur: pesan masuk, pesan keluar, media, teks, nama, preview
  chat, avatar, badge, timestamp, quoted, hasil pencarian, custom selectors.
- 6 perilaku: reveal on hover, reveal on click, auto-blur saat tab tidak
  aktif, proteksi judul tab, redaksi notifikasi desktop, grayscale.
- Panic mode (tombol + shortcut `Alt+Shift+P`), 3 preset
  (Light / Standard / Paranoid), pengaturan per-situs, export/import JSON,
  sinkronisasi via `chrome.storage.sync` (fallback `local`).
- Shortcut keyboard: `Alt+Shift+B` (global), `Alt+Shift+S` (situs),
  `Alt+Shift+P` (panic) — bisa diubah di `chrome://extensions/shortcuts`.
- Context menu klik-kanan + badge toolbar (`ON` / `!!` / kosong).
- Arsitektur dua world: `ISOLATED` (content.js + content.css) dan `MAIN`
  (main.js — hook `document.title` + redaksi `Notification` /
  `ServiceWorkerRegistration.showNotification`).

<!-- Tautan perbandingan versi ditambahkan saat repo dipublikasikan. -->
